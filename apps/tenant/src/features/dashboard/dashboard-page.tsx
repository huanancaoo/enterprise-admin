import {
  useIsFetching,
  useQueries,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query"
import { Link, useParams } from "@tanstack/react-router"
import {
  ApiClientError,
  getProjectsListOptions,
  getProjectActivity,
  listTaskCenter,
  organizationKeys,
  requestLanguageHeader,
} from "@tenaro/api-client"
import { TaskCenterPageSchema } from "@tenaro/contracts/framework-capabilities"
import type { ProjectPage } from "@tenaro/contracts/projects"
import { DailyCountSeriesSchema } from "@tenaro/contracts/statistics"
import { createFormatter } from "@tenaro/i18n"
import { useUiLocale } from "@tenaro/i18n/react"
import { useAuthenticatedSession } from "@tenaro/ui/auth"
import { Button } from "@tenaro/ui/components/button"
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
  ActivityIcon,
  ChartPieIcon,
  ChevronRightIcon,
  FileTextIcon,
  FolderKanbanIcon,
  ListTodoIcon,
  RefreshCwIcon,
  UsersIcon,
} from "lucide-react"
import { useTranslation } from "react-i18next"
import type { CSSProperties } from "react"
import { useOrganizationAuthorization } from "../organization/runtime/use-organization-authorization"
import { OrganizationDirectoryError } from "../organization/organization-directory"
import { authClient } from "../../lib/auth-client"

const projectStatuses = ["draft", "active", "archived"] as const
function forbidden(error: unknown) {
  return (
    (error instanceof ApiClientError ||
      error instanceof OrganizationDirectoryError) &&
    error.status === 403
  )
}

export function DashboardRoute() {
  const { organizationId } = useParams({
    from: "/app/dashboard/$organizationId",
  })
  return (
    <TenantDashboardPage key={organizationId} organizationId={organizationId} />
  )
}

export function TenantDashboardPage({
  organizationId,
}: {
  organizationId: string
}) {
  const { t } = useTranslation(["dashboard", "common"])
  const user = useAuthenticatedSession()!.user
  const locale = useUiLocale()
  const queryClient = useQueryClient()
  const scope = [
    ...organizationKeys.scope(organizationId),
    "dashboard",
    user.id,
  ]
  const reads = useIsFetching({ queryKey: scope })
  const access = useOrganizationAuthorization({
    organizationId,
    userId: user.id,
    observation: "dashboard",
  })
  const now = new Date()
  const greeting =
    now.getHours() < 12
      ? t("dashboard:goodMorning", { name: user.name })
      : now.getHours() < 18
        ? t("dashboard:goodAfternoon", { name: user.name })
        : t("dashboard:goodEvening", { name: user.name })
  const refreshing = access.isFetching || reads > 0
  return (
    <DashboardLayout>
      <AdminPage
        title={t("dashboard:title")}
        actions={
          <Button
            variant="outline"
            disabled={access.isPending || refreshing}
            onClick={async () => {
              const refreshed = await access.refetch()
              if (refreshed.isSuccess)
                await queryClient.invalidateQueries({ queryKey: scope })
            }}
          >
            <RefreshCwIcon
              className={
                refreshing ? "animate-spin motion-reduce:animate-none" : ""
              }
              aria-hidden="true"
            />
            {t("dashboard:refresh")}
          </Button>
        }
        top={
          <DashboardWelcome
            title={greeting}
            context={t("dashboard:tenantWorkspace")}
            date={new Intl.DateTimeFormat(locale, { dateStyle: "full" }).format(
              now
            )}
          />
        }
      >
        <DashboardState
          pending={access.isPending || access.isFetching}
          error={access.error}
          forbidden={forbidden(access.error)}
          onRetry={() => void access.refetch()}
        >
          {access.data && (
            <DashboardOverview
              key={access.data.scopeKey}
              organizationId={organizationId}
              authorizationVersion={access.data.authorizationVersion}
            />
          )}
        </DashboardState>
      </AdminPage>
    </DashboardLayout>
  )
}

