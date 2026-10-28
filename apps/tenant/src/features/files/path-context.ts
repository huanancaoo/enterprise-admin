import { createContext, useContext } from "react"
import type { FileEntryResponse } from "@workspace/contracts"
import type { FilePathActions } from "@workspace/admin/files"

export const PathActionsContext =
  createContext<FilePathActions<FileEntryResponse> | null>(null)

export function useFilePathActions() {
  const actions = useContext(PathActionsContext)
  if (!actions) throw new Error("File path actions require FilePathOperations")
  return actions
}
