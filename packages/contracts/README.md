# @tenaro/contracts

HTTP 请求与响应的组合层，使用 Zod 定义各领域的传输结构。富文本文档由 `@tenaro/rich-text` 提供唯一 Schema，本包直接组合该 Schema，不重复定义节点、marks 或文件属性规则。

Schema 按实际领域分文件，根入口聚合全部公开导出。运行时代码从所需领域的子路径导入，避免构造无关 Schema：

- `@tenaro/contracts/api-error`：HTTP 客户端的错误解析，只依赖语言和文件错误详情。
- `@tenaro/contracts/locale`、`/identifiers`：语言与身份标识的基础 Schema。
- `/project-query`：路由与列表查询，无富文本或文件响应依赖。
- `/projects`、`/organizations`、`/locale-settings`、`/audit`、`/platform`：对应业务领域。
- `/files`、`/file-batches`、`/project-files`、`/platform-storage`、`/personal-media`、`/framework-capabilities`、`/access-credentials`：文件与平台能力契约。

文件错误事实由独立模块定义，文件领域与 API 错误共同引用，不能从错误解析反向加载整个文件领域。类型导入可使用根入口；API 服务需要完整领域集合时也可使用根入口。

本包可以依赖 `@tenaro/rich-text`，不得直接依赖 Drizzle、React、Tiptap 或 ProseMirror。项目与公告的请求、响应组合 `ProjectRichTextDocumentSchema` / `AnnouncementRichTextDocumentSchema`；文件 UUID、私有链接约束和官方文档规范化均由 rich-text 维护，资源授权仍由 API 领域执行。

富文本 Schema 使用可描述的通用 JSON 外形作为输入，再执行官方结构校验与规范化，并通过 `.pipe()` 声明输出 JSON 外形，使 OpenAPI 可以描述输入和输出。HTTP 契约与编辑器使用同一文档 Schema，不维护强弱两套校验；未知字段按官方 `toJSON()` 结果移除。
