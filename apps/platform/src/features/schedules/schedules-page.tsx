import { functionalUpdate } from "@tanstack/react-router"
import { createContext, useContext, useMemo, useState } from "react"
import {
  Link,
  useNavigate,
  useRouteContext,
  useSearch,
} from "@tanstack/react-router"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useTranslation } from "react-i18next"
import { useAuthenticatedSession } from "@tenaro/ui/auth"
import { AdminPage } from "@tenaro/ui/layout"
import { ConfirmDangerAction } from "@tenaro/ui/forms"
import {
  createDataTableColumnHelper,
  DataTable,
  getDataTableQueryStatus,
  getPaginationSearch,
} from "@tenaro/ui/data-table"
import {
  createPlatformSchedule,
  deletePlatformSchedule,
  listPlatformSchedules,
  listPlatformScheduleTypes,
  runPlatformSchedule,
  updatePlatformSchedule,
} from "@tenaro/api-client"
import {
  PlatformSchedulePageSchema,
  PlatformScheduleTypesSchema,
  type CreatePlatformSchedule,
  type PlatformSchedule,
} from "@tenaro/contracts/platform-schedules"
import { createFormatter } from "@tenaro/i18n"
import { useUiLocale } from "@tenaro/i18n/react"
import { Badge } from "@tenaro/ui/components/badge"
import { Button } from "@tenaro/ui/components/button"
import { usePlatformAccessFailure } from "../../lib/use-platform-access-failure"
import { ScheduleEditor } from "./editor"
import { dateTimeOptions } from "./schedule-format"

const schedules = createDataTableColumnHelper<PlatformSchedule>()

const EMPTY_SCHEDULES: PlatformSchedule[] = []

const initial: CreatePlatformSchedule = {
  name: "",
  type: "platform.health-check",
  cron: "*/5 * * * *",
  timeZone: "Asia/Shanghai",
  status: "enabled",
}

