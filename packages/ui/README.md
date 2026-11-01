# @tenaro/ui

共享前端组件与交互能力，基础组件和后台组合能力按目录组织。双端公告协议与阅读状态编排仍归入 `@tenaro/announcements`，应用从该业务包接入。

## 公开入口

不提供包根汇总入口；按能力选择子路径。包内使用具体文件引用，避免经汇总入口引入无关模块。

| 入口后缀                           | 能力                                                   |
| ---------------------------------- | ------------------------------------------------------ |
| `components/*`、`hooks/*`、`lib/*` | 基础组件与通用工具                                     |
| `layout`                           | 页面、应用外壳、导航与整页错误展示                     |
| `feedback`                         | 区域加载、错误、空态、无权限与 404 内容                |
| `forms`                            | 筛选表单、表单弹窗与危险操作确认                       |
| `workspace`                        | 语言、主题与租户切换、方向、展示权限、页面标题         |
| `pagination`                       | 受控完整分页；基础分页元素仍在 `components/pagination` |
| `data-table`                       | 表格与列定义、查询状态及分页辅助函数                   |
| `auth`                             | 认证会话、账号与个人头像和安全设置                     |
| `files`、`files/*`                 | 文件浏览、选择、上传和批量操作                         |
| `rich-text-editor`                 | 富文本编辑器及文件接口                                 |

主题 Provider、`useTheme` 和主题类型从 `@tenaro/ui/components/theme-provider` 导入；幂等辅助函数从 `@tenaro/ui/lib/idempotency` 导入。

基础 `components/hooks/lib` 不得导入功能目录或其他业务 workspace 包。功能模块可以使用客户端、协议、权限、国际化和富文本协议包；不依赖服务端实现或公告业务包。

## DataTable

从 `@tenaro/ui/data-table` 导入 `DataTable`、`DataTableColumnHeader` 和列定义 helper。

- `createDataTableColumnHelper<T>()` 定义业务字段；列的 `meta.facetOptions` 声明筛选选项。`meta.facetMode` 省略时为 `"multiple"`，以 `string[]` 和 `arrHas` 匹配；设为 `"single"` 时以标量字符串和 `equalsString` 匹配。筛选器按列定义顺序显示，无需另配 `filterFn` 或列 ID。
- `createDataTableSelectColumn<T>()`、`createDataTableRowControlsColumn<T>()` 创建固定尺寸、不可隐藏的选择列与行控制列。
- `DataTable` 是唯一表格装配入口，内部按工具栏、列设置、表体、选择与反馈拆分。独立 `Pagination` 不依赖表格 Context。调用方提供稳定的 `getRowId`；切换租户或资源集合时用 React `key` 重建表格，避免沿用上一集合的视图状态。
- `status` 为 `ready`（默认）、`loading`、`refreshing`、`error` 或 `forbidden`。首次/切换条件且无结果时使用 `loading`，保留工具栏与表头、显示骨架；同一查询后台请求时使用 `refreshing`，保留现有数据；`error` 展示失败与 `onRetry`，已有数据仍显示但禁用行操作；`forbidden` 隐藏数据、工具栏和分页，并清除选择。组件只呈现权限结果，授权仍由服务端执行。
- 空数据通过 `empty={{ title, description }}` 提供业务文案，`description` 可省略；布局统一由 `EmptyState` 呈现，不接收自定义空态 JSX。存在已应用条件时显示筛选无结果与清除条件；总数大于零但当前页为空时提供返回第一页，不自动改写 URL；全部列隐藏时提供恢复列入口。空态区域按当前可视宽度呈现，与表头和数据行的横向滚动分开。
- 搜索用 TanStack Form 保存未提交草稿，Enter 或搜索按钮提交后再 trim。外部已应用搜索变化时同步草稿，输入法确认候选词不会触发提交；业务搜索有限长时通过 `searchMaxLength` 约束输入。`manualFiltering` 必须提供 `onResetFilters`，由页面在一次 URL 更新中清空全部筛选并回到第一页。
- 本地全量数据的批量操作接收当前筛选结果中跨页选中的行；`manualPagination` 只支持当前页选择，页码、每页数量、排序或已应用筛选变化后清空选择。表头全选只选当前页，计数与 `renderSelectionActions` 参数保持一致。服务端分页/筛选不显示由页内数据计算的选项计数。
- `isActionPending` 表示调用方的批量 Mutation 正在执行，冻结表格控件并保留选择；`renderSelectionActions` 提供业务操作、失败提示和重试入口。调用方负责异步结果，失败保留选择，成功后按操作语义清空选择；自行渲染的 Portal 菜单也应绑定同一 pending 状态。
- `renderExpandedRow` 负责业务展开内容。列重排只移动可配置列，控制列的位置和固定状态保留；列宽方向由当前 UI 语言统一决定。带 `facetOptions` 的列由封装根据 `facetMode` 配置筛选算法。
- 保留 TanStack 的受控状态与 `manualPagination/manualFiltering/manualSorting`。Router 持有已应用查询条件，Query 持有请求事实，Table 持有视图状态；不在组件内调用 API、做路由跳转或复制服务端数据。