function DashboardOverview({
  organizationId,
  authorizationVersion,
}: {
  organizationId: string
  authorizationVersion: number
}) {
  const { t } = useTranslation([
    "dashboard",
    "tasks",
    "projects",
    "organization",
    "files",
    "common",
  ])
  const user = useAuthenticatedSession()!.user
  const locale = useUiLocale()
  const format = createFormatter(locale)
  // 总数、近期记录和状态分布属于同一授权快照；降权后不复用组织级结果。
  const scope = [
    ...organizationKeys.scope(organizationId),
    "dashboard",
    user.id,
    authorizationVersion,
    locale,
  ]
  const projects = useQuery({
    ...getProjectsListOptions(
      organizationId,
      { page: 1, pageSize: 5, sortBy: "updatedAt", sortOrder: "desc" },
      locale
    ),
    queryKey: [...scope, "projects"],
    placeholderData: undefined,
    retry: false,
  })
  const states = useQueries({
    queries: projectStatuses.map((status) => ({
      ...getProjectsListOptions(
        organizationId,
        { page: 1, pageSize: 1, status },
        locale
      ),
      queryKey: [...scope, "project-status", status],
      placeholderData: undefined,
      retry: false,
      select: (response: { data: ProjectPage }) => response.data.total,
    })),
  })
  const members = useQuery({
    queryKey: [...scope, "members"],
    queryFn: async ({ signal }) => {
      const response = await authClient.organization.listMembers({
        query: {
          organizationId,
          limit: 3,
          offset: 0,
          sortBy: "createdAt",
          sortDirection: "desc",
        },
        fetchOptions: { signal },
      })
      if (response.error) throw new OrganizationDirectoryError(response.error)
      return response.data
    },
    retry: false,
  })
  const tasks = useQuery({
    queryKey: [...scope, "tasks"],
    queryFn: async ({ signal }) =>
      TaskCenterPageSchema.parse(
        (
          await listTaskCenter(
            organizationId,
            { page: 1, pageSize: 5 },
            { signal, headers: { [requestLanguageHeader]: locale } }
          )
        ).data
      ),
    retry: false,
  })
  const distributionError = states.find((query) => query.isError)?.error ?? null
  const activity = useQuery({
    queryKey: [...scope, "project-activity"],
    queryFn: async ({ signal }) =>
      DailyCountSeriesSchema.parse(
        (
          await getProjectActivity(organizationId, {
            signal,
            headers: { [requestLanguageHeader]: locale },
          })
        ).data
      ),
    retry: false,
  })
  const metricData = [
    {
      id: "projects",
      title: t("dashboard:projects"),
      description: t("dashboard:projectsDescription"),
      icon: <FolderKanbanIcon />,
      query: projects,
      value: projects.data?.data.total,
      action: (
        <Link
          className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-primary/8 hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring [&>svg]:size-4 [&>svg]:transition-transform [&>svg]:duration-250 [&>svg]:ease-dashboard motion-safe:group-hover/metric:[&>svg]:translate-x-0.5 motion-safe:group-hover/metric:[&>svg]:-translate-y-0.5"
          to="/app/projects/$organizationId"
          params={{ organizationId }}
          aria-label={t("dashboard:open", { title: t("dashboard:projects") })}
        >
          <ArrowUpRightIcon aria-hidden="true" />
        </Link>
      ),
    },
    {
      id: "members",
      title: t("dashboard:members"),
      description: t("dashboard:membersDescription"),
      icon: <UsersIcon />,
      query: members,
      value: members.data?.total,
      action: (
        <Link
          className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-primary/8 hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring [&>svg]:size-4 [&>svg]:transition-transform [&>svg]:duration-250 [&>svg]:ease-dashboard motion-safe:group-hover/metric:[&>svg]:translate-x-0.5 motion-safe:group-hover/metric:[&>svg]:-translate-y-0.5"
          to="/app/members/$organizationId"
          params={{ organizationId }}
          aria-label={t("dashboard:open", { title: t("dashboard:members") })}
        >
          <ArrowUpRightIcon aria-hidden="true" />
        </Link>
      ),
    },
    {
      id: "tasks",
      title: t("tasks:title"),
      description: tasks.data
        ? tasks.data.visibility === "own"
          ? t("tasks:myTasks")
          : t("tasks:organizationTasks")
        : t("dashboard:tasksDescription"),
      icon: <ListTodoIcon />,
      query: tasks,
      value: tasks.data?.total,
      action: (
        <Link
          className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-primary/8 hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring [&>svg]:size-4 [&>svg]:transition-transform [&>svg]:duration-250 [&>svg]:ease-dashboard motion-safe:group-hover/metric:[&>svg]:translate-x-0.5 motion-safe:group-hover/metric:[&>svg]:-translate-y-0.5"
          to="/app/tasks/$organizationId"
          params={{ organizationId }}
          search={{ page: 1, pageSize: 20 }}
          aria-label={t("dashboard:open", { title: t("tasks:title") })}
        >
          <ArrowUpRightIcon aria-hidden="true" />
        </Link>
      ),
    },
  ]
  const taskTypes: Record<string, string> = {
    "projects.import": t("tasks:importProjects"),
    "projects.export": t("tasks:exportProjects"),
    "members.export": t("tasks:exportMembers"),
    "invitations.import": t("tasks:importInvitations"),
    "audit.export": t("tasks:exportAudit"),
    upload: t("tasks:fileUpload"),
    overwrite: t("tasks:fileOverwrite"),
    "create-folder": t("tasks:createFolder"),
    rename: t("tasks:rename"),
    move: t("tasks:move"),
    trash: t("tasks:trash"),
    restore: t("tasks:restore"),
    purge: t("tasks:purge"),
  }
  const taskStates: Record<string, string> = {
    submitted: t("tasks:submitted"),
    queued: t("tasks:queued"),
    running: t("tasks:running"),
    completed: t("tasks:completed"),
    failed: t("tasks:failed"),
    rejected: t("tasks:rejected"),
    pending: t("files:batchPending"),
    preparing: t("files:batchPreparing"),
    committed: t("files:batchCommitted"),
    cleaning: t("files:batchCleaning"),
    covered: t("files:batchCovered"),
    unavailable: t("files:batchUnavailable"),
  }
  const date = (value: string | Date) =>
    format.dateTime(new Date(value), "UTC", { dateStyle: "medium" })
  const viewProjects = (
    <Link
      className="inline-flex min-h-6 shrink-0 items-center gap-1 text-xs leading-6 whitespace-nowrap text-muted-foreground transition-colors hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring [&>svg]:size-3.5 [&>svg]:rtl:rotate-180"
      to="/app/projects/$organizationId"
      params={{ organizationId }}
    >
      {t("dashboard:viewAll")}
      <ArrowRightIcon aria-hidden="true" />
    </Link>
  )

  return (
    <>
      <div className="grid min-w-0 grid-cols-[repeat(var(--metric-count,3),minmax(0,1fr))] overflow-hidden rounded-2xl border bg-card @max-[38rem]/dashboard:grid-cols-1">
        {metricData.map(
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
        <DashboardPanel
          title={t("dashboard:projectTrend")}
          icon={<ActivityIcon />}
          meta={t("dashboard:projectTrendDescription")}
        >
          <DashboardState
            pending={activity.isPending}
            error={activity.error}
            forbidden={forbidden(activity.error)}
            onRetry={() => void activity.refetch()}
          >
            <DashboardTrend
              series={[
                {
                  id: "changes",
                  label: t("dashboard:projectChanges"),
                  tone: "blue",
                  data: activity.data!,
                },
              ]}
              label={t("dashboard:projectTrend")}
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
        <DashboardPanel
          title={t("dashboard:projectStatus")}
          icon={<ChartPieIcon />}
          action={viewProjects}
        >
          <DashboardState
            pending={states.some((query) => query.isPending)}
            error={distributionError}
            forbidden={forbidden(distributionError)}
            onRetry={() => {
              void Promise.all(states.map((query) => query.refetch()))
            }}
          >
            <DashboardDistribution
              totalLabel={t("dashboard:projects")}
              format={format.number}
              items={[
                {
                  id: "active",
                  label: t("projects:active"),
                  value: states[1]!.data!,
                  tone: "blue",
                },
                {
                  id: "draft",
                  label: t("projects:draft"),
                  value: states[0]!.data!,
                  tone: "teal",
                },
                {
                  id: "archived",
                  label: t("projects:archived"),
                  value: states[2]!.data!,
                  tone: "slate",
                },
              ]}
            />
          </DashboardState>
        </DashboardPanel>
      </div>
      <div className="grid min-w-0 grid-cols-1 gap-5 @min-[60rem]/dashboard:grid-cols-2 [&>:only-child]:col-span-full">
        <DashboardPanel
          title={t("dashboard:recentProjects")}
          action={viewProjects}
        >
          <DashboardState
            pending={projects.isPending}
            error={projects.error}
            forbidden={forbidden(projects.error)}
            onRetry={() => void projects.refetch()}
            empty={
              projects.data?.data.items.length === 0
                ? t("dashboard:noRecentProjects")
                : undefined
            }
          >
            <ul className="-mx-2 flex min-w-0 flex-col [&>li]:min-w-0 [&>li]:motion-safe:animate-dashboard-record [&>li+li]:border-t [&>li+li]:border-border/60">
              {projects.data?.data.items.map((project, index) => (
                <li
                  key={project.id}
                  style={{ "--row-index": index } as CSSProperties}
                >
                  <Link
                    className="group/record flex min-w-0 items-center gap-3 rounded-xl px-2 py-3 transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                    to="/app/projects/$organizationId/$projectId"
                    params={{ organizationId, projectId: project.id }}
                  >
                    <span className="grid size-9 shrink-0 place-items-center rounded-xl border border-primary/10 bg-primary/5 text-primary [&>svg]:size-4 [&>svg]:stroke-[1.6]">
                      <FolderKanbanIcon aria-hidden="true" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm leading-5 font-medium text-foreground">
                        {project.name}
                      </p>
                      <p className="mt-1 text-xs leading-5 wrap-anywhere text-muted-foreground">
                        {t("dashboard:updatedAt", {
                          date: date(project.updatedAt),
                        })}
                      </p>
                    </div>
                    <DashboardBadge
                      tone={
                        project.status === "active" ? "positive" : "neutral"
                      }
                    >
                      {t(`projects:${project.status}`)}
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
        <DashboardPanel
          title={t("dashboard:recentTasks")}
          action={
            <Link
              className="inline-flex min-h-6 shrink-0 items-center gap-1 text-xs leading-6 whitespace-nowrap text-muted-foreground transition-colors hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring [&>svg]:size-3.5 [&>svg]:rtl:rotate-180"
              to="/app/tasks/$organizationId"
              params={{ organizationId }}
              search={{ page: 1, pageSize: 20 }}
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
                  key={`${task.source}:${task.id}`}
                  style={{ "--row-index": index } as CSSProperties}
                >
                  <Link
                    className="group/record flex min-w-0 items-center gap-3 rounded-xl px-2 py-3 transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                    to="/app/tasks/$organizationId"
                    params={{ organizationId }}
                    search={{
                      page: 1,
                      pageSize: 20,
                      source: task.source,
                      taskId: task.id,
                    }}
                  >
                    <span className="grid size-9 shrink-0 place-items-center rounded-xl border border-primary/10 bg-primary/5 text-primary [&>svg]:size-4 [&>svg]:stroke-[1.6]">
                      <FileTextIcon aria-hidden="true" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm leading-5 font-medium text-foreground">
                        {taskTypes[task.type]}
                      </p>
                      <p className="mt-1 text-xs leading-5 wrap-anywhere text-muted-foreground">
                        <time dateTime={task.createdAt}>
                          {date(task.createdAt)}
                        </time>
                      </p>
                    </div>
                    <div className="flex max-w-[45%] shrink-0 flex-wrap items-center justify-end gap-1.5">
                      {task.status ? (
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
                      ) : (
                        task.states?.map((part) => (
                          <DashboardBadge key={part.state}>
                            {t("dashboard:stateQuantity", {
                              state: taskStates[part.state],
                              quantity: format.number(part.count),
                            })}
                          </DashboardBadge>
                        ))
                      )}
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          </DashboardState>
        </DashboardPanel>
      </div>
      <DashboardPanel
        title={t("dashboard:recentMembers")}
        action={
          <Link
            className="inline-flex min-h-6 shrink-0 items-center gap-1 text-xs leading-6 whitespace-nowrap text-muted-foreground transition-colors hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring [&>svg]:size-3.5 [&>svg]:rtl:rotate-180"
            to="/app/members/$organizationId"
            params={{ organizationId }}
          >
            {t("dashboard:viewAll")}
            <ArrowRightIcon aria-hidden="true" />
          </Link>
        }
      >
        <DashboardState
          pending={members.isPending}
          error={members.error}
          forbidden={forbidden(members.error)}
          onRetry={() => void members.refetch()}
          empty={
            members.data?.members.length === 0
              ? t("dashboard:noRecentMembers")
              : undefined
          }
        >
          <ul className="grid min-w-0 grid-cols-1 gap-x-5 gap-y-1 @min-[48rem]/dashboard:grid-cols-2 @min-[60rem]/dashboard:grid-cols-3 [&>li]:min-w-0 [&>li>a]:py-2">
            {members.data?.members.map((member) => (
              <li key={member.id}>
                <Link
                  className="group/record flex min-w-0 items-center gap-3 rounded-xl px-2 py-3 transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                  to="/app/members/$organizationId"
                  params={{ organizationId }}
                >
                  <DashboardAvatar name={member.user.name} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm leading-5 font-medium text-foreground">
                      {member.user.name}
                    </p>
                    <p className="mt-1 text-xs leading-5 wrap-anywhere text-muted-foreground">
                      {member.role === "owner" ||
                      member.role === "admin" ||
                      member.role === "member"
                        ? t(`organization:role_${member.role}`)
                        : member.role}
                    </p>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </DashboardState>
      </DashboardPanel>
    </>
  )
}
