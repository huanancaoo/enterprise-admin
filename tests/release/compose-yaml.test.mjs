import { execFileSync, spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import {
  mkdtemp,
  mkdir,
  readFile,
  rm,
  writeFile,
  access,
} from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { parseEnv } from "node:util"
import { afterEach, expect, test } from "vitest"
import { parse } from "yaml"

const directories = []
const docker = execFileSync("which", ["docker"], { encoding: "utf8" }).trim()
const services = [
  "postgres",
  "redis",
  "mailpit",
  "otel-collector",
  "prometheus",
  "tracing",
]
afterEach(async () => {
  await Promise.all(
    directories.splice(0).map((path) => rm(path, { recursive: true }))
  )
})

async function fixture(compose) {
  const directory = await mkdtemp(join(tmpdir(), "release-compose-yaml-"))
  directories.push(directory)
  const bin = join(directory, "bin")
  await mkdir(bin)
  await mkdir(join(directory, "infra/release"), { recursive: true })
  await writeFile(join(directory, "compose.release.yaml"), compose)
  await writeFile(
    join(directory, "infra/images.env"),
    services
      .map(
        (service) =>
          `${service.toUpperCase().replaceAll("-", "_")}_IMAGE=registry.example/${service}:1`
      )
      .join("\n") + "\nSCANNER_IMAGE=registry.example/scanner:7\n"
  )
  // 替身验证打包与扫描 CLI 协议；标准镜像的运行行为由容器集成测试覆盖。
  await writeFile(
    join(bin, "docker"),
    `#!${process.execPath}
const fs = require("node:fs")
const path = require("node:path")
const { execFileSync } = require("node:child_process")
const args = process.argv.slice(2)
if (args[0] === "compose") process.stdout.write(execFileSync(${JSON.stringify(docker)}, args))
else if (args[0] === "image") {
  process.stdout.write(JSON.stringify([{ Id: "sha256:" + args[2], Os: "linux", Architecture: "arm64" }]))
} else if (args[0] === "save") fs.writeFileSync(args[2], "test-image")
else if (args.includes("promtool")) process.stdout.write(JSON.stringify(args))
else if (args[0] === "run") {
  const mount = args[args.indexOf("--volume") + 1].split(":")[0]
  const output = args[args.indexOf("--output") + 1]
  const sbom = args.includes("cyclonedx")
  const status = Number(process.env[sbom ? "SBOM_EXIT_STATUS" : "SCAN_EXIT_STATUS"] || 0)
  if (status) process.exit(status)
  if (process.env[sbom ? "SBOM_OMIT_REPORT" : "SCAN_OMIT_REPORT"]) process.exit(0)
  const report = sbom ? { bomFormat: "CycloneDX", components: [] } : { Results: [{ Vulnerabilities: JSON.parse(process.env.SCAN_FINDINGS || "[]") }] }
  fs.writeFileSync(path.join(mount, path.basename(output)), JSON.stringify(report))
} else process.exit(2)
`,
    { mode: 0o755 }
  )
  return {
    directory,
    env: { ...process.env, PATH: `${bin}:${process.env.PATH}` },
  }
}

test.each(["registry.example/prometheus:3", "sha256:accepted-prometheus"])(
  "告警检查使用清单中的已锁定镜像：%s",
  async (image) => {
    const { directory, env } = await fixture("services: {}\n")
    await writeFile(
      join(directory, "infra/images.env"),
      `PROMETHEUS_IMAGE=${image}\n`
    )
    const output = execFileSync(
      process.execPath,
      [
        new URL("../../infra/observability/check-alerts.mjs", import.meta.url)
          .pathname,
      ],
      { cwd: directory, env, encoding: "utf8" }
    )
    const args = JSON.parse(output)
    expect(args[args.indexOf("/rules") + 1]).toBe(image)
  }
)

async function packageFixture() {
  const compose = `x-base: &base\n  image: &image 'registry.example/shared:1'\n  restart: unless-stopped\nservices:\n  postgres: *base\n${services
    .slice(1)
    .map((service) => `  ${service}:\n    <<: *base\n    image: *image`)
    .join(
      "\n"
    )}\n  api:\n    image: \${RELEASE_API_IMAGE:?required}\n  unselected: *base\n`
  const { directory, env } = await fixture(compose)
  await writeFile(
    join(directory, "infra/release/.env.example"),
    "RELEASE_API_IMAGE=source:1\n"
  )
  const archive = join(directory, "source.tar")
  execFileSync("tar", ["-cf", archive, "compose.release.yaml", "infra"], {
    cwd: directory,
  })
  const acceptance = join(directory, "acceptance.json")
  await writeFile(
    acceptance,
    JSON.stringify({
      accepted: true,
      checks: [
        "migration-failure-blocks-first-deploy",
        "migration-failure-preserves-running-release",
        "proxy-login-and-runtime-boundaries",
        "rollback-preserves-suspension-and-revocation",
        "files-publish-and-byte-readback",
        "worker-rollback-actual-source",
        "business-task-worker-rollback-and-recovery",
        "credential-revocation-after-recovery",
        "backup-restore-facts-and-files",
        "s3-private-object-recovery",
        "bookworm-alpine-logical-migration-and-sort",
      ],
      infrastructureImages: Object.fromEntries(
        services.map((service) => [service, service])
      ),
      candidateImages: {
        api: "api",
        worker: "worker",
        tenant: "tenant",
        platform: "platform",
      },
      migrationImage: "migrator",
      sourceArchive: archive,
      sourceArchiveSha256: createHash("sha256")
        .update(await readFile(archive))
        .digest("hex"),
    })
  )
  const destination = join(directory, "release")
  const run = (overrides) =>
    spawnSync(
      process.execPath,
      ["infra/release/package.mjs", "0.1.0", acceptance, destination],
      { env: { ...env, ...overrides }, encoding: "utf8" }
    )
  return { destination, run }
}

test.each([
  { name: "无漏洞", vulnerabilities: [] },
  {
    name: "包含 HIGH/CRITICAL",
    vulnerabilities: [
      { VulnerabilityID: "CVE-TEST-1", Severity: "HIGH", FixedVersion: "2" },
      { VulnerabilityID: "CVE-TEST-2", Severity: "CRITICAL" },
    ],
  },
])(
  "发行打包记录扫描结果并固定镜像，保留共享锚点语义：$name",
  async ({ vulnerabilities }) => {
    const { destination, run } = await packageFixture()
    const result = run({
      SCAN_FINDINGS: JSON.stringify(vulnerabilities),
      SCANNER_IMAGE: "must-not-override-source",
    })
    expect(result.status, result.stderr).toBe(0)
    const output = parse(
      await readFile(join(destination, "source/compose.release.yaml"), "utf8"),
      { merge: true }
    )
    const catalog = parseEnv(
      await readFile(join(destination, "source/infra/images.env"), "utf8")
    )
    for (const service of services) {
      expect(output.services[service]).toEqual({
        image: `sha256:${service}`,
        restart: "unless-stopped",
      })
      expect(
        catalog[service.toUpperCase().replaceAll("-", "_") + "_IMAGE"]
      ).toBe(`sha256:${service}`)
    }
    expect(output.services.unselected).toEqual({
      image: "registry.example/shared:1",
      restart: "unless-stopped",
    })
    expect(output["x-base"]).toEqual(output.services.unselected)
    expect(output.services.api.image).toBe("${RELEASE_API_IMAGE:?required}")
    expect(
      await readFile(join(destination, "release.env.example"), "utf8")
    ).toBe("RELEASE_API_IMAGE=sha256:api\n")
    const security = JSON.parse(
      await readFile(join(destination, "security-review.json"), "utf8")
    )
    expect(security.policy).toBe("report-only")
    expect(security.scanner).toBe("registry.example/scanner:7")
    expect(security.findings.api).toEqual({
      count: vulnerabilities.length,
      fixable: vulnerabilities.filter((item) => item.FixedVersion).length,
    })
    const manifest = JSON.parse(
      await readFile(join(destination, "manifest.json"), "utf8")
    )
    for (const path of [
      "source/compose.release.yaml",
      "source/infra/images.env",
      "security-review.json",
      "api.sbom.cdx.json",
      "api.vulnerabilities.json",
    ]) {
      expect(manifest.files[path]).toBe(
        createHash("sha256")
          .update(await readFile(join(destination, path)))
          .digest("hex")
      )
    }
  }
)

test.each([
  {
    name: "扫描进程失败",
    env: { SCAN_EXIT_STATUS: "2" },
    error: "RELEASE_SCAN_FAILED:api",
  },
  {
    name: "SBOM 进程失败",
    env: { SBOM_EXIT_STATUS: "2" },
    error: "RELEASE_SBOM_FAILED:api",
  },
  { name: "扫描报告缺失", env: { SCAN_OMIT_REPORT: "1" }, error: "ENOENT" },
  { name: "SBOM 报告缺失", env: { SBOM_OMIT_REPORT: "1" }, error: "ENOENT" },
])("$name 时不生成最终发行 manifest", async ({ env, error }) => {
  const { destination, run } = await packageFixture()
  const result = run(env)
  expect(result.status).not.toBe(0)
  expect(result.stderr).toContain(error)
  await expect(
    access(join(destination, "manifest.json"))
  ).rejects.toMatchObject({ code: "ENOENT" })
})
