# @tenaro/mocks

Storybook 与单元测试的共享 MSW fixtures、handlers 和场景，业务结构来自 HTTP Contracts，不访问数据库。公开场景以 [src/index.ts](src/index.ts) 为准。

- `fixtures/projects.ts`：两个组织与三语言的 Projects 数据；保持各组织资源 ID 和响应归属独立。
- `handlers/projects.ts`：复用 `ProjectListQuerySchema`，按返回语言的名称筛选，处理状态、排序、分页及结构化错误。越界页返回空 items 并保留 total。
- `scenarios/projects.ts`：success、empty、forbidden、serverError、slow、loading、longText。

Storybook 通过 `msw-storybook-addon/csf3` 的 loader 初始化 Worker，`parameters.msw.handlers` 选择场景；Vitest Node 测试用同一组 handler 与 `setupServer`。慢网络延迟 700ms，持续加载使用 MSW infinite delay。

除 Projects 列表外，本包还提供项目创建、详情、更新和删除，以及组织、会话、文件、任务、集成、公告与平台管理场景。Mock 验证展示与交互规则，不能作为真实认证、权限或数据库隔离证明。测试入口为根目录 `pnpm test:unit` 和 `pnpm test:storybook`；真实业务验证使用 `pnpm test:api` 和 `pnpm test:e2e`。
