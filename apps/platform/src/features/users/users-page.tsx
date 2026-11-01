import { functionalUpdate } from "@tanstack/react-router"
import { PlatformExportButton } from "../tasks/task-actions"
import { useMemo } from "react"
import { useQuery } from "@tanstack/react-query"
import {
  Link,
  useNavigate,
  useRouteContext,
  useSearch,
} from "@tanstack/react-router"
import { useTranslation } from "react-i18next"
import { type PlatformUsersPage } from "@tenaro/contracts/platform"
import { AdminPage } from "@tenaro/ui/layout"
import { useAuthenticatedSession } from "@tenaro/ui/auth"
import { createFormatter } from "@tenaro/i18n"
import { useUiLocale } from "@tenaro/i18n/react"
import { Badge } from "@tenaro/ui/components/badge"
import {
  DataTable,
  createDataTableColumnHelper,
  getDataTableQueryStatus,
  getPaginationSearch,
} from "@tenaro/ui/data-table"
import { usePlatformAccessFailure } from "../../lib/use-platform-access-failure"
import { CreatePlatformAccount } from "./account-management"
import { platformUserQueries } from "./user-queries"
import { PlatformPasswordLoginLock } from "./password-login-lock"

type UserRow = PlatformUsersPage["items"][number]

const userColumns = createDataTableColumnHelper<UserRow>()

const EMPTY_USERS: UserRow[] = []

export function PlatformUsersPage() {
  const { t } = useTranslation("organization")
  const { t: identityText } = useTranslation("identity")
  const session = useAuthenticatedSession()!
  const { platformAccess } = useRouteContext({ from: "/platform" })
  const search = useSearch({ from: "/platform/users" })
  const navigate = useNavigate({ from: "/platform/users" })
  const locale = useUiLocale()
  const query = useQuery(platformUserQueries(session.user.id).page(search))
  usePlatformAccessFailure(query.error)
  const columns = useMemo(() => {
    const format = createFormatter(locale)
    return userColumns.columns([
      userColumns.accessor("userId", {
        header: t("platformUserId"),
        cell: ({ getValue }) => (
          <bdi className="font-mono text-xs">{getValue()}</bdi>
        ),
        meta: { label: t("platformUserId") },
        size: 290,
      }),
      userColumns.accessor("name", {
        header: t("platformName"),
        cell: ({ row, getValue }) => (
          <Link
            to="/platform/users/$userId"
            params={{ userId: row.original.userId }}
            className="font-medium wrap-anywhere underline-offset-4 hover:underline focus-visible:rounded-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            {getValue()}
          </Link>
        ),
        meta: { label: t("platformName") },
        size: 220,
      }),
      userColumns.accessor("maskedEmail", {
        header: t("platformMaskedEmail"),
        cell: ({ getValue }) => <bdi>{getValue()}</bdi>,
        meta: { label: t("platformMaskedEmail") },
        size: 230,
      }),
      userColumns.accessor("emailVerified", {
        header: t("platformEmailVerified"),
        cell: ({ getValue }) => (
          <Badge variant={getValue() ? "secondary" : "outline"}>
            {getValue() ? t("platformVerified") : t("platformUnverified")}
          </Badge>
        ),
        meta: { label: t("platformEmailVerified") },
      }),
      userColumns.accessor("status", {
        header: identityText("accountStatus"),
        cell: ({ getValue }) => (
          <Badge
            variant={getValue() === "active" ? "secondary" : "destructive"}
          >
            {identityText(getValue())}
          </Badge>
        ),
        meta: { label: identityText("accountStatus") },
      }),
      userColumns.accessor("lockedUntil", {
        header: identityText("passwordLoginLock"),
        cell: ({ row, getValue }) => (
          <PlatformPasswordLoginLock
            userId={row.original.userId}
            name={row.original.name}
            lockedUntil={getValue()}
            canUnlock={platformAccess.permissions.includes(
              "platform.user:unlock"
            )}
          />
        ),
        meta: { label: identityText("passwordLoginLock") },
        size: 220,
      }),
      userColumns.accessor("createdAt", {
        header: t("platformCreatedAt"),
        cell: ({ getValue }) =>
          format.dateTime(new Date(getValue()), "UTC", {
            dateStyle: "medium",
            timeStyle: "short",
          }),
        meta: { label: t("platformCreatedAt") },
        size: 210,
      }),
      userColumns.accessor("organizationCount", {
        header: t("platformOrganizationCount"),
        cell: ({ getValue }) => format.number(getValue()),
        meta: { label: t("platformOrganizationCount") },
      }),
    ])
  }, [locale, t, identityText, platformAccess.permissions])
  const pagination = { pageIndex: search.page - 1, pageSize: search.pageSize }
  const status = getDataTableQueryStatus(query)
  return (
    <AdminPage
      title={t("platformUsers")}
      actions={
        status !== "forbidden" &&
        platformAccess.permissions.includes("platform.user:create") && (
          <CreatePlatformAccount
            onCreated={(user) => {
              void navigate({
                to: "/platform/users/$userId",
                params: { userId: user.userId },
              })
            }}
          />
        )
      }
    >
      <DataTable
        paginationLabel={t("platformUsers")}
        columns={columns}
        data={query.data?.items ?? EMPTY_USERS}
        getRowId={(row) => row.userId}
        rowCount={query.data?.total ?? 0}
        status={status}
        error={query.error instanceof Error ? query.error.message : undefined}
        onRetry={() => void query.refetch()}
        manualPagination
        manualFiltering
        manualSorting
        enableSorting={false}
        enableRowSelection={false}
        searchPlaceholder={t("platformUsersSearch")}
        searchMaxLength={200}
        toolbarActions={
          <>
            {platformAccess.permissions.includes("platform.user:export") && (
              <PlatformExportButton resource="user" filters={search} />
            )}
          </>
        }
        state={{ globalFilter: search.q ?? "", pagination }}
        onResetFilters={() =>
          void navigate({ search: { ...search, page: 1, q: undefined } })
        }
        onGlobalFilterChange={(updater) => {
          const q = functionalUpdate(updater, search.q ?? "")
          void navigate({ search: { ...search, page: 1, q: q || undefined } })
        }}
        onPaginationChange={(updater) =>
          void navigate({
            search: { ...search, ...getPaginationSearch(pagination, updater) },
          })
        }
      />
    </AdminPage>
  )
}
