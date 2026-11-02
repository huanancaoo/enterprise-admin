import { useQueries, useQuery } from "@tanstack/react-query"
import { Link, useRouteContext } from "@tanstack/react-router"
import {
  ApiClientError,
  getPlatformOrganizationTrend,
  getPlatformUserTrend,
  listPlatformTasks,
} from "@tenaro/api-client"
import { DailyCountSeriesSchema } from "@tenaro/contracts/statistics"
import { PlatformTaskPageSchema } from "@tenaro/contracts/platform-tasks"
import type { PlatformOrganizationPage } from "@tenaro/contracts/platform"
import { createFormatter } from "@tenaro/i18n"
import { useUiLocale } from "@tenaro/i18n/react"
import { useAuthenticatedSession } from "@tenaro/ui/auth"
import { Button } from "@tenaro/ui/components/button"
import { EmptyState } from "@tenaro/ui/feedback"
import { AdminPage } from "@tenaro/ui/layout"
import {
  DashboardLayout,
  DashboardTrend,
  DashboardAvatar,
  DashboardBadge,
  DashboardDistribution,
  DashboardMetric,
  DashboardNumber,
  DashboardPanel,
  DashboardState,
  DashboardWelcome,
} from "@tenaro/ui/workspace"
import {
  ArrowRightIcon,
  ArrowUpRightIcon,
  BuildingIcon,
  ChartNoAxesCombinedIcon,
  ChartPieIcon,
  ChevronRightIcon,
  FileTextIcon,
  ListTodoIcon,
  RefreshCwIcon,
  UsersIcon,
} from "lucide-react"
import type { CSSProperties } from "react"
import { useTranslation } from "react-i18next"
import { platformOrganizationQueries } from "../organizations/organization-queries"
import { platformUserQueries } from "../users/user-queries"
import { platformTaskKeys } from "../tasks/task-utils"
import { platformPages } from "../system/navigation/platform-pages"
import { usePlatformAccessFailure } from "../../lib/use-platform-access-failure"

const statuses = ["ACTIVE", "SUSPENDED"] as const
const forbidden = (error: unknown) =>
  error instanceof ApiClientError && error.status === 403

