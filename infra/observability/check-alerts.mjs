import { execFileSync } from "node:child_process"
import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { parseEnv } from "node:util"

// 使用与 Compose 相同的 Prometheus 镜像，在实际运行版本上验证规则。
const image = parseEnv(
  readFileSync("infra/images.env", "utf8")
).PROMETHEUS_IMAGE
const output = execFileSync(
  "docker",
  [
    "run",
    "--rm",
    "--entrypoint",
    "promtool",
    "--volume",
    `${resolve("infra/observability")}:/rules:ro`,
    "--workdir",
    "/rules",
    image,
    "test",
    "rules",
    "alerts.test.yaml",
  ],
  { encoding: "utf8" }
)
process.stdout.write(output)
