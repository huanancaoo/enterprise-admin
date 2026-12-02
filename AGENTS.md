# AGENTS.md

## 工作原则

- 使用中文沟通。先明确原始问题、目标和约束；存在影响实现的歧义时，先向用户澄清。
- 实现严格限定在已明确的需求内；不引入兼容、补丁、兜底、降级或改变业务语义的额外分支。
- 注释解释业务意图、关键约束、时序和边界条件；简单可读的代码无需复述。
- 完成时说明修改结果、实际验证及尚未验证的边界。构建通过不能替代业务流程验收。

## 开始任务

1. 修改文件或执行 Git 操作前，阅读 [Git 协作规范](docs/agents/git.md)，完成其中的工作区、分支和暂存区检查。
2. 代码发现优先使用 codebase-memory-mcp：先 `list_projects`，未索引时执行 `index_repository`；用 `search_graph` 定位符号、`trace_path` 追踪调用、`get_code_snippet` 阅读实现、`query_graph` 查询复杂关系、`get_architecture` 查看结构。字符串、配置、文档或图结果不足时使用 `rg`；图查询无结果不等于代码不存在。

## 项目与边界

多租户企业应用基础框架，使用 pnpm workspace 与 Turborepo，主要技术为 TypeScript、React/Vite、NestJS、PostgreSQL/Drizzle 和 Better Auth。

理解整体设计、追溯选型理由或设计跨模块能力时，阅读 [多租户基础架构原文](docs/architecture/multi-tenant-foundation.md) 的相关章节。邮件能力另见 [Email 基础设施原文](docs/architecture/email-infrastructure.md)。这些文档是归档研究；实施决策以用户确认和已接受 ADR 为准，精确版本以当前配置为准，原文建议不自动成为任务范围。

- `apps/tenant` / `apps/platform`：租户后台与平台后台；`apps/api`：HTTP 服务；`apps/docs`：开发者文档站；`apps/storybook`：公共组件工作台。
- `packages/ui` 统一承载基础 UI 与共享后台能力，按 `layout`、`feedback`、`forms`、`workspace`、`pagination`、`data-table`、`auth`、`files`、`rich-text-editor` 子路径导入，不提供包根聚合入口。基础 `src/components`、`src/hooks`、`src/lib` 不得依赖功能目录或其他业务 workspace 包；具体业务留在应用内，双端公告业务仍独立放在 `packages/announcements`。
- `packages/contracts` 定义 HTTP Schema，`packages/api-client` 承载客户端；数据库能力位于仅供服务端使用的 `packages/database`。
- 富文本文档结构、校验和规范化统一位于 `packages/rich-text`，复用 Tiptap 扩展和 ProseMirror Schema；contracts 只组合 HTTP 字段，UI 只添加 NodeView 与编辑交互。
- 修改跨包依赖时运行 `pnpm lint:boundaries`。边界规则以 `packages/eslint-config/boundaries/check.mjs` 为准。

## 安装与开发

命令均从仓库根目录执行。Node 与 pnpm 版本以 [package.json](package.json) 的 `engines` / `packageManager` 为准；工作区启用严格版本检查。

```sh
pnpm install --frozen-lockfile
pnpm dev
```

单独启动使用 `pnpm --filter tenant dev`、`pnpm --filter platform dev`、`pnpm --filter api dev`、`pnpm --filter docs dev` 或 `pnpm --filter storybook dev`。其他包命令先查对应 `package.json`，过滤名称使用其 `name` 字段。文档站端口为 3300。

- 配置前端时查看对应应用的 `.env.example`；`VITE_` 变量会暴露给浏览器，只存公开配置。
- 本地运行 API 前按 `apps/api/.env.example` 配置 `apps/api/.env`；`start`、`dev`、`start:debug` 通过 Nest CLI 加载它，已有进程环境变量优先。生产 `start:prod` 使用部署环境注入的变量。认证流程需要数据库与认证密钥，不能依据早期 S1 的无数据库说明验收当前流程。
- 配置数据库、生成 Schema、执行迁移或修改租户 Repository 前，阅读 [数据库说明](packages/database/README.md)，遵守角色分权、迁移链和 TenantTx 约束。

## 修改约定

- 使用所属包的 ESLint、TypeScript 和 Prettier 配置。修改共享配置前阅读 [ESLint 说明](packages/eslint-config/README.md) 或 [TypeScript 说明](packages/typescript-config/README.md)。
- 新增或修改 React 表单前，阅读 [表单规范](docs/agents/forms.md)，统一使用 TanStack Form、Zod 与 shadcn/ui `Field` 结构。
- 添加 shadcn 组件从 `apps/tenant` 的配置入口操作，公共组件归入 `packages/ui`。
- 修改 API 生成链时查看 [Orval 配置](orval.config.ts)：先运行 `pnpm api:openapi`，再运行 `pnpm api:generate`，审查快照与生成客户端差异；生成目录通过源定义重新生成。
- 格式化仅针对本次修改的文件：`pnpm exec prettier --write <文件路径>`。

## 验证与构建

按改动选择检查，测试分层、运行前提与阶段证据见 [测试说明](docs/architecture/testing.md)；具体测试集合以当前脚本和 Vitest 配置为准。

| 改动范围             | 验证入口                                                                    |
| -------------------- | --------------------------------------------------------------------------- |
| 文档                 | `pnpm --filter docs check:content`；`pnpm exec prettier --check <文件路径>` |
| 类型或源码           | `pnpm lint`、`pnpm typecheck`，再运行受影响测试                             |
| 工程边界 / API 单元  | `pnpm test:unit`                                                            |
| API HTTP             | `pnpm test:api`                                                             |
| 公共组件交互与无障碍 | `pnpm test:storybook`                                                       |
| 浏览器业务流程       | `pnpm test:e2e`（`tests/e2e`）                                              |
| 数据库 / 租户隔离    | 按数据库说明运行对应验证                                                    |
| 生产构建             | `pnpm build`；单独 Storybook 用 `pnpm build:storybook`                      |

浏览器测试前运行 `pnpm --filter storybook exec playwright install chromium`；涉及 Testcontainers 的测试需要可用 Docker。API 单测可用 `pnpm --filter api test -- -t "测试名称"` 聚焦。

完整检查使用 `pnpm verify`。CI 还执行 `pnpm --filter @tenaro/database test:compose`，具体步骤以 [CI 配置](.github/workflows/ci.yml) 为准。缺少运行前提时报告阻塞与未执行项。

## 部署与协作

- 自托管从选定的 Git 提交构建镜像，步骤见 [Compose 源码部署](docs/guides/local-release.md)。部署前检查目标应用的构建配置和产物路径，数据库迁移镜像与门禁见 [数据库说明](packages/database/README.md)。部署目标或流程未明确时先澄清。
- 提交、推送和 PR 的授权、命名及检查要求统一遵循 Git 协作规范。

## Agent skills

### Issue tracker

Issues live in this repo's GitHub Issues (`gh` CLI). See `docs/agents/issue-tracker.md`.

### Triage labels

Canonical roles map 1:1 to `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

multi-context (`CONTEXT-MAP.md` at repo root, per-context `CONTEXT.md`). See `docs/agents/domain.md`.
