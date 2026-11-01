import { functionalUpdate } from "@tanstack/react-router"
import { Link, useNavigate, useParams, useSearch } from "@tanstack/react-router"
import { useQuery } from "@tanstack/react-query"
import { useTranslation } from "react-i18next"
import { useAuthenticatedSession } from "@tenaro/ui/auth"
import { AdminPage } from "@tenaro/ui/layout"
import {
  createDataTableColumnHelper,
  DataTable,
  getDataTableQueryStatus,
  getPaginationSearch,
} from "@tenaro/ui/data-table"
import { listPlatformScheduleRuns } from "@tenaro/api-client"
import {
  PlatformScheduleRunPageSchema,
  type PlatformScheduleRun,
} from "@tenaro/contracts/platform-schedules"
import { createFormatter } from "@tenaro/i18n"
import { useUiLocale } from "@tenaro/i18n/react"
import { Badge } from "@tenaro/ui/components/badge"
import { Button } from "@tenaro/ui/components/button"
import { usePlatformAccessFailure } from "../../lib/use-platform-access-failure"
import { dateTimeOptions } from "./schedule-format"

const runs = createDataTableColumnHelper<PlatformScheduleRun>()

const EMPTY_RUNS: PlatformScheduleRun[] = []

export function PlatformScheduleRunsPage() {
  const { t } = useTranslation(["monitor", "common", "catalogs"])
  const user = useAuthenticatedSession()!.user
  const { scheduleId } = useParams({
    from: "/platform/schedules/$scheduleId/runs",
  })
  const search = useSearch({ from: "/platform/schedules/$scheduleId/runs" })
  const navigate = useNavigate({ from: "/platform/schedules/$scheduleId/runs" })
  const locale = useUiLocale()
  const statuses = {
    running: t("monitor:runRunning"),
    succeeded: t("monitor:runSucceeded"),
    failed: t("monitor:runFailed"),
    rejected: t("monitor:runRejected"),
  }
  const triggers = {
    manual: t("monitor:triggerManual"),
    automatic: t("monitor:triggerAutomatic"),
  }
  const errors = {
    FORBIDDEN: t("monitor:runForbidden"),
    ACCOUNT_SUSPENDED: t("monitor:runAccountSuspended"),
    ASSIGNMENT_INACTIVE: t("monitor:runAssignmentInactive"),
    EXECUTION_FAILED: t("monitor:runExecutionFailed"),
    INTERRUPTED: t("monitor:runInterrupted"),
    AUTHORIZATION_UNAVAILABLE: t("monitor:runAuthorizationUnavailable"),
  }
  const query = useQuery({
    queryKey: ["platform", user.id, "schedule-runs", scheduleId, search],
    queryFn: async ({ signal }) =>
      PlatformScheduleRunPageSchema.parse(
        (await listPlatformScheduleRuns(scheduleId, search, { signal })).data
      ),
    retry: false,
    refetchInterval: (query) =>
      query.state.error
        ? false
        : query.state.data?.items.some((run) => run.status === "running")
          ? 1500
          : false,
  })
  usePlatformAccessFailure(query.error)
  const columns = runs.columns([
    runs.accessor("startedAt", {
      header: t("monitor:runStartedAt"),
      size: 240,
      cell: ({ getValue }) =>
        createFormatter(locale).dateTime(
          new Date(getValue()),
          "UTC",
          dateTimeOptions
        ),
      meta: { label: t("monitor:runStartedAt") },
    }),
    runs.accessor("finishedAt", {
      header: t("monitor:runFinishedAt"),
      size: 240,
      cell: ({ getValue }) =>
        getValue()
          ? createFormatter(locale).dateTime(
              new Date(getValue()!),
              "UTC",
              dateTimeOptions
            )
          : "—",
      meta: { label: t("monitor:runFinishedAt") },
    }),
    runs.accessor("trigger", {
      header: t("monitor:runTrigger"),
      size: 120,
      cell: ({ getValue }) => triggers[getValue()],
      meta: { label: t("monitor:runTrigger") },
    }),
    runs.accessor("status", {
      header: t("monitor:runStatus"),
      size: 130,
      cell: ({ getValue }) => (
        <Badge
          variant={
            getValue() === "failed" || getValue() === "rejected"
              ? "destructive"
              : "secondary"
          }
        >
          {statuses[getValue()]}
        </Badge>
      ),
      meta: {
        label: t("monitor:runStatus"),
        facetMode: "single",
        facetOptions: Object.entries(statuses).map(([value, label]) => ({
          value,
          label,
        })),
      },
    }),
    runs.accessor("durationMs", {
      header: t("monitor:runDuration"),
      size: 120,
      cell: ({ getValue }) =>
        getValue() === null
          ? "—"
          : t("monitor:durationMs", { value: getValue()! }),
      meta: { label: t("monitor:runDuration") },
    }),
    runs.display({
      id: "result",
      header: t("monitor:runResult"),
      size: 400,
      cell: ({ row }) =>
        row.original.result ? (
          <div className="flex flex-wrap gap-1">
            {row.original.result.probes.map((probe) => (
              <Badge
                key={probe.key}
                variant={probe.status === "down" ? "destructive" : "outline"}
              >
                {t("monitor:probeResult", {
                  dependency: t(`monitor:dependency-${probe.key}`),
                  status: t(`monitor:status-${probe.status}`),
                })}
              </Badge>
            ))}
          </div>
        ) : row.original.errorCode ? (
          <span className="text-destructive">
            {errors[row.original.errorCode]}
          </span>
        ) : (
          "—"
        ),
    }),
  ])
  const pagination = { pageIndex: search.page - 1, pageSize: search.pageSize }
  const columnFilters = search.status
    ? [{ id: "status", value: search.status }]
    : []
  return (
    <AdminPage
      title={t("monitor:scheduleRuns")}
      description={query.data?.items[0]?.scheduleName}
      meta={
        <Badge variant="outline">
          {t("monitor:runTimeZone", { timeZone: "UTC" })}
        </Badge>
      }
      back={
        <Button
          size="sm"
          variant="ghost"
          nativeButton={false}
          role="link"
          render={
            <Link
              to="/platform/schedules"
              search={{
                page: 1,
                pageSize: 20,
                sortBy: "createdAt",
                sortOrder: "desc",
              }}
            />
          }
        >
          {t("monitor:backToSchedules")}
        </Button>
      }
    >
      <p className="text-xs text-muted-foreground">
        {t("monitor:scheduleResultHint")}
      </p>
      <DataTable
        paginationLabel={t("monitor:scheduleRuns")}
        columns={columns}
        data={query.data?.items ?? EMPTY_RUNS}
        rowCount={query.data?.total ?? 0}
        getRowId={(row) => row.id}
        status={getDataTableQueryStatus(query)}
        error={query.error?.message}
        onRetry={() => void query.refetch()}
        empty={{ title: t("monitor:noScheduleRuns") }}
        manualPagination
        manualFiltering
        enableSorting={false}
        enableRowSelection={false}
        showSearch={false}
        state={{ pagination, columnFilters }}
        toolbarActions={
          <Button
            size="sm"
            variant="outline"
            onClick={() => void query.refetch()}
          >
            {t("monitor:refresh")}
          </Button>
        }
        onColumnFiltersChange={(updater) => {
          const next = functionalUpdate(updater, columnFilters)
          const status = next.find((filter) => filter.id === "status")?.value
          void navigate({
            search: {
              ...search,
              page: 1,
              status:
                status === "running" ||
                status === "succeeded" ||
                status === "failed" ||
                status === "rejected"
                  ? status
                  : undefined,
            },
          })
        }}
        onPaginationChange={(updater) =>
          void navigate({
            search: { ...search, ...getPaginationSearch(pagination, updater) },
          })
        }
        onResetFilters={() =>
          void navigate({ search: { ...search, page: 1, status: undefined } })
        }
      />
    </AdminPage>
  )
}
