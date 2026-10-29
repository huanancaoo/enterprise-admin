import {
  FileVersionDetails as VersionDetails,
  fileRequestErrorMessage,
  fileRequestIsDenied,
} from "@tenaro/ui/files"
import type { ReactNode } from "react"
import { Link, useNavigate, useParams, useSearch } from "@tanstack/react-router"
import { useQuery } from "@tanstack/react-query"
import { useTranslation } from "react-i18next"
import {
  ErrorState,
  LoadingState,
  PermissionDeniedState,
} from "@tenaro/ui/feedback"
import { AdminPage } from "@tenaro/ui/layout"
import {
  ApiClientError,
  getOrganizationAccessOptions,
} from "@tenaro/api-client"
import {
  type FileResponse,
  type FolderResponse,
  type FileEntryResponse,
} from "@tenaro/contracts"
import { useAuthenticatedSession } from "@tenaro/ui/auth"
import { FileDownloadButton, ProtectedFilePreview } from "./file-content"
import { createFormatter } from "@tenaro/i18n"
import { useUiLocale } from "@tenaro/i18n/react"
import { Button } from "@tenaro/ui/components/button"
import {
  getFileEntryOptions,
  getFileVersionsOptions,
  getFileWorkspaceOptions,
} from "./file-queries"
import { getFilePermissionsOptions } from "./file-permissions"
import { FileUploads } from "./file-uploads"
import { FilePathOperations } from "./file-path-operations"
import { FileEntryActions } from "./file-entry-actions"
import { FileReferenceLocations } from "./file-reference-locations"

const detailPath = "/app/files/$organizationId/entries/$entryId"

export function FileDetailRoute() {
  const { organizationId, entryId } = useParams({ from: detailPath })
  const { t } = useTranslation(["common", "files"])
  const access = useQuery(getOrganizationAccessOptions(organizationId))
  if (fileRequestIsDenied(access.error))
    return (
      <AdminPage title={t("files:detail")}>
        <PermissionDeniedState />
      </AdminPage>
    )
  if (access.isError)
    return (
      <AdminPage title={t("files:detail")}>
        <ErrorState
          message={fileRequestErrorMessage(access.error, t("operationFailed"))}
          onRetry={() => void access.refetch()}
        />
      </AdminPage>
    )
  if (!access.data)
    return (
      <AdminPage title={t("files:detail")}>
        <LoadingState />
      </AdminPage>
    )
  return (
    <AuthorizedFileDetail
      key={JSON.stringify([
        organizationId,
        entryId,
        access.data.data.authorizationVersion,
      ])}
      organizationId={organizationId}
      entryId={entryId}
      authorizationVersion={access.data.data.authorizationVersion}
    />
  )
}

function AuthorizedFileDetail({
  organizationId,
  entryId,
  authorizationVersion,
}: {
  organizationId: string
  entryId: string
  authorizationVersion: number
}) {
  const { t } = useTranslation(["files", "common"])
  const locale = useUiLocale()
  const session = useAuthenticatedSession()!
  const navigate = useNavigate({ from: detailPath })
  const scopeKey = JSON.stringify([
    session.user.id,
    organizationId,
    authorizationVersion,
  ])
  const entry = useQuery(
    getFileEntryOptions(organizationId, authorizationVersion, entryId, locale)
  )
  const permissions = useQuery(
    getFilePermissionsOptions(organizationId, authorizationVersion)
  )
  const workspace = useQuery({
    ...getFileWorkspaceOptions(organizationId, authorizationVersion, locale),
    enabled: Boolean(
      permissions.data?.canReadFiles && permissions.data.canReadFolders
    ),
  })
  if (fileRequestIsDenied(entry.error))
    return (
      <AdminPage title={t("files:detail")}>
        <PermissionDeniedState />
      </AdminPage>
    )
  if (entry.isError)
    return (
      <AdminPage title={t("files:detail")}>
        <ErrorState
          message={fileRequestErrorMessage(
            entry.error,
            t("common:operationFailed")
          )}
          onRetry={() => void entry.refetch()}
        />
      </AdminPage>
    )
  if (!entry.data)
    return (
      <AdminPage title={t("files:detail")}>
        <LoadingState />
      </AdminPage>
    )
  const root = workspace.data?.root
  const managed = root !== undefined && !fileRequestIsDenied(workspace.error)
  const details = (
    <FileDetailContent
      entry={entry.data}
      authorizationVersion={authorizationVersion}
      actions={
        managed ? (
          <FileEntryActions
            entry={entry.data}
            canOverwrite={Boolean(
              permissions.isSuccess &&
              permissions.data.canUpload &&
              permissions.data.canUpdateFiles
            )}
          />
        ) : undefined
      }
    />
  )
  return managed ? (
    <FileUploads
      userId={session.user.id}
      organizationId={organizationId}
      authorizationVersion={authorizationVersion}
      contentScopeKey={scopeKey}
      canUpload={Boolean(permissions.isSuccess && permissions.data.canUpload)}
      canOverwrite={Boolean(
        permissions.isSuccess &&
        permissions.data.canUpload &&
        permissions.data.canUpdateFiles
      )}
      onOpenVersion={(reference) =>
        void navigate({
          params: { organizationId, entryId: reference.fileId },
          search: { versionId: reference.versionId },
        })
      }
    >
      <FilePathOperations
        userId={session.user.id}
        organizationId={organizationId}
        authorizationVersion={authorizationVersion}
        contentScopeKey={scopeKey}
        root={root}
        permissions={permissions.isSuccess ? permissions.data : undefined}
        onCompleted={(operation) => {
          if (
            operation.action === "purge" &&
            operation.result?.entryId === entryId
          )
            void navigate({
              to: "/app/files/$organizationId",
              params: { organizationId },
              search: { state: "trashed" },
            })
        }}
      >
        {details}
      </FilePathOperations>
    </FileUploads>
  ) : (
    details
  )
}

