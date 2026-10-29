# `@tenaro/rich-text`

项目与公告富文本文档的唯一拥有者，统一维护 JSONContent 外形、Tiptap 扩展结构、官方规范化及业务链接约束。API 内容入口与前端编辑器使用同一套文档能力。

## 公开入口

- 根入口导出 `ProjectRichTextDocumentSchema`、`AnnouncementRichTextDocumentSchema`，以及 `RichTextContent`、`RichTextNode`、`RichTextDocument` 和官方 `JSONContent` 类型。
- `@tenaro/rich-text/extensions` 导出 `createRichTextExtensions`、`FileImage`、`FileAttachment`，供文档校验与编辑器共用结构定义。
- `@tenaro/contracts` 依赖本包，将文档 Schema 组合进 HTTP 请求和响应；本包不依赖 contracts。
- `@tenaro/ui/rich-text-editor` 只在共享扩展上添加 React NodeView 与编辑交互，不重新定义节点或 marks 语法。租户与平台表单直接使用本包的文档 Schema。

## 校验与规范化

沿用锁定的 Tiptap `3.31.3`，通过 `getSchema(createRichTextExtensions(...))` 构造官方 Schema，不使用该版本没有提供的 `schemaSpec`。输入经过 `nodeFromJSON()`、`check()`、`toJSON()`，结构规则由官方扩展决定，不再维护标准节点与 marks 的手写白名单。未知字段依据官方序列化结果移除，不能把原始输入当作已规范化文档继续使用。

Zod 适配层先接受通用文档 JSON 外形，通过 transform 执行官方校验、规范化与业务约束，再 pipe 到 JSON 外形以描述输出；OpenAPI 输入与输出均从这条 Schema 导出。编辑器保存和 HTTP 内容入口没有两套强弱不同的文档 Schema。

文件节点的 UUID 和私有链接约束仍由本包验证。校验文档结构不代表调用方有权读取或引用资源；文件归属、版本可访问性及领域授权继续由 API 领域处理。

## 依赖约束

本包可以使用 Zod、Tiptap 与 ProseMirror，不得依赖 contracts、UI、React 或 React NodeView 运行时。基础客户端仍按契约领域子路径导入，错误解析、查询等入口无需加载文档 Schema；编辑器保留 UI 专用子路径与懒加载入口。
