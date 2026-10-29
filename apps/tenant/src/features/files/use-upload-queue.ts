import { useUploadQueue as useQueue } from "@tenaro/admin/files/use-upload-queue"
export type {
  FileUploadTarget,
  FileUploadDraft,
} from "@tenaro/admin/files/use-upload-queue"
type Options = Omit<Parameters<typeof useQueue>[0], "ownerKey"> & {
  organizationId: string
}
export function useUploadQueue({ organizationId, ...options }: Options) {
  return useQueue({ ...options, ownerKey: organizationId })
}
