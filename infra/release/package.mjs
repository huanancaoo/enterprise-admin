import { execFileSync, spawnSync } from "node:child_process"
import {
  copyFile,
  cp,
  mkdir,
  readFile,
  writeFile,
  readdir,
  realpath,
  stat,
  unlink,
} from "node:fs/promises"
import { join, resolve, sep } from "node:path"
import { parseEnv } from "node:util"
import { parse, stringify } from "yaml"
import { sha256 } from "./release-runtime.mjs"
import { applicationServices, infrastructureServices } from "./services.mjs"

const [version, acceptanceFile, destination] = process.argv.slice(2)
if (
  process.argv.length !== 5 ||
  !/^\d+\.\d+\.\d+(?:-[a-z0-9.-]+)?$/.test(version)
)
  throw new Error(
    "Usage: node infra/release/package.mjs <version> <acceptance.json> <new-release-directory>"
  )
const accepted = JSON.parse(await readFile(acceptanceFile, "utf8"))
const requiredChecks = [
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
]
if (
  accepted.accepted !== true ||
  requiredChecks.some((check) => !accepted.checks?.includes(check)) ||
  infrastructureServices.some(
    (service) => !accepted.infrastructureImages?.[service]
  )
)
  throw new Error("RELEASE_ACCEPTANCE_REQUIRED")
if (
  !accepted.sourceArchive ||
  (await sha256(accepted.sourceArchive)) !== accepted.sourceArchiveSha256
)
  throw new Error("RELEASE_SOURCE_CHECKSUM_MISMATCH")
const directory = resolve(destination)
await mkdir(directory, { mode: 0o755 })
const source = join(await realpath(directory), "source")
await mkdir(source)
execFileSync("tar", ["-xf", accepted.sourceArchive, "-C", source])
// 镜像和扫描器来自已验收的源码快照，不能混入打包时工作区的其他版本。
const catalogFile = join(source, "infra/images.env")
let catalog = await readFile(catalogFile, "utf8")
const upstreamImages = parseEnv(catalog)
const selected = {
  ...accepted.candidateImages,
  migrator: accepted.migrationImage,
}
execFileSync(
  "docker",
  [
    "compose",
    "-f",
    join(source, "compose.release.yaml"),
    "config",
    "--format",
    "json",
  ],
  {
    encoding: "utf8",
    env: {
      ...process.env,
      ...upstreamImages,
      POSTGRES_PASSWORD: "package-not-running",
      APP_MIGRATOR_PASSWORD: "package-not-running",
      APP_RUNTIME_PASSWORD: "package-not-running",
      PLATFORM_RUNTIME_PASSWORD: "package-not-running",
      PLATFORM_DEPLOYER_PASSWORD: "package-not-running",
      MIGRATION_DATABASE_URL:
        "postgresql://not-running:not-running@postgres/tenaro",
      BETTER_AUTH_SECRET: "package-not-running",
      EMAIL_PAYLOAD_ENCRYPTION_KEY: "package-not-running",
      GITHUB_CLIENT_ID: "package-not-running",
      GITHUB_CLIENT_SECRET: "package-not-running",
      RELEASE_TENANT_ORIGIN: "http://127.0.0.1:1",
      RELEASE_PLATFORM_ORIGIN: "http://127.0.0.1:2",
      RELEASE_TENANT_PORT: "1",
      RELEASE_PLATFORM_PORT: "2",
      RELEASE_MAIL_PORT: "3",
      ...Object.fromEntries(
        Object.entries(selected).map(([service, image]) => [
          `RELEASE_${service.toUpperCase()}_IMAGE`,
          image,
        ])
      ),
    },
  }
)
for (const service of infrastructureServices)
  selected[service] = accepted.infrastructureImages[service]
const scanner = upstreamImages.SCANNER_IMAGE
const images = {},
  files = {}
