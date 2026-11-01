import {
  getFileEntry,
  getFileVersionContent,
  getFileOperation,
  getProjectContent,
  listFileVersions,
  requestLanguageHeader,
  saveProjectContent,
  uploadOrganizationFile,
} from "@tenaro/api-client"
import { SaveProjectContentSchema } from "@tenaro/contracts/project-files"
import { downloadProtectedFile } from "../../files/protected-file-download"
import type {
  FileEntryResponse,
  FileOperationResponse,
  FileVersionReference,
  FileVersions,
  ProjectContentResponse,
  SaveProjectContent,
  SupportedLocale,
  UploadFileFields,
} from "@tenaro/contracts"

export type ProjectContentPorts = {
  read: (
    locale: SupportedLocale,
    signal: AbortSignal
  ) => Promise<ProjectContentResponse>
  save: (
    locale: SupportedLocale,
    input: SaveProjectContent,
    signal: AbortSignal
  ) => Promise<ProjectContentResponse>
}
export type ProjectFilePorts = {
  file: (fileId: string, signal: AbortSignal) => Promise<FileEntryResponse>
  versions: (fileId: string, signal: AbortSignal) => Promise<FileVersions>
  image: (reference: FileVersionReference, signal: AbortSignal) => Promise<Blob>
  download: (
    reference: FileVersionReference,
    signal: AbortSignal
  ) => Promise<void>
  upload: (
    fields: UploadFileFields,
    file: File,
    signal: AbortSignal
  ) => Promise<FileOperationResponse>
  operation: (id: string, signal: AbortSignal) => Promise<FileOperationResponse>
}

export function createProjectContentPorts(
  organizationId: string,
  projectId: string,
  requestLanguage: SupportedLocale
): ProjectContentPorts {
  const options = (signal: AbortSignal) => ({
    signal,
    headers: { [requestLanguageHeader]: requestLanguage },
  })
  return {
    read: async (locale, signal) =>
      (
        await getProjectContent(
          organizationId,
          projectId,
          locale,
          options(signal)
        )
      ).data,
    save: async (locale, input, signal) =>
      (
        await saveProjectContent(
          organizationId,
          projectId,
          locale,
          SaveProjectContentSchema.parse(input),
          options(signal)
        )
      ).data,
  }
}

export function createProjectFilePorts(
  organizationId: string,
  requestLanguage: SupportedLocale
): ProjectFilePorts {
  const options = (signal: AbortSignal) => ({
    signal,
    headers: { [requestLanguageHeader]: requestLanguage },
  })
  return {
    file: async (id, signal) =>
      (await getFileEntry(organizationId, id, options(signal))).data,
    versions: async (id, signal) =>
      (await listFileVersions(organizationId, id, options(signal))).data,
    image: async (reference, signal) =>
      (
        await getFileVersionContent(
          organizationId,
          reference.fileId,
          reference.versionId,
          { disposition: "inline" },
          undefined,
          options(signal)
        )
      ).data,
    download: (reference, signal) =>
      downloadProtectedFile(organizationId, reference, signal, requestLanguage),
    upload: async (fields, file, signal) =>
      (
        await uploadOrganizationFile(
          organizationId,
          { ...fields, file },
          options(signal)
        )
      ).data,
    operation: async (id, signal) =>
      (await getFileOperation(organizationId, id, options(signal))).data,
  }
}