export function PlatformDashboardPage() {
  const { t } = useTranslation([
    "dashboard",
    "common",
    "organization",
    "identity",
    "platformTasks",
  ])
  const user = useAuthenticatedSession()!.user
  const { platformAccess } = useRouteContext({ from: "/platform" })
  const locale = useUiLocale()
  const format = createFormatter(locale)
  const canRead = (action: string) =>
    platformAccess.permissions.includes(action)
  const organizations = useQuery({
    ...platformOrganizationQueries(user.id).page({
      page: 1,
      pageSize: 5,
      sortBy: "createdAt",
      sortOrder: "desc",
    }),
    enabled: canRead(platformPages.organizations.permission),
  })
  const organizationStates = useQueries({
    queries: statuses.map((status) => ({
      ...platformOrganizationQueries(user.id).page({
        page: 1,
        pageSize: 1,
        status,
        sortBy: "createdAt",
        sortOrder: "desc",
      }),
      enabled: canRead(platformPages.organizations.permission),
      select: (page: PlatformOrganizationPage) => page.total,
    })),
  })
  const users = useQuery({
    ...platformUserQueries(user.id).page({ page: 1, pageSize: 3 }),
    enabled: canRead(platformPages.users.permission),
  })
  const tasks = useQuery({
    queryKey: [...platformTaskKeys.scope(user.id), "list", 1, 5],
    queryFn: async ({ signal }) =>
      PlatformTaskPageSchema.parse(
        (await listPlatformTasks({ page: 1, pageSize: 5 }, { signal })).data
      ),
    enabled: canRead(platformPages.tasks.permission),
    retry: false,
  })
  const distributionError =
    organizationStates.find((query) => query.isError)?.error ?? null
  const organizationTrend = useQuery({
    queryKey: ["platform-dashboard", user.id, "organization-trend"],
    queryFn: async ({ signal }) =>
      DailyCountSeriesSchema.parse(
        (await getPlatformOrganizationTrend({ signal })).data
      ),
    enabled: canRead(platformPages.organizations.permission),
    retry: false,
  })
  const userTrend = useQuery({
    queryKey: ["platform-dashboard", user.id, "user-trend"],
    queryFn: async ({ signal }) =>
      DailyCountSeriesSchema.parse(
        (await getPlatformUserTrend({ signal })).data
      ),
    enabled: canRead(platformPages.users.permission),
    retry: false,
  })
  const trends = [
    {
      id: "organizations",
      label: t("dashboard:newOrganizations"),
      tone: "blue" as const,
      query: organizationTrend,
      permission: platformPages.organizations.permission,
    },
    {
      id: "accounts",
      label: t("dashboard:newAccounts"),
      tone: "teal" as const,
      query: userTrend,
      permission: platformPages.users.permission,
    },
  ].filter((trend) => canRead(trend.permission))
  const trendError =
    trends.find(({ query }) => query.isError)?.query.error ?? null
  usePlatformAccessFailure(organizations.error)
  usePlatformAccessFailure(users.error)
  usePlatformAccessFailure(tasks.error)
  usePlatformAccessFailure(distributionError)
  usePlatformAccessFailure(trendError)
  const metrics = [
    {
      id: "organizations",
      title: t("dashboard:organizations"),
      description: t("dashboard:organizationsDescription"),
      icon: <BuildingIcon />,
      query: organizations,
      value: organizations.data?.total,
      page: platformPages.organizations,
      action: (
        <Link
          className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-primary/8 hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring [&>svg]:size-4 [&>svg]:transition-transform [&>svg]:duration-250 [&>svg]:ease-dashboard motion-safe:group-hover/metric:[&>svg]:translate-x-0.5 motion-safe:group-hover/metric:[&>svg]:-translate-y-0.5"
          to="/platform/organizations"
          search={platformPages.organizations.validateSearch({})}
          aria-label={t("dashboard:open", {
            title: t("dashboard:organizations"),
          })}
        >
          <ArrowUpRightIcon aria-hidden="true" />
        </Link>
      ),
    },
    {
      id: "users",
      title: t("dashboard:accounts"),
      description: t("dashboard:accountsDescription"),
      icon: <UsersIcon />,
      query: users,
      value: users.data?.total,
      page: platformPages.users,
      action: (
        <Link
          className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-primary/8 hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring [&>svg]:size-4 [&>svg]:transition-transform [&>svg]:duration-250 [&>svg]:ease-dashboard motion-safe:group-hover/metric:[&>svg]:translate-x-0.5 motion-safe:group-hover/metric:[&>svg]:-translate-y-0.5"
          to="/platform/users"
          search={platformPages.users.validateSearch({})}
          aria-label={t("dashboard:open", { title: t("dashboard:accounts") })}
        >
          <ArrowUpRightIcon aria-hidden="true" />
        </Link>
      ),
    },
    // 平台任务仍仅统计当前员工提交的任务；近期记录使用同一权限与身份范围。
    {
      id: "tasks",
      title: t("dashboard:myPlatformTasks"),
      description: t("dashboard:myPlatformTasksDescription"),
      icon: <ListTodoIcon />,
      query: tasks,
      value: tasks.data?.total,
      page: platformPages.tasks,
      action: (
        <Link
          className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-primary/8 hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring [&>svg]:size-4 [&>svg]:transition-transform [&>svg]:duration-250 [&>svg]:ease-dashboard motion-safe:group-hover/metric:[&>svg]:translate-x-0.5 motion-safe:group-hover/metric:[&>svg]:-translate-y-0.5"
          to="/platform/tasks"
          search={platformPages.tasks.validateSearch({})}
          aria-label={t("dashboard:open", {
            title: t("dashboard:myPlatformTasks"),
          })}
        >
          <ArrowUpRightIcon aria-hidden="true" />
        </Link>
      ),
    },
  ].filter(({ page }) => canRead(page.permission))
  const reads = [
    ...trends.map(({ query }) => query),
    ...metrics.map(({ query }) => query),
    ...organizationStates.filter(() =>
      canRead(platformPages.organizations.permission)
    ),
  ]
  const now = new Date()
  const greeting =
    now.getHours() < 12
      ? t("dashboard:goodMorning", { name: user.name })
      : now.getHours() < 18
        ? t("dashboard:goodAfternoon", { name: user.name })
        : t("dashboard:goodEvening", { name: user.name })
  const date = (value: string) =>
    format.dateTime(new Date(value), "UTC", { dateStyle: "medium" })
  const taskStates = {
    pending: t("platformTasks:pending"),
    queued: t("platformTasks:queued"),
    running: t("platformTasks:running"),
    completed: t("platformTasks:completed"),
    failed: t("platformTasks:failed"),
    rejected: t("platformTasks:rejected"),
  }
  const resources: Record<string, string> = {
    employees: t("platformTasks:employee"),
    roles: t("platformTasks:role"),
    posts: t("platformTasks:post"),
    dictionaries: t("platformTasks:dictionary"),
    "dictionary-items": t("platformTasks:dictionaryItem"),
    parameters: t("platformTasks:parameter"),
    "audit-events": t("platformTasks:audit"),
    "login-events": t("platformTasks:login"),
    users: t("platformTasks:user"),
    organizations: t("platformTasks:organization"),
    menus: t("platformTasks:menu"),
    departments: t("platformTasks:department"),
    sessions: t("platformTasks:session"),
  }
  const viewOrganizations = (
    <Link
      className="inline-flex min-h-6 shrink-0 items-center gap-1 text-xs leading-6 whitespace-nowrap text-muted-foreground transition-colors hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring [&>svg]:size-3.5 [&>svg]:rtl:rotate-180"
      to="/platform/organizations"
      search={platformPages.organizations.validateSearch({})}
    >
      {t("dashboard:viewAll")}
      <ArrowRightIcon aria-hidden="true" />
    </Link>
  )
  return (
    <DashboardLayout>
      <AdminPage
        title={t("dashboard:title")}
        actions={
          <Button
            variant="outline"
            disabled={
              reads.length === 0 || reads.some((query) => query.isFetching)
            }
            onClick={() => {
              void Promise.all(reads.map((query) => query.refetch()))
            }}
          >
            <RefreshCwIcon
              className={
                reads.some((query) => query.isFetching)
                  ? "animate-spin motion-reduce:animate-none"
                  : ""
              }
              aria-hidden="true"
            />
            {t("dashboard:refresh")}
          </Button>
        }
        top={
          <DashboardWelcome
            title={greeting}
            context={t("dashboard:platformWorkspace")}
            date={new Intl.DateTimeFormat(locale, { dateStyle: "full" }).format(
              now
            )}
          />
        }
      >
        {metrics.length === 0 ? (
          <EmptyState
            title={t("dashboard:noMetrics")}
            description={t("dashboard:noMetricsDescription")}
          />
        ) : (
          <>
            <div
              className="grid min-w-0 grid-cols-[repeat(var(--metric-count,3),minmax(0,1fr))] overflow-hidden rounded-2xl border bg-card @max-[38rem]/dashboard:grid-cols-1"
              style={{ "--metric-count": metrics.length } as CSSProperties}
            >
              {metrics.map(
                ({ id, title, description, icon, query, value, action }) => (
                  <DashboardMetric
                    key={id}
                    title={title}
                    description={description}
                    icon={icon}
                    action={action}
                  >
                    <DashboardState
                      pending={query.isPending}
                      error={query.error}
                      forbidden={forbidden(query.error)}
                      onRetry={() => void query.refetch()}
                    >
                      {value !== undefined && (
                        <DashboardNumber value={value} format={format.number} />
                      )}
                    </DashboardState>
                  </DashboardMetric>
                )
              )}
            </div>
            <div className="grid min-w-0 grid-cols-1 gap-5 @min-[60rem]/dashboard:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)] [&>:only-child]:col-span-full">
              {trends.length > 0 && (
                <DashboardPanel
                  title={t("dashboard:creationTrend")}
                  icon={<ChartNoAxesCombinedIcon />}
                  meta={t("dashboard:creationTrendDescription")}
                >
                  <DashboardState
                    pending={trends.some(({ query }) => query.isPending)}
                    error={trendError}
                    forbidden={forbidden(trendError)}
                    onRetry={() => {
                      void Promise.all(
                        trends.map(({ query }) => query.refetch())
                      )
                    }}
                  >
                    <DashboardTrend
                      series={trends.map((trend) => ({
                        id: trend.id,
                        label: trend.label,
                        tone: trend.tone,
                        data: trend.query.data!,
                      }))}
                      label={t("dashboard:creationTrend")}
                      format={format.number}
                      dateLabel={(value) =>
                        format.dateTime(new Date(value), "UTC", {
                          month: "short",
                          day: "numeric",
                        })
                      }
                    />
                  </DashboardState>
                </DashboardPanel>
              )}
              {canRead(platformPages.organizations.permission) && (
                <DashboardPanel
                  title={t("dashboard:organizationStatus")}
                  icon={<ChartPieIcon />}
                  action={viewOrganizations}
                >
                  <DashboardState
                    pending={organizationStates.some(
                      (query) => query.isPending
                    )}
                    error={distributionError}
                    forbidden={forbidden(distributionError)}
                    onRetry={() => {
                      void Promise.all(
                        organizationStates.map((query) => query.refetch())
                      )
                    }}
                  >
                    <DashboardDistribution
                      totalLabel={t("dashboard:organizations")}
                      format={format.number}
                      items={[
                        {
                          id: "active",
                          label: t("organization:platformActive"),
                          value: organizationStates[0]!.data!,
                          tone: "blue",
                        },
                        {
                          id: "suspended",
                          label: t("organization:platformSuspended"),
                          value: organizationStates[1]!.data!,
                          tone: "slate",
                        },
                      ]}
                    />
                  </DashboardState>
                </DashboardPanel>
              )}
            </div>
            <div className="grid min-w-0 grid-cols-1 gap-5 @min-[60rem]/dashboard:grid-cols-2 [&>:only-child]:col-span-full">
              {canRead(platformPages.organizations.permission) && (
                <DashboardPanel
                  title={t("dashboard:recentOrganizations")}
                  action={viewOrganizations}
                >
                  <DashboardState
                    pending={organizations.isPending}
                    error={organizations.error}
                    forbidden={forbidden(organizations.error)}
                    onRetry={() => void organizations.refetch()}
                    empty={
                      organizations.data?.items.length === 0
                        ? t("dashboard:noRecentOrganizations")
                        : undefined
                    }
                  >
                    <ul className="-mx-2 flex min-w-0 flex-col [&>li]:min-w-0 [&>li]:motion-safe:animate-dashboard-record [&>li+li]:border-t [&>li+li]:border-border/60">
                      {organizations.data?.items.map((organization, index) => (
                        <li
                          key={organization.id}
                          style={{ "--row-index": index } as CSSProperties}
                        >
                          <Link
                            className="group/record flex min-w-0 items-center gap-3 rounded-xl px-2 py-3 transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                            to="/platform/organizations/$organizationId"
                            params={{ organizationId: organization.id }}
                          >
                            <span className="grid size-9 shrink-0 place-items-center rounded-xl border border-primary/10 bg-primary/5 text-primary [&>svg]:size-4 [&>svg]:stroke-[1.6]">
                              <BuildingIcon aria-hidden="true" />
                            </span>
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-sm leading-5 font-medium text-foreground">
                                {organization.name}
                              </p>
                              <p className="mt-1 text-xs leading-5 wrap-anywhere text-muted-foreground">
                                {t("dashboard:organizationMeta", {
                                  date: date(organization.createdAt),
                                  quantity: format.number(
                                    organization.memberCount
                                  ),
                                })}
                              </p>
                            </div>
                            <DashboardBadge
                              tone={
                                organization.status === "ACTIVE"
                                  ? "positive"
                                  : "neutral"
                              }
                            >
                              {organization.status === "ACTIVE"
                                ? t("organization:platformActive")
                                : t("organization:platformSuspended")}
                            </DashboardBadge>
                            <ChevronRightIcon
                              className="size-3.5 shrink-0 text-muted-foreground opacity-0 transition-[opacity,transform] duration-250 group-hover/record:opacity-100 group-focus-visible/record:opacity-100 motion-safe:-translate-x-1 motion-safe:group-hover/record:translate-x-0 motion-safe:group-focus-visible/record:translate-x-0 @max-[38rem]/dashboard:hidden rtl:rotate-180"
                              aria-hidden="true"
                            />
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </DashboardState>
                </DashboardPanel>
              )}
              {canRead(platformPages.tasks.permission) && (
                <DashboardPanel
                  title={t("dashboard:recentTasks")}
                  action={
                    <Link
                      className="inline-flex min-h-6 shrink-0 items-center gap-1 text-xs leading-6 whitespace-nowrap text-muted-foreground transition-colors hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring [&>svg]:size-3.5 [&>svg]:rtl:rotate-180"
                      to="/platform/tasks"
                      search={platformPages.tasks.validateSearch({})}
                    >
                      {t("dashboard:viewAll")}
                      <ArrowRightIcon aria-hidden="true" />
                    </Link>
                  }
                >
                  <DashboardState
                    pending={tasks.isPending}
                    error={tasks.error}
                    forbidden={forbidden(tasks.error)}
                    onRetry={() => void tasks.refetch()}
                    empty={
                      tasks.data?.items.length === 0
                        ? t("dashboard:noRecentTasks")
                        : undefined
                    }
                  >
                    <ul className="-mx-2 flex min-w-0 flex-col [&>li]:min-w-0 [&>li]:motion-safe:animate-dashboard-record [&>li+li]:border-t [&>li+li]:border-border/60">
                      {tasks.data?.items.map((task, index) => (
                        <li
                          key={task.id}
                          style={{ "--row-index": index } as CSSProperties}
                        >
                          <Link
                            className="group/record flex min-w-0 items-center gap-3 rounded-xl px-2 py-3 transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                            to="/platform/tasks"
                            search={{ page: 1, pageSize: 20, taskId: task.id }}
                          >
                            <span className="grid size-9 shrink-0 place-items-center rounded-xl border border-primary/10 bg-primary/5 text-primary [&>svg]:size-4 [&>svg]:stroke-[1.6]">
                              <FileTextIcon aria-hidden="true" />
                            </span>
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-sm leading-5 font-medium text-foreground">
                                {task.kind === "employee-import"
                                  ? t("platformTasks:employeeImport")
                                  : t("platformTasks:exportTask", {
                                      resource: resources[task.resource],
                                    })}
                              </p>
                              <p className="mt-1 text-xs leading-5 wrap-anywhere text-muted-foreground">
                                <time dateTime={task.createdAt}>
                                  {date(task.createdAt)}
                                </time>
                              </p>
                            </div>
                            <DashboardBadge
                              tone={
                                task.status === "completed"
                                  ? "positive"
                                  : task.status === "failed" ||
                                      task.status === "rejected"
                                    ? "danger"
                                    : "warning"
                              }
                            >
                              {taskStates[task.status]}
                            </DashboardBadge>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </DashboardState>
                </DashboardPanel>
              )}
            </div>
            {canRead(platformPages.users.permission) && (
              <DashboardPanel
                title={t("dashboard:recentAccounts")}
                action={
                  <Link
                    className="inline-flex min-h-6 shrink-0 items-center gap-1 text-xs leading-6 whitespace-nowrap text-muted-foreground transition-colors hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring [&>svg]:size-3.5 [&>svg]:rtl:rotate-180"
                    to="/platform/users"
                    search={platformPages.users.validateSearch({})}
                  >
                    {t("dashboard:viewAll")}
                    <ArrowRightIcon aria-hidden="true" />
                  </Link>
                }
              >
                <DashboardState
                  pending={users.isPending}
                  error={users.error}
                  forbidden={forbidden(users.error)}
                  onRetry={() => void users.refetch()}
                  empty={
                    users.data?.items.length === 0
                      ? t("dashboard:noRecentAccounts")
                      : undefined
                  }
                >
                  <ul className="grid min-w-0 grid-cols-1 gap-x-5 gap-y-1 @min-[48rem]/dashboard:grid-cols-2 @min-[60rem]/dashboard:grid-cols-3 [&>li]:min-w-0 [&>li>a]:py-2">
                    {users.data?.items.map((account) => (
                      <li key={account.userId}>
                        <Link
                          className="group/record flex min-w-0 items-center gap-3 rounded-xl px-2 py-3 transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                          to="/platform/users/$userId"
                          params={{ userId: account.userId }}
                        >
                          <DashboardAvatar name={account.name} />
                          <div className="min-w-0 flex-1">
                            <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                              <p className="max-w-full truncate text-sm leading-5 font-medium text-foreground">
                                {account.name}
                              </p>
                              <DashboardBadge
                                tone={
                                  account.status === "active"
                                    ? "positive"
                                    : "neutral"
                                }
                              >
                                {account.status === "active"
                                  ? t("identity:active")
                                  : t("identity:suspended")}
                              </DashboardBadge>
                            </div>
                            <p className="mt-1 text-xs leading-5 wrap-anywhere text-muted-foreground">
                              <bdi>{account.maskedEmail}</bdi>
                            </p>
                          </div>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </DashboardState>
              </DashboardPanel>
            )}
          </>
        )}
      </AdminPage>
    </DashboardLayout>
  )
}
