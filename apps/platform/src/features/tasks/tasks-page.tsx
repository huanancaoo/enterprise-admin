import { isPlatformTaskActive as active } from "./task-utils"
import { useQuery } from "@tanstack/react-query"

import { useTranslation } from "react-i18next"

import { useAuthenticatedSession } from "@tenaro/ui/auth"

import { AdminPage } from "@tenaro/ui/layout"

import { listPlatformTasks } from "@tenaro/api-client"

import {
  PlatformTaskPageSchema,
  type PlatformTask,
} from "@tenaro/contracts/platform-tasks"

import {
  DataTable,
  createDataTableColumnHelper,
  getDataTableQueryStatus,
} from "@tenaro/ui/data-table"

import { createFormatter } from "@tenaro/i18n"

import { useUiLocale } from "@tenaro/i18n/react"

import { Button } from "@tenaro/ui/components/button"

import { Badge } from "@tenaro/ui/components/badge"

import { usePlatformAccessFailure } from "../../lib/use-platform-access-failure"

import { PlatformTaskDetails } from "./task-details"
import { platformTaskKeys } from "./task-utils"

export type PlatformTasksSearch = {
  page: number
  pageSize: number
  taskId?: string
}

const columns = createDataTableColumnHelper<PlatformTask>()

export function PlatformTasksPage({
  search,
  onSearchChange,
}: {
  search: PlatformTasksSearch
  onSearchChange: (next: PlatformTasksSearch) => void
}) {
  const { t } = useTranslation(["platformTasks", "common"])
  const user = useAuthenticatedSession()!.user
  const locale = useUiLocale()
  const query = useQuery({
    queryKey: [
      ...platformTaskKeys.scope(user.id),
      "list",
      search.page,
      search.pageSize,
    ],
    queryFn: async ({ signal }) =>
      PlatformTaskPageSchema.parse(
        (
          await listPlatformTasks(
            { page: search.page, pageSize: search.pageSize },
            { signal }
          )
        ).data
      ),
    retry: false,
    refetchInterval: (query) =>
      query.state.error
        ? false
        : query.state.data?.items.some((item) => active(item.status))
          ? 1500
          : false,
  })
  usePlatformAccessFailure(query.error)
  const resources: Record<string, string> = {
    employees: t("employee"),
    roles: t("role"),
    posts: t("post"),
    dictionaries: t("dictionary"),
    "dictionary-items": t("dictionaryItem"),
    parameters: t("parameter"),
    "audit-events": t("audit"),
    "login-events": t("login"),
    users: t("user"),
    organizations: t("organization"),
    menus: t("menu"),
    departments: t("department"),
    sessions: t("session"),
  }
  const states = {
    pending: t("pending"),
    queued: t("queued"),
    running: t("running"),
    completed: t("completed"),
    failed: t("failed"),
    rejected: t("rejected"),
  }
  const cols = columns.columns([
    columns.accessor("kind", {
      header: t("type"),
      cell: ({ row }) =>
        row.original.kind === "employee-import"
          ? t("employeeImport")
          : t("exportTask", {
              resource: resources[row.original.resource],
            }),
      size: 260,
      meta: { label: t("type") },
    }),
    columns.accessor("status", {
      header: t("status"),
      cell: ({ getValue }) => (
        <Badge variant="secondary">{states[getValue()]}</Badge>
      ),
      size: 120,
      meta: { label: t("status") },
    }),
    columns.accessor("createdAt", {
      header: t("createdAt"),
      cell: ({ getValue }) =>
        createFormatter(locale).dateTime(new Date(getValue()), "UTC"),
      size: 190,
      meta: { label: t("createdAt") },
    }),
    columns.display({
      id: "actions",
      header: t("details"),
      cell: ({ row }) => (
        <Button
          size="sm"
          variant="outline"
          onClick={() => onSearchChange({ ...search, taskId: row.original.id })}
        >
          {t("viewTask")}
        </Button>
      ),
      enableHiding: false,
    }),
  ])
  const pagination = { pageIndex: search.page - 1, pageSize: search.pageSize }
  return (
    <AdminPage
      title={t("title")}
      actions={
        <Button
          size="sm"
          variant="outline"
          onClick={() => void query.refetch()}
        >
          {t("refresh")}
        </Button>
      }
    >
      <DataTable
        columns={cols}
        data={query.data?.items ?? []}
        rowCount={query.data?.total ?? 0}
        getRowId={(item) => item.id}
        status={getDataTableQueryStatus(query)}
        error={query.error?.message}
        onRetry={() => void query.refetch()}
        empty={{ title: t("noTasks") }}
        manualPagination
        enableSorting={false}
        enableRowSelection={false}
        showSearch={false}
        state={{ pagination }}
        onPaginationChange={(updater) => {
          const next =
            typeof updater === "function" ? updater(pagination) : updater
          onSearchChange({
            page: next.pageSize === search.pageSize ? next.pageIndex + 1 : 1,
            pageSize: next.pageSize,
          })
        }}
      />
      {search.taskId && (
        <PlatformTaskDetails
          taskId={search.taskId}
          onClose={() => onSearchChange({ ...search, taskId: undefined })}
        />
      )}
    </AdminPage>
  )
}
