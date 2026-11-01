# Business API client

`/api/v1/*` 使用本包，认证与组织操作仍使用 Better Auth Client。

## 使用

应用启动时配置公开 API origin；同源部署可使用 `window.location.origin`。浏览器请求统一携带会话凭据，Node 测试可通过 `getHeaders` 提供测试会话。

```ts
import { useQuery } from "@tanstack/react-query"
import { configureApiClient, getProjectsListOptions } from "@tenaro/api-client"

configureApiClient({ baseUrl: window.location.origin })

// organizationId 与列表参数来自 Router，locale 来自 UI i18next 状态。
const query = useQuery(getProjectsListOptions(organizationId, params, locale))
```

`getProjectsListOptions` 组合 Orval 生成的查询选项，供标准 `useQuery`、Query Client 与 Router loader 使用。调用方须传入 `zh-CN`、`en-US` 或 `ar`，同一个 locale 快照同时用于 Query Key 和 Accept-Language。生成 hook 的 Query Key 经 Orval 配置调用 `projectKeys`；账号隔离由认证入口持有的 QueryClient 负责。

列表 key 包含组织、规范化查询条件和请求语言，详情 key 包含组织、资源 ID 和请求语言。`projectKeys.all(organizationId)` 用于组织内 Projects 的失效前缀。详情、译文、附件与正文使用各自的查询键，定义见 [src/query/projects.ts](src/query/projects.ts)；页面操作位于租户应用的 `features/projects`。

直接 HTTP 调用使用生成的 `listProjects(organizationId, params, headers)`，可省略语言 Header 让服务器协商。HTTP 响应为 `{ data, status, headers }`；失败抛出 `ApiClientError`，使用 `error.body.code` 判断业务错误，不匹配 `message`。网络与协议解析错误保持原始异常。

## 生成与验证

```sh
pnpm api:openapi
pnpm api:generate
pnpm api:check
```

`src/generated` 只能由 Orval 重生成。SDK 与 hooks 均由同一份 OpenAPI 快照产生；错误类型通过 HTTP mutator 映射到 `ApiClientError`。`api:check` 比较重生成前后的完整文件集合与内容，包括新增和删除文件。CI 另外检查生成目录与 Git 无漂移。
