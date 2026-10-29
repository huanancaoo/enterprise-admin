# Workspace 依赖边界

运行 `pnpm lint:boundaries`；测试入口为 `pnpm test:unit`。

`checkBoundaries(root)` 在模块内调用 `pnpm list --recursive --depth -1 --json`，以 pnpm 实际识别的 workspace 为准，包括嵌套目录和排除规则。调用方只提供仓库根目录，无需提供包清单。运行环境须已安装仓库要求的 pnpm。

## 策略与识别分离

- `allowed` 只定义业务包允许依赖的 workspace，不负责发现包。
- 每个实际 workspace 必须具有 `allowed` 策略或带原因的 `exemptions` 条目。新包即使暂时无人依赖，缺少策略也会使检查失败。
- 仓库根目录、共享 ESLint/TypeScript 配置和 S0 工程显式豁免业务依赖矩阵检查，但仍作为依赖目标参与识别。业务包可复用根目录工程工具和共享配置，不能因此依赖 S0。
- 包名及子路径、TypeScript 解析后的路径和相对路径用于识别目标包；嵌套目录按最近的 workspace 归属，父包不会重复扫描子包。
- 检查 manifest 的四类依赖，以及静态 import/export、字符串动态 import/require 和类型导入。原有服务端依赖限制继续生效。

新增 workspace 后，在 `check.mjs` 中声明它的依赖策略；确属不参与业务分层的工程，则显式登记豁免原因。不要把新包手动加入另一份识别清单。

富文本依赖方向为 `contracts → rich-text`。rich-text 统一拥有文档 JSON 外形、Tiptap 扩展结构、官方规范化及 UUID、私有链接约束；contracts 仅将文档 Schema 组合到 HTTP 请求与响应，不直接依赖 `@tiptap/*` 或 `prosemirror-*`。rich-text 不得反向依赖 contracts 或 UI；两个文档层都不能引入 React 及 React NodeView 运行时。

API、租户后台、平台后台和 UI 编辑器可直接依赖 rich-text。基础客户端仍按契约领域子路径导入，错误解析、查询等通用入口不主动加载文档 Schema；编辑器通过 UI 的独立子路径按需加载。

`contracts` 同样不能依赖 React 及其 UI 运行时。`i18n/server`、`i18n/email` 仅用于服务端，前端通过包名、相对路径或 TypeScript 路径别名引用这些模块都会被拒绝；浏览器使用纯根入口、`i18n/ui` 与 `i18n/react`。
