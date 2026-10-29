import {
  executePlatformFileBatch,
  getPlatformFileBatch,
  requestLanguageHeader,
} from "@tenaro/api-client"
import type { FileBatchPorts } from "@tenaro/admin/files"
import type { SupportedLocale } from "@tenaro/contracts"
export function createFileBatchPorts(locale: SupportedLocale): FileBatchPorts {
  const options = (signal: AbortSignal) => ({
    signal,
    headers: { [requestLanguageHeader]: locale },
  })
  return {
    execute: async (input, signal) =>
      (await executePlatformFileBatch(input, options(signal))).data,
    read: async (id, signal) =>
      (await getPlatformFileBatch(id, options(signal))).data,
  }
}
