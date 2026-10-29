import { useQuery } from "@tanstack/react-query"
import { Link, useNavigate, useParams, useSearch } from "@tanstack/react-router"
import { useTranslation } from "react-i18next"
import {
  ErrorState,
  LoadingState,
  PermissionDeniedState,
} from "@tenaro/ui/feedback"
import { AdminPage } from "@tenaro/ui/layout"
import {
  type FileView,
  FileVersionDetails as VersionDetails,
} from "@tenaro/ui/files"
import { Button } from "@tenaro/ui/components/button"
import { createFormatter } from "@tenaro/i18n"
import {
  useFileScope,
  type FileScope,
  entryOptions,
  workspaceOptions,
  versionsOptions,
  fileRequestIsDenied,
  fileRequestErrorMessage,
} from "./queries"
import { filePermissions } from "./file-permissions"
import { FileUploads } from "./file-uploads"
import { FilePathOperations } from "./file-path-operations"
import { FileEntryActions } from "./file-entry-actions"
import { FileReferenceLocations } from "./file-reference-locations"
import { FileDownloadButton, ProtectedFilePreview } from "./file-content"
import { usePlatformAccessFailure } from "../../lib/use-platform-access-failure"
const detailPath = "/platform/files/entries/$entryId"
export function FileDetailRoute() {
  const scope = useFileScope(),
    { entryId } = useParams({ from: detailPath })
  return (
    <FileDetail
      key={JSON.stringify([scope.contentKey, entryId])}
      scope={scope}
      entryId={entryId}
    />
  )
}
function FileDetail({ scope, entryId }: { scope: FileScope; entryId: string }) {
  const { t } = useTranslation(["files", "common"]),
    navigate = useNavigate({ from: detailPath })
  const entry = useQuery(entryOptions(scope, entryId)),
    workspace = useQuery(workspaceOptions(scope)),
    permissions = filePermissions(scope)
  usePlatformAccessFailure(entry.error ?? workspace.error)
  if (fileRequestIsDenied(entry.error) || fileRequestIsDenied(workspace.error))
    return (
      <AdminPage title={t("files:detail")}>
        <PermissionDeniedState />
      </AdminPage>
    )
  if (entry.isError || workspace.isError)
    return (
      <AdminPage title={t("files:detail")}>
        <ErrorState
          message={fileRequestErrorMessage(
            entry.error ?? workspace.error,
            t("common:operationFailed")
          )}
          onRetry={() =>
            void Promise.all([entry.refetch(), workspace.refetch()])
          }
        />
      </AdminPage>
    )
  if (!entry.data || !workspace.data)
    return (
      <AdminPage title={t("files:detail")}>
        <LoadingState />
      </AdminPage>
    )
  const item = entry.data
  return (
    <FileUploads
      userId={scope.userId}
      scope={scope}
      contentScopeKey={scope.contentKey}
      canUpload={permissions.canUpload}
      canOverwrite={permissions.canUpload && permissions.canUpdateFiles}
      onOpenVersion={(ref) =>
        void navigate({
          params: { entryId: ref.fileId },
          search: { versionId: ref.versionId },
        })
      }
    >
      <FilePathOperations
        userId={scope.userId}
        scope={scope}
        contentScopeKey={scope.contentKey}
        root={workspace.data.root}
        permissions={permissions}
        onCompleted={(op) => {
          if (op.action === "purge" && op.result?.entryId === entryId)
            void navigate({
              to: "/platform/files",
              search: { state: "trashed" },
            })
        }}
      >
        <AdminPage
          title={item.name}
          actions={
            <FileEntryActions
              entry={item}
              canOverwrite={permissions.canUpload && permissions.canUpdateFiles}
            />
          }
          back={
            <Button
              variant="ghost"
              size="sm"
              render={
                <Link
                  to="/platform/files"
                  search={
                    item.state === "trashed"
                      ? { state: "trashed" }
                      : {
                          parentId:
                            item.kind === "folder"
                              ? item.id
                              : (item.parentId ?? undefined),
                        }
                  }
                />
              }
            >
              {t("files:openLocation")}
            </Button>
          }
        >
          <div className="space-y-6">
            <p className="text-sm break-all text-muted-foreground">
              {item.path.join(" / ") || t("files:root")}
            </p>
            {item.state === "trashed" ? (
              <div className="space-y-3">
                <p>{t("files:trashedContentUnavailable")}</p>
                <dl className="grid gap-1">
                  <dt>{t("files:deletedAt")}</dt>
                  <dd>
                    {item.deletedAt
                      ? createFormatter(scope.locale).dateTime(
                          new Date(item.deletedAt),
                          "UTC"
                        )
                      : "—"}
                  </dd>
                  <dt>{t("files:expiresAt")}</dt>
                  <dd>
                    {item.expiresAt
                      ? createFormatter(scope.locale).dateTime(
                          new Date(item.expiresAt),
                          "UTC"
                        )
                      : t("files:noExpiry")}
                  </dd>
                </dl>
              </div>
            ) : (
              <>
                {item.kind === "file" && (
                  <FileVersionDetails file={item} scope={scope} />
                )}
                <div id="file-references">
                  <FileReferenceLocations scope={scope} entryId={item.id} />
                </div>
              </>
            )}
          </div>
        </AdminPage>
      </FilePathOperations>
    </FileUploads>
  )
}
function FileVersionDetails({
  file,
  scope,
}: {
  file: FileView
  scope: FileScope
}) {
  const { versionId } = useSearch({ from: detailPath })
  const navigate = useNavigate({ from: detailPath })
  const versions = useQuery(versionsOptions(scope, file.id))
  return (
    <VersionDetails
      file={file}
      contentScopeKey={scope.contentKey}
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
