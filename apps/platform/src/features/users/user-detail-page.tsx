import { useMemo, useState } from "react"
import { useQuery } from "@tanstack/react-query"
import { Link, useParams, useRouteContext } from "@tanstack/react-router"
import { useTranslation } from "react-i18next"
import { ApiClientError } from "@tenaro/api-client"
import { type PlatformUserDetail } from "@tenaro/contracts/platform"
import {
  ErrorState,
  LoadingState,
  NotFoundContent,
  PermissionDeniedState,
} from "@tenaro/ui/feedback"
import { AdminPage } from "@tenaro/ui/layout"
import { useAuthenticatedSession } from "@tenaro/ui/auth"
import { createFormatter } from "@tenaro/i18n"
import { useUiLocale } from "@tenaro/i18n/react"
import { ArrowLeftIcon } from "lucide-react"
import { Badge } from "@tenaro/ui/components/badge"
import { Card, CardContent, CardHeader } from "@tenaro/ui/components/card"
import { Button, buttonVariants } from "@tenaro/ui/components/button"
import { DataTable, createDataTableColumnHelper } from "@tenaro/ui/data-table"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@tenaro/ui/components/dialog"
import { usePlatformAccessFailure } from "../../lib/use-platform-access-failure"
import { PlatformAccountActions } from "./account-management"
import { platformUserQueries } from "./user-queries"
import { PlatformPasswordLoginLock } from "./password-login-lock"
import { SensitiveProfile } from "./sensitive-profile"

export function PlatformUserDetailPage() {
  const { t } = useTranslation("organization")
  const { t: identityText } = useTranslation("identity")
  const { userId } = useParams({ from: "/platform/users/$userId" })
  const { platformAccess } = useRouteContext({ from: "/platform" })
  const session = useAuthenticatedSession()!
  const format = createFormatter(useUiLocale())
  const [open, setOpen] = useState(false)
  const query = useQuery(platformUserQueries(session.user.id).detail(userId))
  usePlatformAccessFailure(query.error)
  if (query.isPending)
    return (
      <AdminPage title={t("platformUsers")}>
        <LoadingState />
      </AdminPage>
    )
  if (query.isError)
    return (
      <AdminPage title={t("platformUsers")}>
        {query.error instanceof ApiClientError && query.error.status === 404 ? (
          <NotFoundContent />
        ) : query.error instanceof ApiClientError &&
          query.error.status === 403 ? (
          <PermissionDeniedState />
        ) : (
          <ErrorState onRetry={() => void query.refetch()} />
        )}
      </AdminPage>
    )
  const user = query.data
  return (
    <AdminPage
      title={user.name}
      back={
        <Link
          to="/platform/users"
          search={{ page: 1, pageSize: 20 }}
          className={buttonVariants({ variant: "ghost", size: "sm" })}
        >
          <ArrowLeftIcon className="size-4 rtl:rotate-180" />
          {t("platformUsers")}
        </Link>
      }
      actions={
        [
          "platform.user:update",
          "platform.user:suspend",
          "platform.user:resetPassword",
        ].some((permission) =>
          platformAccess.permissions.includes(permission)
        ) && (
          <PlatformAccountActions
            key={`${user.userId}-${user.version}`}
            user={user}
            permissions={platformAccess.permissions}
          />
        )
      }
    >
      <Card>
        <CardContent>
          <dl className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 [&_dd]:mt-1 [&_dd]:font-medium [&_dd]:break-words [&_dt]:text-sm [&_dt]:text-muted-foreground [&>div]:min-w-0">
            <div>
              <dt>{t("platformUserId")}</dt>
              <dd>
                <bdi className="font-mono text-xs">{user.userId}</bdi>
              </dd>
            </div>
            <div>
              <dt>{t("platformMaskedEmail")}</dt>
              <dd>
                <bdi>{user.maskedEmail}</bdi>
              </dd>
            </div>
            <div>
              <dt>{identityText("accountStatus")}</dt>
              <dd>
                <Badge
                  variant={
                    user.status === "active" ? "secondary" : "destructive"
                  }
                >
                  {identityText(user.status)}
                </Badge>
              </dd>
            </div>
            <div>
              <dt>{identityText("passwordLoginLock")}</dt>
              <dd>
                <PlatformPasswordLoginLock
                  userId={user.userId}
                  name={user.name}
                  lockedUntil={user.lockedUntil}
                  canUnlock={platformAccess.permissions.includes(
                    "platform.user:unlock"
                  )}
                  showExpiry
                />
              </dd>
            </div>
            <div>
              <dt>{t("platformEmailVerified")}</dt>
              <dd>
                <Badge variant={user.emailVerified ? "secondary" : "outline"}>
                  {user.emailVerified
                    ? t("platformVerified")
                    : t("platformUnverified")}
                </Badge>
              </dd>
            </div>
            <div>
              <dt>{t("platformTwoFactorEnabled")}</dt>
              <dd>
                <Badge
                  variant={user.twoFactorEnabled ? "secondary" : "outline"}
                >
                  {user.twoFactorEnabled
                    ? t("platformEnabled")
                    : t("platformDisabled")}
                </Badge>
              </dd>
            </div>
            <div>
              <dt>{t("platformCreatedAt")}</dt>
              <dd>
                {format.dateTime(new Date(user.createdAt), "UTC", {
                  dateStyle: "medium",
                  timeStyle: "short",
                })}
              </dd>
            </div>
          </dl>
        </CardContent>
      </Card>
      {platformAccess.permissions.includes("platform.user:readSensitive") && (
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger render={<Button variant="secondary" />}>
            {t("platformReadFullEmail")}
          </DialogTrigger>
          <DialogContent showCloseButton={false}>
            <DialogHeader>
              <DialogTitle>{t("platformReadFullEmail")}</DialogTitle>
              <DialogDescription>
                {t("platformSensitiveDescription")}
              </DialogDescription>
            </DialogHeader>
            {open && <SensitiveProfile key={userId} userId={userId} />}
            <DialogClose render={<Button variant="outline" />}>
              {t("platformCloseSensitive")}
            </DialogClose>
          </DialogContent>
        </Dialog>
      )}
      <Card>
        <CardHeader>
          <h2 className="text-lg font-semibold">
            {t("platformUserOrganizations")}
          </h2>
        </CardHeader>
        <CardContent>
          <UserOrganizations data={user.organizations} />
        </CardContent>
      </Card>
    </AdminPage>
  )
}

