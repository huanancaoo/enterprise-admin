import { execFileSync } from "node:child_process"
import { randomBytes } from "node:crypto"
import { beforeAll, expect, test } from "vitest"

const docker = (args) =>
  execFileSync("docker", args, {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  }).trim()
beforeAll(() => {
  if (!process.env.RELEASE_DATABASE_IMAGE)
    docker([
      "build",
      "--provenance=false",
      "-f",
      "infra/release/base/Dockerfile.database",
      "--target",
      "postgres",
      "-t",
      "enterprise-admin-postgres:18.6-security-2",
      ".",
    ])
  if (!process.env.RELEASE_REDIS_TEST_IMAGE)
    docker([
      "build",
      "--provenance=false",
      "-f",
      "infra/release/base/Dockerfile.database",
      "--target",
      "redis",
      "-t",
      "enterprise-admin-redis:7.4.5-security-3",
      ".",
    ])
})

test("正式 Alpine PostgreSQL 18.6 使用明确目标排序与修复后的原版 gosu", async () => {
  const image =
    process.env.RELEASE_DATABASE_IMAGE ??
    "enterprise-admin-postgres:18.6-security-2"
  const name = `base-alpine-${randomBytes(6).toString("hex")}`,
    volume = name + "-data"
  let container
  const query = (sql) =>
    docker([
      "exec",
      container,
      "psql",
      "-U",
      "postgres",
      "-d",
      "enterprise_admin",
      "-v",
      "ON_ERROR_STOP=1",
      "-Atc",
      sql,
    ])
  try {
    container = docker([
      "run",
      "-d",
      "--name",
      name,
      "-v",
      `${volume}:/var/lib/postgresql`,
      "-e",
      "POSTGRES_USER=postgres",
      "-e",
      `POSTGRES_PASSWORD=${randomBytes(24).toString("hex")}`,
      "-e",
      "POSTGRES_DB=enterprise_admin",
      image,
    ])
    await expect
      .poll(
        () => {
          try {
            return query("SELECT 1")
          } catch {
            return "starting"
          }
        },
        { timeout: 20000 }
      )
      .toBe("1")
    expect(query("SELECT current_setting('server_version_num')")).toBe("180006")
    expect(
      query(
        "SELECT datlocprovider::text || ':' || datcollate || ':' || datctype FROM pg_database WHERE datname=current_database()"
      )
    ).toBe("c:en_US.utf8:en_US.utf8")
    query(
      "CREATE TABLE collation_probe(value text NOT NULL); INSERT INTO collation_probe VALUES ('Z'),('ä'),('Å'),('a'),('a-a'),('a_a'),('北京');"
    )
    expect(
      JSON.parse(
        query(
          "SELECT jsonb_agg(value ORDER BY value)::text FROM collation_probe"
        )
      )
    ).toEqual(["Z", "a", "a-a", "a_a", "Å", "ä", "北京"])
    expect(docker(["exec", container, "cat", "/etc/alpine-release"])).toMatch(
      /^3\.24\./
    )
    expect(docker(["exec", container, "gosu", "--version"])).toContain(
      "1.19 (go1.27.2"
    )
  } finally {
    if (container) docker(["rm", "-f", container])
    docker(["volume", "rm", volume])
  }
})

test("正式 Redis/Alpine 安全基线读回 Bookworm 旧 RDB 并保留 Redis 版本", async () => {
  const image =
    process.env.RELEASE_REDIS_TEST_IMAGE ??
    "enterprise-admin-redis:7.4.5-security-3"
  const name = `base-redis-${randomBytes(6).toString("hex")}`,
    volume = name + "-data"
  let container
  const start = (reference) => {
    container = docker([
      "run",
      "-d",
      "--name",
      name,
      "-v",
      `${volume}:/data`,
      reference,
    ])
  }
  const query = (...args) =>
    docker(["exec", container, "redis-cli", "--raw", ...args])
  const snapshot = () => [
    query("GET", "application-probe"),
    query("LRANGE", "pending-probe", "0", "-1"),
    query("ZRANGE", "delayed-probe", "0", "-1", "WITHSCORES"),
    query("INFO", "server").match(/^redis_version:.*$/m)?.[0],
  ]
  try {
    start(
      "redis:7.4.5-bookworm@sha256:90e7a336d044f1abc9e9dbc05d65566850896d11453bbd1dd0fb7e5059f0e8fb"
    )
    await expect
      .poll(
        () => {
          try {
            return query("PING")
          } catch {
            return "starting"
          }
        },
        { timeout: 20_000 }
      )
      .toBe("PONG")
    query("SET", "application-probe", "持久事实")
    query("RPUSH", "pending-probe", "task-first", "task-second")
    query("ZADD", "delayed-probe", "1730000000", "task-delayed")
    const before = snapshot()
    expect(query("SAVE")).toBe("OK")
    docker(["stop", "-t", "20", container])
    docker(["rm", container])
    container = undefined
    start(image)
    await expect
      .poll(
        () => {
          try {
            return query("PING")
          } catch {
            return "starting"
          }
        },
        { timeout: 20_000 }
      )
      .toBe("PONG")
    expect(snapshot()).toEqual(before)
    const packages = docker([
      "exec",
      container,
      "apk",
      "list",
      "--installed",
      "musl",
      "musl-utils",
      "libssl3",
      "zlib",
    ])
    expect(packages).toContain("musl-1.2.5-r12")
    expect(packages).toContain("musl-utils-1.2.5-r12")
    expect(
      docker(["exec", container, "apk", "list", "--installed", "libssl3"])
    ).toContain("libssl3-3.3.7-r2")
    expect(docker(["exec", container, "gosu", "--version"])).toContain(
      "go1.27.2"
    )
  } finally {
    if (container) {
      try {
        docker(["rm", "-f", container])
      } catch {}
    }
    docker(["volume", "rm", volume])
  }
})

