import { useTranslation } from "react-i18next"
import {
  FilePickerDialog,
  FolderPickerDialog,
  type FilePickerProps,
  type FolderPickerProps,
  fileRequestErrorMessage,
} from "@workspace/admin/files"
import type { FileResponse, FolderResponse } from "@workspace/contracts"
import { useUiLocale } from "@workspace/i18n/react"
import { getFilePickerAdapter } from "./file-queries"

type Owner = { organizationId: string; authorizationVersion: number }
type FileProps = Owner &
  Omit<
    FilePickerProps<FileResponse, FolderResponse>,
    "adapter" | "getErrorMessage"
  >
type FolderProps = Owner &
  Omit<
    FolderPickerProps<FileResponse, FolderResponse>,
    "adapter" | "getErrorMessage"
  >

export function ConnectedFilePickerDialog(props: FileProps) {
  const { t } = useTranslation("common")
  const locale = useUiLocale()
  return (
    <FilePickerDialog<FileResponse, FolderResponse>
      {...props}
      adapter={getFilePickerAdapter(
        props.organizationId,
        props.authorizationVersion,
        locale
      )}
      getErrorMessage={(error) =>
        fileRequestErrorMessage(error, t("operationFailed"))
      }
    />
  )
}

export function ConnectedFolderPickerDialog(props: FolderProps) {
  const { t } = useTranslation("common")
  const locale = useUiLocale()
  return (
    <FolderPickerDialog<FileResponse, FolderResponse>
      {...props}
      adapter={getFilePickerAdapter(
        props.organizationId,
        props.authorizationVersion,
        locale
      )}
      getErrorMessage={(error) =>
        fileRequestErrorMessage(error, t("operationFailed"))
      }
    />
  )
}
