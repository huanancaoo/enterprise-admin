import type { FileUploadActions } from "@tenaro/ui/files"
import type { FolderView as FolderResponse } from "@tenaro/ui/files"
import { createContext, useContext } from "react"
import type { FileView as FileResponse } from "@tenaro/ui/files"

export type UploadActions = FileUploadActions<FolderResponse, FileResponse>
export const UploadActionsContext = createContext<UploadActions | null>(null)
export function useFileUploadActions() {
  const actions = useContext(UploadActionsContext)
  if (!actions)
    throw new Error("File upload actions require the scoped upload provider")
  return actions
}
