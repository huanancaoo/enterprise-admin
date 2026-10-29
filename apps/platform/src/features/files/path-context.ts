import { createContext, useContext } from "react"
import type { FileEntryView as FileEntryResponse } from "@tenaro/ui/files"
import type { FilePathActions } from "@tenaro/ui/files"

export const PathActionsContext =
  createContext<FilePathActions<FileEntryResponse> | null>(null)

export function useFilePathActions() {
  const actions = useContext(PathActionsContext)
  if (!actions) throw new Error("File path actions require FilePathOperations")
  return actions
}
