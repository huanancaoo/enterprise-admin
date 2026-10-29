import { execFile } from "node:child_process"
import { randomBytes } from "node:crypto"
import { readFile } from "node:fs/promises"
import { createRequire } from "node:module"
import { createServer as createNetServer } from "node:net"
import { resolve } from "node:path"
import { parseEnv, promisify } from "node:util"
import { GenericContainer, Network, Wait } from "testcontainers"
import { createDatabase } from "../../packages/database/dist/index.js"
import { startAuthProbeDatabase } from "./auth-probe-database.mjs"
import { testEmailConfig } from "./email-config.ts"

const require = createRequire(import.meta.url)
// 必须与生产 CJS 使用同一个 Nest 注入令牌。
const {
  createApplication,
} = require("../../apps/api/dist/create-application.js")
const { AuthRuntime } = require("../../apps/api/dist/identity/auth-runtime.js")
const { EmailRuntime } = require("../../apps/api/dist/email/email-runtime.js")
const {
  startBusinessDeliveries,
} = require("../../apps/api/dist/start-business-deliveries.js")

async function reservePort() {
  const server = createNetServer()
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve))
  const { port } = server.address()
  await new Promise((resolve, reject) =>
    server.close((error) => (error ? reject(error) : resolve()))
  )
  return port
}

export async function startTestApplication({
  origins = ["http://localhost:3200"],
  mail = false,
  smtp: smtpOverride,
  invitationLimits,
  files,
  businessDeliveries = false,
} = {}) {
  // 每取得一个资源立即登记释放；启动中途失败和正常结束使用同一条逆序清理链。
  const resources = new AsyncDisposableStack()
  try {
    const images = parseEnv(await readFile("infra/images.env", "utf8"))
    const containerNetwork = await new Network().start()
    resources.defer(() => containerNetwork.stop())
    const database = await startAuthProbeDatabase(containerNetwork)
    resources.defer(() => database.container.stop())
    const redis = await new GenericContainer(images.REDIS_IMAGE)
      .withNetwork(containerNetwork)
      .withNetworkAliases("redis")
      .withExposedPorts(6379)
      // Redis 日志就绪不代表宿主机端口已映射；生产者首次连接前必须等待两者。
      .withWaitStrategy(
        Wait.forAll([
          Wait.forLogMessage("Ready to accept connections"),
          Wait.forListeningPorts(),
        ])
      )
      .start()
    resources.defer(() => redis.stop())
    const runtimeURL = database.url("app_runtime", database.passwords[2])
    const containerDatabaseURL = new URL(runtimeURL)
    containerDatabaseURL.hostname = "database"
    containerDatabaseURL.port = "5432"
    const migrationURL = database.url("app_migrator", database.passwords[1])
    const deployerURL = database.url("platform_deployer", database.passwords[4])
    const deployerPool = createDatabase(deployerURL).pool
    resources.defer(() => deployerPool.end())
    await promisify(execFile)(
      process.execPath,
      ["packages/database/src/migrate.ts"],
      {
        env: { PATH: process.env.PATH, MIGRATION_DATABASE_URL: migrationURL },
      }
    )
    const migrator = createDatabase(migrationURL).pool
    resources.defer(() => migrator.end())
    // FORCE RLS 同样约束迁移角色；测试观察持久事实时使用独立管理员连接，应用仍只持有运行角色。
    const observer = createDatabase(
      database.url("bootstrap_admin", database.passwords[0])
    ).pool
    resources.defer(() => observer.end())
    let mailpitOrigin
    let smtp = { host: "127.0.0.1", port: await reservePort(), secure: false }
    if (mail) {
      const mailpit = await new GenericContainer(images.MAILPIT_IMAGE)
        .withExposedPorts(1025, 8025)
        .withWaitStrategy(Wait.forHttp("/", 8025))
        .start()
      resources.defer(() => mailpit.stop())
      smtp = {
        host: mailpit.getHost(),
        port: mailpit.getMappedPort(1025),
        secure: false,
      }
      mailpitOrigin = `http://${mailpit.getHost()}:${mailpit.getMappedPort(8025)}`
    }
    const port = await reservePort()
    const baseURL = `http://127.0.0.1:${port}`
    const config = {
      databaseURL: runtimeURL,
      redisURL: `redis://${redis.getHost()}:${redis.getMappedPort(6379)}`,
      baseURL,
      secret: randomBytes(32).toString("hex"),
      trustedOrigins: origins,
      trustedProxies: [],
      ...(invitationLimits ? { invitationLimits } : {}),
      files,
      github: {
        clientId: "test-github-client-id",
        clientSecret: "test-github-client-secret",
      },
      email: testEmailConfig({
        linkOrigin: origins[0],
        smtp: smtpOverride ?? smtp,
      }),
    }
    const app = await createApplication(config, { logger: ["error"] })
    resources.defer(() => app.close())
    await app.listen(port, "127.0.0.1")
    if (mail) app.get(EmailRuntime).start()
    // 授权时点测试自行推进投递；自动运行验收与生产使用同一启动入口。
    if (businessDeliveries) startBusinessDeliveries(app)
    return {
      app,
      runtime: app.get(AuthRuntime),
      migrator,
      observer,
      databaseContainer: database.container,
      deployerPool,
      deployerURL,
      baseURL,
      mailpitOrigin,
      config,
      containerNetwork,
      // 容器间直接走独立 Docker 网络，宿主机应用仍使用映射端口。
      containerConfig: {
        ...config,
        databaseURL: containerDatabaseURL.toString(),
        redisURL: "redis://redis:6379",
      },
      close: () => resources.disposeAsync(),
    }
  } catch (error) {
    try {
      await resources.disposeAsync()
    } catch (cleanupError) {
      throw new SuppressedError(
        cleanupError,
        error,
        "测试启动与资源释放同时失败"
      )
    }
    throw error
  }
}

