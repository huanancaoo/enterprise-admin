import { LoadingState, ErrorState, NotFoundContent } from "../feedback/states"
import { Suspense, type ComponentProps, type ReactNode } from "react"
import { useTranslation } from "react-i18next"
import { useDocumentTitle } from "../workspace/use-document-title"
import { AppSidebar, type AppSidebarProps } from "./app-sidebar"
import { Separator } from "../components/separator"
import {
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
} from "../components/sidebar"
import { TooltipProvider } from "../components/tooltip"
import { cn } from "cn"

export interface PageHeaderProps {
  title: string
  description?: string
  back?: ReactNode
  meta?: ReactNode
  actions?: ReactNode
  /** 弹窗关闭后聚焦标题本身，避免焦点被页头内的操作按钮接走。 */
  headingRef?: ComponentProps<"h1">["ref"]
}

export function PageHeader({
  title,
  description,
  back,
  meta,
  actions,
  headingRef,
}: PageHeaderProps) {
  return (
    <header data-slot="page-header" className="min-w-0 space-y-4">
      {back && (
        <div
          data-slot="page-back"
          className="flex min-w-0 flex-wrap items-center gap-2"
        >
          {back}
        </div>
      )}
      <div className="flex min-w-0 flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 flex-1 space-y-1.5">
          <h1
            ref={headingRef}
            tabIndex={headingRef ? -1 : undefined}
            className="font-heading text-2xl font-semibold tracking-tight wrap-anywhere sm:text-3xl"
          >
            {title}
          </h1>
          {description && (
            <p className="max-w-3xl text-sm leading-relaxed wrap-anywhere text-muted-foreground">
              {description}
            </p>
          )}
          {meta && (
            <div className="min-w-0 text-sm wrap-anywhere text-muted-foreground">
              {meta}
            </div>
          )}
        </div>
        {actions && (
          <div className="flex min-w-0 shrink-0 flex-wrap items-center gap-2 sm:max-w-1/2">
            {actions}
          </div>
        )}
      </div>
    </header>
  )
}

export interface AdminPageProps extends PageHeaderProps {
  children?: ReactNode
  subnav?: ReactNode
  /** 与页头、页内导航同属顶部通栏的自定义内容。 */
  top?: ReactNode
  aside?: ReactNode
  /** 仅限制主栏内容；通栏内容和侧栏使用各自的布局宽度。 */
  contentWidth?: "standard" | "form" | "reading"
  "aria-busy"?: ComponentProps<"section">["aria-busy"]
}

export function AdminPage({
  children,
  subnav,
  top,
  aside,
  contentWidth = "standard",
  "aria-busy": busy,
  ...header
}: AdminPageProps) {
  useDocumentTitle(header.title)
  return (
    <section
      data-slot="admin-page"
      aria-busy={busy}
      className="mx-auto w-full max-w-7xl min-w-0 space-y-6 p-4 sm:p-6 lg:p-8"
    >
      <div
        data-slot="page-top"
        className="min-w-0 space-y-4 pb-6 wrap-anywhere"
      >
        <PageHeader {...header} />
        {subnav}
        {/* 顶部扩展内容可能懒加载，不能因此隐藏同一区域的标题和导航。 */}
        {top && (
          <Suspense fallback={<LoadingState />}>
            <div data-slot="page-top-content" className="min-w-0 space-y-6">
              {top}
            </div>
          </Suspense>
        )}
      </div>
      <div
        data-slot="page-body"
        className="@container/page min-w-0 wrap-anywhere"
      >
        <Suspense fallback={<LoadingState />}>
          {/* 以正文可用宽度分栏，避免应用导航栏挤压固定宽度的侧栏。 */}
          <div
            data-slot="page-columns"
            className={cn(
              "grid min-w-0 grid-cols-1 items-start gap-6",
              aside && "@min-[896px]/page:grid-cols-[minmax(0,1fr)_320px]"
            )}
          >
            <div
              data-slot="page-content"
              className={cn(
                "min-w-0 space-y-6",
                contentWidth === "form" && "max-w-3xl",
                contentWidth === "reading" && "max-w-4xl"
              )}
            >
              {children}
            </div>
            {aside && (
              <aside
                data-slot="page-aside"
                className="min-w-0 space-y-6 pt-6 @min-[896px]/page:ps-6 @min-[896px]/page:pt-0"
              >
                {aside}
              </aside>
            )}
          </div>
        </Suspense>
      </div>
    </section>
  )
}