const security = { scanner, policy: "report-only", findings: {} }
await copyFile(accepted.sourceArchive, join(directory, "source.tar"))
await writeFile(
  join(directory, "acceptance.json"),
  JSON.stringify({ ...accepted, sourceArchive: "source.tar" }, null, 2) + "\n"
)
for (const [service, reference] of Object.entries(selected)) {
  const inspected = JSON.parse(
    execFileSync("docker", ["image", "inspect", reference], {
      encoding: "utf8",
    })
  )[0]
  const image = inspected.Id
  images[service] = {
    id: image,
    platform: `${inspected.Os}/${inspected.Architecture}`,
  }
  const archive = `${service}.image.tar`
  execFileSync("docker", ["save", "--output", join(directory, archive), image])
  const scan = (args) =>
    spawnSync(
      "docker",
      [
        "run",
        "--rm",
        "--volume",
        `${directory}:/release`,
        "--volume",
        "tenaro-trivy-cache:/root/.cache/trivy",
        scanner,
        "image",
        "--input",
        `/release/${archive}`,
        ...args,
      ],
      { stdio: "inherit" }
    )
  const sbom = scan([
    "--format",
    "cyclonedx",
    "--output",
    `/release/${service}.sbom.cdx.json`,
  ])
  if (sbom.status !== 0) throw new Error(`RELEASE_SBOM_FAILED:${service}`)
  JSON.parse(
    await readFile(join(directory, `${service}.sbom.cdx.json`), "utf8")
  )
  // 漏洞发现只写入报告；扫描执行或报告生成失败仍阻止生成发行包。
  const scanned = scan([
    "--scanners",
    "vuln",
    "--severity",
    "HIGH,CRITICAL",
    "--exit-code",
    "0",
    "--format",
    "json",
    "--output",
    `/release/${service}.vulnerabilities.json`,
  ])
  if (scanned.status !== 0) throw new Error(`RELEASE_SCAN_FAILED:${service}`)
  const report = JSON.parse(
    await readFile(join(directory, `${service}.vulnerabilities.json`), "utf8")
  )
  const vulnerabilities = (report.Results ?? []).flatMap(
    (result) => result.Vulnerabilities ?? []
  )
  security.findings[service] = {
    count: vulnerabilities.length,
    fixable: vulnerabilities.filter(
      (vulnerability) => vulnerability.FixedVersion
    ).length,
  }
}
await writeFile(
  join(directory, "security-review.json"),
  JSON.stringify(security, null, 2) + "\n"
)
// Docker archive 加载的是实际 image ID；发行包把已验收基础镜像映射到相同 ID 并绑定文件哈希。
// 同时固定清单，离线告警检查等入口也使用这一批已验收镜像。
for (const service of infrastructureServices) {
  const key = service.toUpperCase().replaceAll("-", "_") + "_IMAGE"
  catalog = catalog.replace(
    new RegExp(`^${key}=.*$`, "m"),
    `${key}=${images[service].id}`
  )
}
await writeFile(catalogFile, catalog)
const composeSource = parse(
  await readFile(join(source, "compose.release.yaml"), "utf8"),
  { merge: true }
)
for (const service of infrastructureServices)
  // 合并锚点后只替换目标服务对象，避免共享别名把镜像变更带到其他服务。
  composeSource.services[service] = {
    ...composeSource.services[service],
    image: images[service].id,
  }
await writeFile(join(source, "compose.release.yaml"), stringify(composeSource))
let example = await readFile(join(source, "infra/release/.env.example"), "utf8")
for (const service of applicationServices)
  example = example.replace(
    new RegExp(`^RELEASE_${service.toUpperCase()}_IMAGE=.*$`, "m"),
    `RELEASE_${service.toUpperCase()}_IMAGE=${images[service].id}`
  )
await writeFile(join(directory, "release.env.example"), example)
async function normalizeAndHashTree(path, prefix = "") {
  for (const entry of await readdir(path, { withFileTypes: true })) {
    const name = prefix + entry.name
    if (entry.isDirectory())
      await normalizeAndHashTree(join(path, entry.name), name + "/")
    else if (entry.isFile()) files[name] = await sha256(join(path, entry.name))
    else if (entry.isSymbolicLink()) {
      const file = join(path, entry.name)
      const target = await realpath(file)
      if (!target.startsWith(source + sep))
        throw new Error(`RELEASE_SOURCE_LINK_OUTSIDE:${name}`)
      // 仓库的代理说明和技能使用内部链接；部署源码展开为实体文件，才能逐文件校验并离线使用。
      const isDirectory = (await stat(target)).isDirectory()
      await unlink(file)
      await cp(target, file, { recursive: true })
      if (isDirectory) await normalizeAndHashTree(file, name + "/")
      else files[name] = await sha256(file)
    } else throw new Error(`RELEASE_FILE_TYPE_UNSUPPORTED:${name}`)
  }
}
await normalizeAndHashTree(directory)
const manifest = {
  version,
  createdAt: new Date().toISOString(),
  sourceBaseRevision: accepted.sourceBaseRevision,
  sourceArchiveSha256: accepted.sourceArchiveSha256,
  images,
  files,
}
await writeFile(
  join(directory, "manifest.json"),
  JSON.stringify(manifest, null, 2) + "\n",
  { flag: "wx" }
)
console.log(
  `PASS release artifact ${version}: accepted immutable images, security scans and SBOM`
)