function FileDetailContent({
  entry,
  authorizationVersion,
  actions,
}: {
  entry: FileEntryResponse
  authorizationVersion: number
  actions?: ReactNode
}) {
  return (
    <AdminPage
      title={entry.name}
      actions={actions}
      back={
        <FileDetailLocation
          entry={entry}
          authorizationVersion={authorizationVersion}
        />
      }
    >
      {entry.state === "trashed" ? (
        <FileTrashDetails entry={entry} />
      ) : (
        <>
          {entry.kind === "file" ? (
            <FileVersionDetails
              file={entry}
              authorizationVersion={authorizationVersion}
            />
          ) : (
            <FolderDetails folder={entry} />
          )}
          <div id="file-references">
            <FileReferenceLocations
              organizationId={entry.organizationId}
              entryId={entry.id}
              authorizationVersion={authorizationVersion}
            />
          </div>
        </>
      )}
    </AdminPage>
  )
}

function FileDetailLocation({
  entry,
  authorizationVersion,
}: {
  entry: FileEntryResponse
  authorizationVersion: number
}) {
  const { t } = useTranslation("files")
  const locale = useUiLocale()
  const parent = useQuery({
    ...getFileEntryOptions(
      entry.organizationId,
      authorizationVersion,
      entry.parentId ?? entry.id,
      locale
    ),
    enabled: entry.state === "trashed" && entry.parentId !== null,
  })
  // 独立回收项的原父目录可能仍有效或已清除；只有读回的回收父目录才能作为回收站浏览位置。
  if (
    entry.state === "trashed" &&
    parent.isError &&
    !(parent.error instanceof ApiClientError && parent.error.status === 404)
  )
    return (
      <ErrorState
        message={fileRequestErrorMessage(parent.error, t("openLocation"))}
        onRetry={() => void parent.refetch()}
      />
    )
  return (
    <Button
      variant="ghost"
      size="sm"
      disabled={entry.state === "trashed" && parent.isPending}
      render={
        <Link
          to="/app/files/$organizationId"
          params={{ organizationId: entry.organizationId }}
          search={
            entry.state === "trashed"
              ? {
                  state: "trashed",
                  parentId:
                    parent.data?.state === "trashed"
                      ? parent.data.id
                      : undefined,
                }
              : { parentId: entry.parentId ?? entry.id }
          }
        />
      }
    >
      {t("openLocation")}
    </Button>
  )
}

function FileTrashDetails({ entry }: { entry: FileEntryResponse }) {
  const { t } = useTranslation("files")
  const locale = useUiLocale()
  const format = createFormatter(locale)
  return (
    <div className="space-y-3">
      <p>{t("trashedContentUnavailable")}</p>
      <dl className="grid gap-4 rounded-xl border bg-card p-4 text-sm shadow-sm sm:grid-cols-2 sm:p-5">
        <div>
          <dt>{t("originalLocation")}</dt>
          <dd className="[overflow-wrap:anywhere]">{entry.path.join(" / ")}</dd>
        </div>
        <div>
          <dt>{t("deletedAt")}</dt>
          <dd>
            {entry.deletedAt
              ? format.dateTime(new Date(entry.deletedAt), "UTC")
              : "—"}
          </dd>
        </div>
        <div>
          <dt>{t("expiresAt")}</dt>
          <dd>
            {entry.expiresAt
              ? format.dateTime(new Date(entry.expiresAt), "UTC")
              : t("noExpiry")}
          </dd>
        </div>
      </dl>
    </div>
  )
}

function FolderDetails({ folder }: { folder: FolderResponse }) {
  const { t } = useTranslation("files")
  return (
    <dl className="grid gap-4 rounded-xl border bg-card p-4 text-sm shadow-sm sm:grid-cols-2 sm:p-5">
      <div>
        <dt className="text-muted-foreground">{t("type")}</dt>
        <dd>{t("folder")}</dd>
      </div>
      <div>
        <dt className="text-muted-foreground">{t("location")}</dt>
        <dd className="[overflow-wrap:anywhere]">
          {folder.path.join(" / ") || t("root")}
        </dd>
      </div>
    </dl>
  )
}

function FileVersionDetails({
  file,
  authorizationVersion,
}: {
  file: FileResponse
  authorizationVersion: number
}) {
  const locale = useUiLocale()
  const session = useAuthenticatedSession()!
  const { versionId } = useSearch({ from: detailPath })
  const navigate = useNavigate({ from: detailPath })
  const versions = useQuery(
    getFileVersionsOptions(
      file.organizationId,
      authorizationVersion,
      file.id,
      locale
    )
  )
  return (
    <VersionDetails
      file={file}
      contentScopeKey={JSON.stringify([
        session.user.id,
        file.organizationId,
        authorizationVersion,
      ])}
      versions={versions}
      versionId={versionId}
      onSelectVersion={(selectedId) =>
        void navigate({ search: { versionId: selectedId } })
      }
      DownloadButton={FileDownloadButton}
      Preview={ProtectedFilePreview}
    />
  )
}
