import { queryOptions } from "@tanstack/react-query"
import { organizationKeys } from "@tenaro/api-client"
import {
  canShowFileAction as canShowSharedFileAction,
  canPerformFileAction as canPerformSharedFileAction,
} from "@tenaro/ui/files"
import type { FileEntryResponse } from "@tenaro/contracts"
import { authClient } from "@/lib/auth-client"
import type { FilePathAction } from "@tenaro/ui/files/use-file-path-operations"

export type FilePermissions = {
  canReadFiles: boolean
  canUpload: boolean
  canUpdateFiles: boolean
  canDeleteFiles: boolean
  canRestore: boolean
  canPurge: boolean
  canReadFolders: boolean
  canCreateFolder: boolean
  canUpdateFolders: boolean
  canDeleteFolders: boolean
}

export function canShowFileAction(
  entry: FileEntryResponse,
  action: FilePathAction,
  organizationId: string,
  permissions?: FilePermissions
) {
  // 公共规则不持有组织身份；租户入口必须额外确认条目归属。
  return (
    entry.organizationId === organizationId &&
    canShowSharedFileAction(entry, action, permissions)
  )
}

export function canPerformFileAction(
  entry: FileEntryResponse,
  action: FilePathAction,
  organizationId: string,
  permissions?: FilePermissions
) {
  return (
    entry.organizationId === organizationId &&
    canPerformSharedFileAction(entry, action, permissions)
  )
}

export function getFilePermissionsOptions(
  organizationId: string,
  authorizationVersion: number
) {
  return queryOptions({
    queryKey: [
      ...organizationKeys.scope(organizationId),
      "file-permissions",
      authorizationVersion,
    ],
    // 授权版本变化会创建新查询；同一版本的成功权限投影无需因选择器重挂载而重复请求。
    staleTime: Infinity,
    retry: false,
    queryFn: async ({ signal }): Promise<FilePermissions> => {
      const check = async (
        permissions: Parameters<
          typeof authClient.organization.hasPermission
        >[0]["permissions"]
      ) => {
        const result = await authClient.organization.hasPermission({
          organizationId,
          permissions,
          fetchOptions: { signal },
        })
        if (result.error) throw new Error(result.error.message)
        return result.data.success
      }
      const [
        canReadFiles,
        canUpload,
        canUpdateFiles,
        canDeleteFiles,
        canRestore,
        canPurge,
        canReadFolders,
        canCreateFolder,
        canUpdateFolders,
        canDeleteFolders,
      ] = await Promise.all([
        check({ file: ["read"] }),
        check({ file: ["upload"] }),
        check({ file: ["update"] }),
        check({ file: ["delete"] }),
        check({ file: ["restore"] }),
        check({ file: ["purge"] }),
        check({ folder: ["read"] }),
        check({ folder: ["create"] }),
        check({ folder: ["update"] }),
        check({ folder: ["delete"] }),
      ])
      return {
        canReadFiles,
        canUpload,
        canUpdateFiles,
        canDeleteFiles,
        canRestore,
        canPurge,
        canReadFolders,
        canCreateFolder,
        canUpdateFolders,
        canDeleteFolders,
      }
    },
  })
}
