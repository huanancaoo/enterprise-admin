import type { FileUploadActions } from "@workspace/admin/files"
import { createContext, useContext } from "react"
import type { FileResponse, FolderResponse } from "@workspace/contracts"

export type UploadActions = FileUploadActions<FolderResponse, FileResponse>
export const UploadActionsContext = createContext<UploadActions | null>(null)
export function useFileUploadActions() {
  const actions = useContext(UploadActionsContext)
  if (!actions)
    throw new Error("File upload actions require the scoped upload provider")
  return actions
}