export function PlatformSchedulesPage() {
  const { t } = useTranslation(["monitor", "common", "catalogs"])
  const user = useAuthenticatedSession()!.user
  const { platformAccess } = useRouteContext({ from: "/platform" })
  const search = useSearch({ from: "/platform/schedules" })
  const navigate = useNavigate({ from: "/platform/schedules" })
  const client = useQueryClient()
  const locale = useUiLocale()
  const [editing, setEditing] = useState<PlatformSchedule | "new" | null>(null)
  const [notice, setNotice] = useState<string>()
  const prefix = ["platform", user.id, "schedules"]
  const query = useQuery({
    queryKey: [...prefix, search],
    queryFn: async ({ signal }) =>
      PlatformSchedulePageSchema.parse(
        (await listPlatformSchedules(search, { signal })).data
      ),
    retry: false,
  })
  const types = useQuery({
    queryKey: [...prefix, "types"],
    queryFn: async ({ signal }) =>
      PlatformScheduleTypesSchema.parse(
        (await listPlatformScheduleTypes({ signal })).data
      ),
    retry: false,
  })
  const canManage = platformAccess.permissions.includes(
    "platform.schedule:manage"
  )
  const canEdit =
    canManage && platformAccess.permissions.includes("platform.monitor:read")
  const canRun =
    platformAccess.permissions.includes("platform.schedule:run") &&
    platformAccess.permissions.includes("platform.monitor:read")
  const execute = useMutation({
    mutationFn: async (schedule: PlatformSchedule) =>
      runPlatformSchedule(schedule.id),
    onSuccess: async (_, schedule) => {
      setNotice(t("monitor:scheduleRunSubmitted", { name: schedule.name }))
      await client.invalidateQueries({ queryKey: prefix })
    },
  })
  usePlatformAccessFailure(query.error ?? types.error ?? execute.error)
  const statusLabels = useMemo(
    () => ({
      enabled: t("monitor:scheduleEnabled"),
      disabled: t("monitor:scheduleDisabled"),
    }),
    [t]
  )
  const columns = useMemo(
    () =>
      schedules.columns([
        schedules.accessor("name", {
          header: t("monitor:scheduleName"),
          size: 220,
          meta: { label: t("monitor:scheduleName") },
        }),
        schedules.accessor("type", {
          header: t("monitor:scheduleType"),
          cell: () => t("monitor:healthCheckType"),
          size: 200,
          enableSorting: false,
          meta: { label: t("monitor:scheduleType") },
        }),
        schedules.accessor("cron", {
          header: t("monitor:scheduleTiming"),
          enableSorting: false,
          size: 200,
          cell: ({ row }) => (
            <div>
              <p className="font-mono" dir="ltr">
                {row.original.cron}
              </p>
              <p className="text-xs text-muted-foreground" dir="ltr">
                {row.original.timeZone}
              </p>
            </div>
          ),
          meta: { label: t("monitor:scheduleTiming") },
        }),
        schedules.accessor("status", {
          header: t("monitor:scheduleStatus"),
          cell: ({ getValue }) => (
            <Badge variant={getValue() === "enabled" ? "secondary" : "outline"}>
              {statusLabels[getValue()]}
            </Badge>
          ),
          enableSorting: false,
          size: 120,
          meta: {
            label: t("monitor:scheduleStatus"),
            facetMode: "single",
            facetOptions: Object.entries(statusLabels).map(
              ([value, label]) => ({ value, label })
            ),
          },
        }),
        schedules.accessor("nextRunAt", {
          header: t("monitor:nextRunAt"),
          size: 240,
          cell: ({ row, getValue }) =>
            getValue()
              ? createFormatter(locale).dateTime(
                  new Date(getValue()!),
                  row.original.timeZone,
                  dateTimeOptions
                )
              : "—",
          meta: { label: t("monitor:nextRunAt") },
        }),
        schedules.accessor("lastRunAt", {
          header: t("monitor:lastRunAt"),
          size: 240,
          enableSorting: false,
          cell: ({ row, getValue }) =>
            getValue()
              ? createFormatter(locale).dateTime(
                  new Date(getValue()!),
                  row.original.timeZone,
                  dateTimeOptions
                )
              : "—",
          meta: { label: t("monitor:lastRunAt") },
        }),
        schedules.display({
          id: "actions",
          header: t("catalogs:actions"),
          size: 330,
          cell: ({ row }) => <ScheduleActions schedule={row.original} />,
        }),
      ]),
    [t, statusLabels, locale]
  )
  const pagination = { pageIndex: search.page - 1, pageSize: search.pageSize }
  const sorting = [{ id: search.sortBy, desc: search.sortOrder === "desc" }]
  const columnFilters = search.status
    ? [{ id: "status", value: search.status }]
    : []
  return (
    <AdminPage
      title={t("monitor:schedulesTitle")}
      actions={
        getDataTableQueryStatus(query) !== "forbidden" &&
        canManage && (
          <Button
            size="sm"
            disabled={
              !types.data?.some(
                (type) =>
                  type.type === "platform.health-check" &&
                  type.requiredPermissions.every((permission) =>
                    platformAccess.permissions.includes(permission)
                  )
              )
            }
            onClick={() => setEditing("new")}
          >
            {t("monitor:createSchedule")}
          </Button>
        )
      }
      description={t("monitor:schedulesDescription")}
    >
      {notice && (
        <p role="status" className="text-sm">
          {notice}
        </p>
      )}
      {execute.error && (
        <p role="alert" className="text-sm text-destructive">
          {execute.error.message}
        </p>
      )}
      {types.error && canManage && (
        <p role="alert" className="text-sm text-destructive">
          {types.error.message}
        </p>
      )}
      {canManage && !canEdit && (
        <p className="text-sm text-muted-foreground">
          {t("monitor:schedulePermissionHint")}
        </p>
      )}
      <ScheduleActionsContext
        value={{
          canManage,
          canEdit,
          canReadRuns: platformAccess.permissions.includes(
            "platform.monitor:read"
          ),
          canRun,
          runPending: execute.isPending,
          onEdit: setEditing,
          onRun: (schedule) => {
            setNotice(undefined)
            execute.mutate(schedule)
          },
          onChanged: () => client.invalidateQueries({ queryKey: prefix }),
        }}
      >
        <DataTable
          columns={columns}
          data={query.data?.items ?? EMPTY_SCHEDULES}
          rowCount={query.data?.total ?? 0}
          getRowId={(row) => row.id}
          status={getDataTableQueryStatus(query)}
          error={query.error?.message}
          onRetry={() => void query.refetch()}
          empty={{ title: t("monitor:noSchedules") }}
          manualPagination
          manualFiltering
          manualSorting
          enableRowSelection={false}
          enableMultiSort={false}
          searchPlaceholder={t("monitor:searchSchedules")}
          state={{
            pagination,
            sorting,
            columnFilters,
            globalFilter: search.q ?? "",
          }}
          toolbarActions={
            <>
              <Button
                variant="outline"
                size="sm"
                onClick={() => void query.refetch()}
              >
                {t("monitor:refresh")}
              </Button>
            </>
          }
          onGlobalFilterChange={(updater) => {
            const q = functionalUpdate(updater, search.q ?? "")
            void navigate({ search: { ...search, page: 1, q: q || undefined } })
          }}
          onColumnFiltersChange={(updater) => {
            const next = functionalUpdate(updater, columnFilters)
            const status = next.find((filter) => filter.id === "status")?.value
            void navigate({
              search: {
                ...search,
                page: 1,
                status:
                  status === "enabled" || status === "disabled"
                    ? status
                    : undefined,
              },
            })
          }}
          onSortingChange={(updater) => {
            const next = functionalUpdate(updater, sorting)[0]
            void navigate({
              search: {
                ...search,
                page: 1,
                sortBy:
                  next?.id === "name" || next?.id === "nextRunAt"
                    ? next.id
                    : "createdAt",
                sortOrder: next?.desc ? "desc" : "asc",
              },
            })
          }}
          onPaginationChange={(updater) =>
            void navigate({
              search: {
                ...search,
                ...getPaginationSearch(pagination, updater),
              },
            })
          }
          onResetFilters={() =>
            void navigate({
              search: { ...search, page: 1, q: undefined, status: undefined },
            })
          }
        />
      </ScheduleActionsContext>
      {editing && (
        <ScheduleEditor
          editing={editing !== "new"}
          initial={
            editing === "new"
              ? initial
              : {
                  name: editing.name,
                  type: editing.type,
                  cron: editing.cron,
                  timeZone: editing.timeZone,
                  status: editing.status,
                }
          }
          onClose={() => setEditing(null)}
          onSave={async (value) => {
            if (editing === "new") await createPlatformSchedule(value)
            else
              await updatePlatformSchedule(editing.id, {
                ...value,
                expectedVersion: editing.version,
              })
            await client.invalidateQueries({ queryKey: prefix })
          }}
        />
      )}
    </AdminPage>
  )
}

