import { execFileSync } from "node:child_process"
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { fileURLToPath } from "node:url"
import { expect, test } from "vitest"

test("本地告警规则识别服务缺失、任务积压与执行失败，并保持正常流量静默", () => {
  const output = execFileSync(
    process.execPath,
    ["infra/observability/check-alerts.mjs"],
    { encoding: "utf8", timeout: 180_000 }
  )
  expect(output).toContain("SUCCESS")
})

test("告警检查使用镜像清单中锁定的 Prometheus 摘要", async () => {
  const directory = await mkdtemp(join(tmpdir(), "prometheus-image-"))
  const image = `registry.example/prometheus@sha256:${"a".repeat(64)}`

  try {
    await mkdir(join(directory, "infra"))
    await writeFile(
      join(directory, "infra/images.env"),
      `PROMETHEUS_IMAGE=${image}\n`
    )
    await writeFile(
      join(directory, "docker"),
      `#!${process.execPath}\nprocess.stdout.write(JSON.stringify(process.argv.slice(2)))\n`,
      { mode: 0o755 }
    )

    const script = fileURLToPath(
      new URL("../../infra/observability/check-alerts.mjs", import.meta.url)
    )
    const output = execFileSync(process.execPath, [script], {
      cwd: directory,
      env: { ...process.env, PATH: `${directory}:${process.env.PATH}` },
      encoding: "utf8",
    })
    const args = JSON.parse(output)
    expect(args[args.indexOf("/rules") + 1]).toBe(image)
  } finally {
    await rm(directory, { recursive: true })
  }
})
