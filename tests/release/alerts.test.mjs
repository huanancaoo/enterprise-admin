import { execFileSync } from "node:child_process"
import { expect, test } from "vitest"

test("本地告警规则识别服务缺失、任务积压与执行失败，并保持正常流量静默", () => {
  const output = execFileSync(
    process.execPath,
    ["infra/observability/check-alerts.mjs"],
    { encoding: "utf8", timeout: 180_000 }
  )
  expect(output).toContain("SUCCESS")
})