使用方导入 `@tenaro/ui/globals.css`；该样式入口已扫描本包全部源码。接入示例见 `apps/tenant/src/styles.css`；交互测试见 `apps/storybook/src/data-table.stories.tsx`。

## 页面布局

后台页面组合 `AppShell` 和一个 `AdminPage` 或 `WorkspacePage`。查询、权限、路由和表单仍由业务持有。

- `AppShell`：唯一 `main` 地标、常驻侧栏及全局顶栏。普通页使用 `data-slot="page-scroll"` 内容滚动区；工作区将剩余视口交给正文。Router 的 `scrollToTopSelectors` 指向该滚动区。
- `AdminPage`：设置浏览器标题，页面分为顶部通栏和下方主栏、侧栏。`data-slot="page-top"` 是首个区域，统一包含返回入口、标题、操作、`subnav` 和自定义 `top` 内容；这些内容不会在顶部区域外单独渲染。页面外层最大 1280px，内边距为移动 16px、平板 24px、桌面 32px；正文 `contentWidth` 支持 `standard`、`form`（768px）、`reading`（896px），仅限制主栏内容，均按起始边对齐。
- `AdminPage.top` 扩展顶部区域；`children` 承载下方主栏，`aside` 承载语义化侧栏。正文容器可用宽度达到 896px 时，侧栏固定 320px、主栏占剩余空间，间距为 24px；不足时按主栏、侧栏顺序上下排列。侧栏位于逻辑末端，RTL 时镜像排列。所有分区高度由内容决定，共用 `AppShell` 页面滚动区；未提供 `top` 时顶部只保留页头和已传入的导航，不产生空的扩展内容容器；未提供 `aside` 时不留空列。
- 顶部与正文、主栏与侧栏通过留白区分，不绘制分隔线，也不添加卡片背景、圆角或阴影。侧栏在分栏时保留逻辑起始边 24px 内边距，纵向排列时改用顶部内边距。主要操作优先放在 `actions`，简短摘要放在 `meta`；只有需要额外内容时才使用 `top`，只有存在实际导航时才传入 `subnav`。
- `WorkspacePage`：全宽页头和占剩余高度的正文，适用于文件工作区。中间的业务提供器容器需传递 `flex-1 min-h-0`，目录、列表和预览各自管理滚动，不再重复声明整屏最小高度。
- `PageHeader`：纯展示组件，渲染唯一页面 `h1`、标题上方的 `back`、`description`、`meta` 和响应式 `actions`。`headingRef` 用于业务弹窗关闭后的焦点恢复，不负责标题副作用。
- 默认省略重复解释页面用途的副标题，由标题、操作和内容分组表达结构。`description` 只用于无法从布局理解的业务约束；实体上下文、权限说明、查询范围及表单帮助按需保留。
- 页面首次加载、失败、未授权分支也需要页面边界；使用非敏感静态标题。成功时才传入实体名称和已授权操作。业务页与外层访问守卫的页面边界互斥，避免多个标题写入者。
- 页面入口随路由同步挂载，异步内容加载时保留页头、返回入口和页内导航。`AdminPage.top` 使用顶部区域内的独立 Suspense，主栏和 `aside` 共用下方正文的 Suspense；`WorkspacePage` 的 Suspense 只包住正文。富文本编辑器在自身区域按需加载，不阻挡所在表单。数据查询仍由业务组件呈现加载状态。
- 路由守卫尚未完成时使用区域 `LoadingState`，不以“正在加载”替代页面标题。`RouterErrorComponent`、`RouterNotFoundComponent` 为路由错误提供页面边界。独立 404 使用 `NotFoundState`；后台内部使用 `RouterNotFoundComponent`，不再嵌套 `main`。
- 列表直接组合 `AdminPage` 与 `DataTable`，状态交给表格处理。详情、树、权限矩阵、设置和公告保留各自正文结构。