export async function startBrowserApplication({
  mail = false,
  smtp,
  files,
  startApiServer,
} = {}) {
  const resources = new AsyncDisposableStack()
  try {
    const tenantPort = await reservePort()
    const platformPort = await reservePort()
    const tenantOrigin = `http://127.0.0.1:${tenantPort}`
    const platformOrigin = `http://127.0.0.1:${platformPort}`
    const runtime = await startTestApplication({
      origins: [tenantOrigin, platformOrigin],
      mail,
      smtp,
      files,
    })
    resources.defer(() => runtime.close())
    // Local 产品验收需运行生产 Linux 路径策略；callback 启动完整 API，前端仍使用同一预览代理。
    const api = startApiServer ? await startApiServer(runtime) : runtime
    if (startApiServer) resources.defer(() => api.close())
    const { preview } = await import("vite")
    for (const { name, port, prefix } of [
      { name: "tenant", port: tenantPort, prefix: "/api" },
      { name: "platform", port: platformPort, prefix: "/api" },
    ]) {
      const server = await preview({
        root: resolve(`apps/${name}`),
        configFile: resolve(`apps/${name}/vite.config.ts`),
        // 浏览器验收使用构建产物；每个预览实例独立代理到本测试的真实 API。
        preview: {
          host: "127.0.0.1",
          port,
          strictPort: true,
          proxy: { [prefix]: api.baseURL },
        },
      })
      resources.defer(() => server.close())
    }
    const { chromium } = await import("playwright")
    const browser = await chromium.launch()
    resources.defer(() => browser.close())
    return {
      ...runtime,
      baseURL: api.baseURL,
      browser,
      tenantOrigin,
      platformOrigin,
      close: () => resources.disposeAsync(),
    }
  } catch (error) {
    try {
      await resources.disposeAsync()
    } catch (cleanupError) {
      throw new SuppressedError(
        cleanupError,
        error,
        "测试启动与资源释放同时失败"
      )
    }
    throw error
  }
}
