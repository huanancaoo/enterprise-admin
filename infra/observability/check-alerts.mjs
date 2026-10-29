import { execFileSync } from "node:child_process"
import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { parseEnv } from "node:util"

// 发行包清单已绑定实际镜像 ID，离线规则验证也使用已验收的同一版本。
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
