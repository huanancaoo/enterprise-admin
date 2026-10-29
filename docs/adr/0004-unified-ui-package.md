---
status: accepted
date: 2026-10-29
---

# 统一 UI 包并按能力组织入口

## Context

基础 UI 与共享后台能力原先分属 `@tenaro/ui` 和 `@tenaro/admin`。本次决定将它们统一到一个包，同时按能力整理目录与导入入口。包合并不改变组件名称、Props、认证语义、权限判断或交互。

## Decision

统一使用 `@tenaro/ui`，删除 admin 包及旧入口，不保留兼容转发。基础组件继续使用 `components/*`，共享后台能力分别从 `layout`、`feedback`、`forms`、`workspace`、`pagination`、`data-table`、`auth`、`files`、`rich-text-editor` 导入，不新增包根聚合入口。

UI 包可依赖客户端、协议、权限、国际化和富文本协议包。基础 `src/components`、`src/hooks`、`src/lib` 不得依赖功能目录或其他业务 workspace 包，边界检查同时覆盖相对路径与包别名。公告业务继续位于独立的 `@tenaro/announcements`；UI 不反向依赖公告包。

表格的组件、hooks 和辅助函数集中在 data-table；个人头像与账号设置归 auth；文档标题随国际化能力归 workspace。区域状态位于 feedback，页面错误边界位于 layout；布局可以依赖区域状态，区域状态不依赖布局。包内引用具体实现文件，避免通过汇总入口形成循环。

## Alternatives

- 保留两个包：不满足本次统一包归属的决定；不采用。
- 只移动目录和替换包名：保留原有混合职责与汇总入口；不采用。
- 将基础组件与所有功能平铺：难以保持基础组件的独立依赖约束，也混淆两种分页组件；不采用。

## Consequences

所有消费者、脚手架、源码测试、样式扫描及国际化提取配置使用新归属。共享依赖沿用现有版本，重型能力保留独立入口，基础组件不引入认证、文件或编辑器模块。

此决定替代 [ADR 0001](0001-tenant-app-directory.md) 中保留 admin 包及 UI 禁止全部 workspace 依赖的部分。`apps/tenant` 命名与 `/app` 路由决定继续有效，历史研究和验收记录保留原始上下文。