公共示例与标题、访问状态、滚动及 RTL 检查见 `apps/storybook/src/page-layout.stories.tsx`；两端完整路由外壳另有应用布局 stories。

`Record detail` 展示轻量详情布局及本地编辑、取消、更多菜单与详情弹窗，返回入口通过调用方回调连接导航；不调用业务 API。长文本、键盘顺序和整页滚动另由压力测试示例覆盖。

```tsx
<AdminPage title="页面标题" top={<Summary />} aside={<RelatedInfo />}>
  <MainContent />
</AdminPage>
```

## 其他后台组件

- `TenantSwitcher`、`LocaleSwitcher`、`PermissionGate`：工作区选择、UI 语言切换及展示权限；租户选择回调由应用连接 Router 或认证客户端，组件不自行授权。
- `FilterBar`、`Pagination`：显式提交筛选表单与受控分页。`FilterBar` 用 `aria-busy` 表示请求进行中，不禁用输入；Enter 提交，操作按钮由调用方提供。`Pagination` 接收 `pageIndex/pageSize/rowCount/pageCount` 和修改回调，不复制调用方状态。
- `FormDialog`：受控弹窗和提交外壳。字段、Zod Schema、TanStack Form 草稿、提交结果由调用方持有；提交期间禁用字段与关闭操作。
- `LoadingState`、`EmptyState`、`ErrorState`、`PermissionDeniedState`、`NotFoundContent`：区域状态展示，不设置整页标题，也不创建 `main`。`EmptyState` 必须提供 `title`，可选 `description`，子节点承载清除筛选等原有操作；页面、列表和详情中的空内容区域复用同一居中布局、最小高度和文字层级。

应用先用 `@tenaro/i18n/react` 的 `UiI18nProvider` 提供实例，再用 `AdminDirectionProvider` 同步 Base UI 的方向。只使用语言和工作区控件时，从 `@tenaro/ui/workspace` 导入；表格和富文本编辑器分别使用独立入口，通用后台组件不初始化这些可选能力。此 Provider 不建立第二份 locale 状态。

DataTable 自带文案使用翻译目录。列标题、业务状态与选项由调用方翻译；名称等租户内容直接来自 API。没有名称搜索能力的页面使用 `showSearch={false}`；使用内置搜索时，调用方将受控状态连接到 URL 与请求，不能额外添加平行的筛选栏。请求使用 `manualFiltering/manualSorting/manualPagination` 和受控分页。列宽拖拽及键盘调整遵循当前文字方向。

Projects 列表示例在 `apps/tenant/src/features/projects/projects-list.stories.tsx`，由公共 Storybook 加载；它以 Router 包装生产 `ProjectsList` 并通过生成客户端调用共享 MSW。项目创建、详情、编辑、译文、正文、附件和删除各自在该 Feature 内维护；共享 UI 提供页面、表格和表单等组合能力，不提供通用 Resource Engine。

`toolbarActions` 承载工具栏末端的导入、导出等集合操作，与列视图组成操作组；`toolbarFilters` 承载搜索和列筛选之后的常驻条件。页面级新建入口放在 `AdminPage.actions`。提供任一插槽时，即使集合为空，DataTable 也保留工具栏；无权限状态仍不展示工具栏。
