import type { FileBatchPermissions } from "./file-batches"
import type { FileEntryView } from "./types"
import type { FilePathAction } from "./use-file-path-operations"

export function canShowFileAction(
  entry: FileEntryView,
  action: FilePathAction,
  permissions?: FileBatchPermissions
) {
  if (
    !permissions?.canReadFiles ||
    !permissions.canReadFolders ||
    entry.parentId === null
  )
    return false
  if (action === "restore" || action === "purge")
    return (
      entry.state === "trashed" &&
      (action === "restore" ? permissions.canRestore : permissions.canPurge)
    )
  if (entry.state !== "active") return false
  return action === "trash"
    ? entry.kind === "folder"
      ? permissions.canDeleteFolders
      : permissions.canDeleteFiles
    : entry.kind === "folder"
      ? permissions.canUpdateFolders
      : permissions.canUpdateFiles
}

export function canPerformFileAction(
  entry: FileEntryView,
  action: FilePathAction,
  permissions?: FileBatchPermissions
) {
  return (
    entry.operationId === null && canShowFileAction(entry, action, permissions)
  )
}
