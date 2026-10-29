import type { FileScope } from "./queries"
export function filePermissions(scope: FileScope) {
  const can = (value: string) =>
    scope.permissions.includes(value as (typeof scope.permissions)[number])
  return {
    canReadFiles: can("platform.file:read"),
    canReadFolders: can("platform.folder:read"),
    canUpload: can("platform.file:create"),
    canUpdateFiles: can("platform.file:update"),
    canDeleteFiles: can("platform.file:delete"),
    canRestore: can("platform.file:restore"),
    canPurge: can("platform.file:purge"),
    canCreateFolder: can("platform.folder:create"),
    canUpdateFolders: can("platform.folder:update"),
    canDeleteFolders: can("platform.folder:delete"),
  }
}
export type FilePermissions = ReturnType<typeof filePermissions>