function UserOrganizations({
  data,
}: {
  data: PlatformUserDetail["organizations"]
}) {
  const { t } = useTranslation("organization")
  const locale = useUiLocale()
  const columns = useMemo(() => {
    const helper =
      createDataTableColumnHelper<PlatformUserDetail["organizations"][number]>()
    const format = createFormatter(locale)
    return helper.columns([
      helper.accessor("name", {
        header: t("platformName"),
        meta: { label: t("platformName") },
      }),
      helper.accessor("slug", {
        header: t("platformSlug"),
        cell: ({ getValue }) => <bdi>{getValue()}</bdi>,
        meta: { label: t("platformSlug") },
      }),
      helper.accessor("status", {
        header: t("platformStatus"),
        cell: ({ getValue }) =>
          getValue() === "ACTIVE"
            ? t("platformActive")
            : t("platformSuspended"),
        meta: { label: t("platformStatus") },
      }),
      helper.accessor("role", {
        header: t("platformUserRole"),
        cell: ({ getValue }) => <bdi>{getValue()}</bdi>,
        meta: { label: t("platformUserRole") },
      }),
      helper.accessor("joinedAt", {
        header: t("platformJoinedAt"),
        cell: ({ getValue }) =>
          format.dateTime(new Date(getValue()), "UTC", { dateStyle: "medium" }),
        meta: { label: t("platformJoinedAt") },
      }),
    ])
  }, [locale, t])
  return (
    <DataTable
      paginationLabel={t("platformUserOrganizations")}
      columns={columns}
      data={data}
      getRowId={(row) => row.organizationId}
      showSearch={false}
      enableRowSelection={false}
    />
  )
}