test("固定本地基础配方的连续缓存构建保留全部镜像身份", () => {
  const imageIds = () =>
    docker([
      "image",
      "inspect",
      "enterprise-admin-postgres:18.6-security-2",
      "enterprise-admin-redis:7.4.5-security-3",
      "enterprise-admin-mailpit:1.30.4-security-1",
      "enterprise-admin-otel-collector:0.162.0-security-1",
      "enterprise-admin-prometheus:3.15.0-security-1",
      "enterprise-admin-tracing:2.22.0-security-1",
      "--format",
      "{{.Id}}",
    ])
  const build = () =>
    execFileSync(process.execPath, ["infra/release/build-base-images.mjs"], {
      stdio: ["ignore", "ignore", "pipe"],
    })
  build()
  const accepted = imageIds()
  build()
  expect(imageIds()).toBe(accepted)
})

test("Compose部署配置重复使用已准备镜像，不能改变基础镜像身份", () => {
  const references = [
    "enterprise-admin-postgres:18.6-security-2",
    "enterprise-admin-redis:7.4.5-security-3",
    "enterprise-admin-mailpit:1.30.4-security-1",
    "enterprise-admin-otel-collector:0.162.0-security-1",
    "enterprise-admin-prometheus:3.15.0-security-1",
    "enterprise-admin-tracing:2.22.0-security-1",
  ]
  execFileSync(process.execPath, ["infra/release/build-base-images.mjs"], {
    stdio: ["ignore", "ignore", "pipe"],
  })
  const accepted = docker([
    "image",
    "inspect",
    ...references,
    "--format",
    "{{.Id}}",
  ])
  const env = { ...process.env }
  for (const name of [
    "POSTGRES_PASSWORD",
    "APP_MIGRATOR_PASSWORD",
    "APP_RUNTIME_PASSWORD",
    "PLATFORM_RUNTIME_PASSWORD",
    "PLATFORM_DEPLOYER_PASSWORD",
    "BETTER_AUTH_SECRET",
    "EMAIL_PAYLOAD_ENCRYPTION_KEY",
    "GITHUB_CLIENT_ID",
    "GITHUB_CLIENT_SECRET",
    "RELEASE_API_IMAGE",
    "RELEASE_WORKER_IMAGE",
    "RELEASE_TENANT_IMAGE",
    "RELEASE_PLATFORM_IMAGE",
    "RELEASE_MIGRATOR_IMAGE",
  ])
    env[name] = "identity-not-running"
  Object.assign(env, {
    MIGRATION_DATABASE_URL:
      "postgresql://not-running:not-running@postgres/enterprise_admin",
    RELEASE_TENANT_ORIGIN: "http://127.0.0.1:1",
    RELEASE_PLATFORM_ORIGIN: "http://127.0.0.1:2",
    RELEASE_TENANT_PORT: "1",
    RELEASE_PLATFORM_PORT: "2",
    RELEASE_MAIL_PORT: "3",
  })
  execFileSync(
    "docker",
    [
      "compose",
      "-p",
      "framework-base-identity-test",
      "-f",
      "compose.release.yaml",
      "build",
      "postgres",
      "redis",
      "mailpit",
      "otel-collector",
      "prometheus",
      "tracing",
    ],
    { env, stdio: ["ignore", "ignore", "pipe"] }
  )
  expect(
    docker(["image", "inspect", ...references, "--format", "{{.Id}}"])
  ).toBe(accepted)
})
