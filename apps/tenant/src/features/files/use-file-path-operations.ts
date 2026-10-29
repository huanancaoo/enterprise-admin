import { useFilePathOperations as useShared } from "@tenaro/ui/files/use-file-path-operations"
import type { FileEntryResponse } from "@tenaro/contracts/files"
import type { FilePathCommand as SharedCommand } from "@tenaro/ui/files/use-file-path-operations"
export type {
  FilePathAction,
  FilePathBody,
  FilePathJob,
} from "@tenaro/ui/files/use-file-path-operations"
export { filePathRecordKey } from "@tenaro/ui/files/use-file-path-operations"
export type FilePathCommand = SharedCommand<FileEntryResponse>
export function useFilePathOperations({
  organizationId,
  ...options
}: Omit<Parameters<typeof useShared<FileEntryResponse>>[0], "ownerKey"> & {
  organizationId: string
}) {
  return useShared({ ...options, ownerKey: organizationId })
}