type ScheduleActionHandlers = {
  canManage: boolean
  canEdit: boolean
  canReadRuns: boolean
  canRun: boolean
  runPending: boolean
  onEdit: (schedule: PlatformSchedule) => void
  onRun: (schedule: PlatformSchedule) => void
  onChanged: () => Promise<unknown>
}

const ScheduleActionsContext = createContext<ScheduleActionHandlers | null>(
  null
)

function ScheduleActions({ schedule }: { schedule: PlatformSchedule }) {
  const {
    canManage,
    canEdit,
    canReadRuns,
    canRun,
    runPending,
    onEdit,
    onRun,
    onChanged,
  } = useContext(ScheduleActionsContext)!
  const { t } = useTranslation(["monitor", "common", "catalogs"])
  const [deleteOpen, setDeleteOpen] = useState(false)
  const change = useMutation({
    mutationFn: async () =>
      updatePlatformSchedule(schedule.id, {
        name: schedule.name,
        type: schedule.type,
        cron: schedule.cron,
        timeZone: schedule.timeZone,
        status: schedule.status === "enabled" ? "disabled" : "enabled",
        expectedVersion: schedule.version,
      }),
    onSuccess: () => onChanged(),
  })
  const remove = useMutation({
    mutationFn: async () => deletePlatformSchedule(schedule.id),
    onSuccess: async () => {
      setDeleteOpen(false)
      await onChanged()
    },
  })
  usePlatformAccessFailure(change.error ?? remove.error)
  return (
    <div className="space-y-1">
      <div className="flex flex-wrap gap-1">
        {canReadRuns && (
          <Button
            size="xs"
            variant="ghost"
            nativeButton={false}
            role="link"
            render={
              <Link
                to="/platform/schedules/$scheduleId/runs"
                params={{ scheduleId: schedule.id }}
                search={{ page: 1, pageSize: 20 }}
              />
            }
          >
            {t("monitor:scheduleRuns")}
          </Button>
        )}
        {canRun && (
          <Button
            size="xs"
            variant="outline"
            disabled={runPending}
            onClick={() => onRun(schedule)}
          >
            {t("monitor:runSchedule")}
          </Button>
        )}
        {canEdit && (
          <>
            <Button size="xs" variant="ghost" onClick={() => onEdit(schedule)}>
              {t("catalogs:edit")}
            </Button>
            <Button
              size="xs"
              variant="ghost"
              disabled={change.isPending}
              onClick={() => change.mutate()}
            >
              {schedule.status === "enabled"
                ? t("monitor:disableSchedule")
                : t("monitor:enableSchedule")}
            </Button>
          </>
        )}
        {canManage && (
          <ConfirmDangerAction
            open={deleteOpen}
            onOpenChange={(open) => {
              setDeleteOpen(open)
              if (open) remove.reset()
            }}
            triggerLabel={t("catalogs:delete")}
            title={t("monitor:deleteSchedule")}
            description={t("monitor:deleteScheduleHint", {
              name: schedule.name,
            })}
            confirmLabel={t("catalogs:delete")}
            cancelLabel={t("common:cancel")}
            pendingLabel={t("common:submitting")}
            pending={remove.isPending}
            error={remove.error?.message}
            onConfirm={() => remove.mutate()}
          />
        )}
      </div>
      {change.error && (
        <p role="alert" className="text-xs text-destructive">
          {change.error.message}
        </p>
      )}
    </div>
  )
}
