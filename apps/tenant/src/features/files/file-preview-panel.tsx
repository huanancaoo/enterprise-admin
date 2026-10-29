import { useQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { FilePreviewPanel as SharedFilePreviewPanel } from "@workspace/admin/files"
import type { FileResponse } from "@workspace/contracts"
import { FileDownloadButton, ProtectedFilePreview } from "./file-content"
import { FileEntryActions } from "./file-entry-actions"
import { useUiLocale } from "@workspace/i18n/react"
import { getFileEntryOptions } from "./file-queries"

export function FilePreviewPanel({
  organizationId,
  authorizationVersion,
  entryId,
  fileName,
  contentScopeKey,
  canOverwrite,
  onClose,
}: {
  organizationId: string
  authorizationVersion: number
  entryId: string
  fileName: string
  contentScopeKey: string
  canOverwrite: boolean
  onClose: () => void
}) {
  const locale = useUiLocale()
  // 路径与覆盖操作会改变条目，持续消费当前组织及授权版本的查询失效链。
  const entry = useQuery(
    getFileEntryOptions(organizationId, authorizationVersion, entryId, locale)
  )
  return (
    <SharedFilePreviewPanel<FileResponse>
      entryId={entryId}
      fileName={fileName}
      entry={entry}
      onClose={onClose}
      renderDownload={(file) => (
        <FileDownloadButton
          key={file.currentVersion.id}
          target={{ file, version: file.currentVersion }}
        />
      )}
      renderActions={(file) => (
        <FileEntryActions
          entry={file}
          canOverwrite={canOverwrite}
          presentation="preview"
        />
      )}
      renderPreview={(file) => (
        <ProtectedFilePreview
          target={{ file, version: file.currentVersion }}
          contentScopeKey={contentScopeKey}
        />
      )}
      renderDetailsLink={(versionId, hash) => (
        <Link
          to="/app/files/$organizationId/entries/$entryId"
          params={{ organizationId, entryId }}
          search={{ versionId }}
          hash={hash}
        />
      )}
    />
  )
}
