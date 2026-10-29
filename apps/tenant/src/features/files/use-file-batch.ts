import {
  executeFileBatch,
  getFileBatch,
  requestLanguageHeader,
} from "@tenaro/api-client"
import type { SupportedLocale } from "@tenaro/contracts/locale"
import type { FileBatchPorts } from "@tenaro/admin/files/use-file-batch"
export * from "@tenaro/admin/files/use-file-batch"
export function createFileBatchPorts(
  organizationId: string,
  locale: SupportedLocale
): FileBatchPorts {
  const options = (signal: AbortSignal) => ({
    signal,
    headers: { [requestLanguageHeader]: locale },
  })
  return {
    execute: async (input, signal) =>
      (await executeFileBatch(organizationId, input, options(signal))).data,
    read: async (batchId, signal) =>
      (await getFileBatch(organizationId, batchId, options(signal))).data,
  }
}
