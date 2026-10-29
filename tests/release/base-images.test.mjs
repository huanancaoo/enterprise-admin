import { execFileSync } from "node:child_process"
import { randomBytes } from "node:crypto"
import { expect, test } from "vitest"
import { readFileSync } from "node:fs"
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { parseEnv } from "node:util"
import { infrastructureServices } from "../../infra/release/services.mjs"

const images = parseEnv(readFileSync("infra/images.env", "utf8"))

const docker = (args) =>
  execFileSync("docker", args, {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  }).trim()

test("标准基础镜像按实际 ID 归档和离线加载后保持镜像身份", async () => {
  const directory = await mkdtemp(join(tmpdir(), "standard-image-archive-"))
  try {
    for (const service of infrastructureServices) {
      const reference =
        images[service.toUpperCase().replaceAll("-", "_") + "_IMAGE"]
      docker(["pull", reference])
      const id = docker(["image", "inspect", "--format", "{{.Id}}", reference])
      const archive = join(directory, service + ".image.tar")
      docker(["save", "--output", archive, id])
      expect(docker(["load", "--input", archive])).toContain(
        `Loaded image ID: ${id}`
      )
      expect(docker(["image", "inspect", "--format", "{{.Id}}", id])).toBe(id)
      await rm(archive)
    }
  } finally {
    await rm(directory, { recursive: true })
  }
})

test("标准 Alpine PostgreSQL 18.6 使用明确目标排序", async () => {
  const image = images.POSTGRES_IMAGE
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
      "tenaro",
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
      "POSTGRES_DB=tenaro",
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
  } finally {
    if (container) docker(["rm", "-f", container])
    docker(["volume", "rm", volume])
  }
})

test("标准 Redis/Alpine 读回 Bookworm 旧 RDB 并保留键值和队列顺序", async () => {
  const image = images.REDIS_IMAGE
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
    expect(docker(["exec", container, "cat", "/etc/os-release"])).toContain(
      "ID=alpine"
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

test("开发、发行和观测 Compose 共用标准镜像清单，基础服务无需构建", () => {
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
      "postgresql://not-running:not-running@postgres/tenaro",
    RELEASE_TENANT_ORIGIN: "http://127.0.0.1:1",
    RELEASE_PLATFORM_ORIGIN: "http://127.0.0.1:2",
    RELEASE_TENANT_PORT: "1",
    RELEASE_PLATFORM_PORT: "2",
    RELEASE_MAIL_PORT: "3",
  })
  const config = (...files) =>
    JSON.parse(
      execFileSync(
        "docker",
        [
          "compose",
          "--env-file",
          "infra/images.env",
          ...files.flatMap((file) => ["-f", file]),
          "config",
          "--format",
          "json",
        ],
        { env, encoding: "utf8" }
      )
    )
  const development = config("compose.yaml", "compose.migration.yaml")
  const release = config("compose.release.yaml")
  const observability = config("compose.observability.yaml")
  for (const [service, key] of Object.entries({
    postgres: "POSTGRES_IMAGE",
    redis: "REDIS_IMAGE",
    mailpit: "MAILPIT_IMAGE",
    "otel-collector": "OTEL_COLLECTOR_IMAGE",
    prometheus: "PROMETHEUS_IMAGE",
    tracing: "TRACING_IMAGE",
  })) {
    expect(release.services[service].image).toBe(images[key])
    expect(release.services[service].build).toBeUndefined()
    const local =
      development.services[service] ?? observability.services[service]
    expect(local.image).toBe(images[key])
    expect(local.build).toBeUndefined()
  }
  expect(development.services.worker.build.args).toEqual({
    NODE_IMAGE: images.NODE_IMAGE,
    NGINX_IMAGE: images.NGINX_IMAGE,
  })
  expect(development.services.migrator.build.args).toEqual({
    NODE_IMAGE: images.NODE_IMAGE,
  })
  for (const reference of Object.values(images))
    expect(reference).toMatch(/@sha256:[a-f0-9]{64}$/)
})
