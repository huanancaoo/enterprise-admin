import { FileDirectoryTree as Tree } from "@tenaro/admin/files"
import type { FolderResponse } from "@tenaro/contracts"
import { useUiLocale } from "@tenaro/i18n/react"
import { getFileFolderChildrenOptions } from "./file-queries"
type Props = {
  organizationId: string
  authorizationVersion: number
  root: FolderResponse
  currentFolderId?: string
  ancestors: FolderResponse[]
  disabled: boolean
  onOpenFolder: (folder: FolderResponse) => void
}
export function FileDirectoryTree({
  organizationId,
  authorizationVersion,
  ...props
}: Props) {
  const locale = useUiLocale()
  return (
    <Tree
      {...props}
      childrenQuery={(id) =>
        getFileFolderChildrenOptions(
          organizationId,
          authorizationVersion,
          id,
          locale
        )
      }
    />
  )
}