export function WorkspacePage({
  children,
  ...header
}: PageHeaderProps & { children: ReactNode }) {
  useDocumentTitle(header.title)
  return (
    <section
      data-slot="workspace-page"
      className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden"
    >
      <div className="shrink-0 border-b px-4 py-6 sm:px-6 lg:px-8">
        <PageHeader {...header} />
      </div>
      <div
        data-slot="workspace-content"
        className="flex min-h-0 min-w-0 flex-1 flex-col overflow-auto"
      >
        <Suspense fallback={<LoadingState />}>{children}</Suspense>
      </div>
    </section>
  )
}

export interface AppShellProps {
  sidebar: AppSidebarProps
  breadcrumb: ReactNode
  actions?: ReactNode
  children: ReactNode
  /** 工作区分配剩余视口；全局导航不随业务内容的加载或权限状态卸载。 */
  layout?: "page" | "workspace"
}

export function AppShell({
  sidebar,
  breadcrumb,
  actions,
  children,
  layout = "page",
}: AppShellProps) {
  const { t, i18n } = useTranslation("common")
  return (
    <TooltipProvider>
      <SidebarProvider
        labels={{
          toggle: t("toggleSidebar"),
          mobileTitle: t("sidebar"),
          mobileDescription: t("sidebarDescription"),
        }}
      >
        <AppSidebar
          {...sidebar}
          side={i18n.dir() === "rtl" ? "right" : "left"}
        />
        {/* 外壳固定全局导航；普通页滚动内容，工作区自行分配剩余高度。 */}
        <SidebarInset className="h-svh min-h-0 min-w-0 overflow-hidden">
          <header className="sticky top-0 z-20 flex min-h-16 shrink-0 items-center gap-3 border-b bg-background/95 px-4 py-3 backdrop-blur-sm sm:px-6">
            <div className="flex min-w-0 flex-1 items-center gap-2 [&_nav]:min-w-0 [&_ol]:gap-1.5 sm:[&_ol]:gap-2.5">
              <SidebarTrigger className="-ms-1" />
              <Separator
                orientation="vertical"
                className="me-2 data-vertical:h-4 data-vertical:self-auto"
              />
              {breadcrumb}
            </div>
            {actions && (
              <div className="flex shrink-0 items-center gap-2">{actions}</div>
            )}
          </header>
          <div
            data-slot="page-scroll"
            className={cn(
              "min-h-0 w-full min-w-0 flex-1",
              layout === "workspace"
                ? "flex flex-col overflow-hidden"
                : "overflow-y-auto"
            )}
          >
            {children}
          </div>
        </SidebarInset>
      </SidebarProvider>
    </TooltipProvider>
  )
}

// 只有独立 404 页面创建主地标；详情和弹层复用内容，主地标由外层布局负责。
export function NotFoundState() {
  const { t } = useTranslation("common")
  return (
    <main className="flex min-h-svh items-center justify-center p-6">
      <AdminPage title={t("notFoundTitle")}>
        <NotFoundContent />
      </AdminPage>
    </main>
  )
}

export function RouterNotFoundComponent() {
  const { t } = useTranslation("common")
  return (
    <AdminPage title={t("notFoundTitle")}>
      <NotFoundContent />
    </AdminPage>
  )
}

export function RouterErrorComponent({
  error,
  reset,
}: {
  error: unknown
  reset: () => void
}) {
  const { t } = useTranslation("common")
  return (
    <AdminPage title={t("errorTitle")}>
      <ErrorState
        message={error instanceof Error ? error.message : undefined}
        onRetry={reset}
      />
    </AdminPage>
  )
}
