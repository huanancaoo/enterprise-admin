import { useQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { FilePreviewPanel as SharedFilePreviewPanel } from "@workspace/admin/files"
import { FileDownloadButton, ProtectedFilePreview } from "./file-content"
import { FileEntryActions } from "./file-entry-actions"
import { entryOptions, type FileScope } from "./queries"

export function FilePreviewPanel({
  scope,
  entryId,
  fileName,
  contentScopeKey,
  canOverwrite,
  onClose,
}: {
  scope: FileScope
  entryId: string
  fileName: string
  contentScopeKey: string
  canOverwrite: boolean
  onClose: () => void
}) {
  // 路径与覆盖操作会改变条目，持续消费当前授权范围内的查询失效链。
  const entry = useQuery(entryOptions(scope, entryId))
  return (
    <SharedFilePreviewPanel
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
          to="/platform/files/entries/$entryId"
          params={{ entryId }}
          search={{ versionId }}
          hash={hash}
        />
      )}
    />
  )
}
