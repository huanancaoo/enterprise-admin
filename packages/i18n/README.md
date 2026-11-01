# @tenaro/i18n

支持 `zh-CN`、`en-US`、`ar`，默认 `zh-CN`。资源位于 `src/locales/<locale>`，业务 namespace 在 [src/resources.ts](src/resources.ts) 注册；服务端错误码使用 `errors`。

## 运行时

- 根入口只提供 Locale 协商、语言元数据和 `createFormatter`，不加载词条或初始化 i18next。`resolveLocale` 是唯一 UI 协商；邮件按收件人偏好、组织默认和邮件平台默认解析，由 `resolveEmailLocale` 处理。
- `@tenaro/i18n/ui` 提供 `createUiI18n`、完整 UI 资源和 `syncDocumentLanguage`。SPA 与 Storybook 在启动时显式创建 UI 实例。
- `@tenaro/i18n/server` 的 `getTranslator(locale)` 只加载三种语言的 `errors` 词条，返回固定语言 translator；不会调用服务器共享实例的 `changeLanguage`。认证错误码另由 `@tenaro/i18n/catalog` 读出。
- `@tenaro/i18n/email` 提供 `emailCatalog` 和 `taskEmailCatalog`，邮件目录不会随通用 Locale 能力加载。
- `@tenaro/i18n/react` 提供 `UiI18nProvider` 和 `useUiLocale`。每个 SPA 创建一个 UI 实例，Provider 订阅语言变化并同步 `html.lang/dir`，卸载时解除监听。所有入口使用同一份构建产物，避免混用源码和产物重复加载模块。
- UI locale 由 i18next 持有；用户偏好和组织默认语言由 API 持久化，重新加载后按已保存偏好解析。
- `createFormatter(locale)` 支持数字、百分比、货币、日期和相对时间。`currency` 必须显式传币种，`dateTime` 必须显式传时区。语言不推导币种、时区或组织。

共享后台组件在 UiI18nProvider 内还须使用 `AdminDirectionProvider`，以便 Base UI 的键盘行为和 Portal 跟随 RTL。

## 翻译与门禁

从仓库根运行：

```sh
pnpm --filter @tenaro/i18n exec i18next-cli extract
pnpm --filter @tenaro/i18n exec i18next-cli types
pnpm i18n:check
```

提取后填写所有三种语言；生成目录通过 CLI 更新，不手改。类型增强由根入口导入，编译时检查 key 和 interpolation 参数。

`i18n:check` 已进入 `pnpm verify`，CI 通过原有 verify 步骤执行：

1. `lint`：共享后台与两个 SPA 的 JSX 文案、提示和可访问名称不得硬编码；翻译插值或字符串拼接错误也失败。应用 Feature 内的 Story 文件也会被扫描，专用测试控件可用 `i18next-instrument-ignore` 标记并说明固定标签的用途；产品组件仍使用本地化文案。shadcn 基础源码不属于应用文案提取范围，使用方负责传入本地化业务标签。
2. `extract --ci --dry-run`：代码与目录存在漂移就失败，不改写 CI 工作区。
3. `types --ci`：生成类型不一致就失败。
4. `status`：源码中使用的键缺失就失败。
5. [check-catalogs.mjs](scripts/check-catalogs.mjs)：namespace 集合、三语言消息键、任意空值（含主语言）或插值参数不一致就失败；复数按消息语义比较键，并校验各语言的 CLDR 复数形式。此检查也覆盖通过错误码动态查找的文案。

错误码、Projects 状态及系统目录等有限动态键由 [i18next.config.ts](i18next.config.ts) 的 `preservePatterns` 明确保留。不会自动引入其他语言或填入翻译兜底文案。
