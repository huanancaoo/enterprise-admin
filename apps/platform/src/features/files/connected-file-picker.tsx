import { useTranslation } from "react-i18next"
import {
  FilePickerDialog,
  FolderPickerDialog,
  type FilePickerProps,
  type FolderPickerProps,
} from "@workspace/admin/files"
import {
  type FileScope,
  filePickerAdapter,
  fileRequestErrorMessage,
} from "./queries"

type FileProps = { scope: FileScope } & Omit<
  FilePickerProps,
  "adapter" | "getErrorMessage"
>
type FolderProps = { scope: FileScope } & Omit<
  FolderPickerProps,
  "adapter" | "getErrorMessage"
>

export function ConnectedFilePickerDialog(props: FileProps) {
  const { t } = useTranslation("common")
  return (
    <FilePickerDialog
      {...props}
      adapter={filePickerAdapter(props.scope)}
      getErrorMessage={(error) =>
        fileRequestErrorMessage(error, t("operationFailed"))
      }
    />
  )
}

export function ConnectedFolderPickerDialog(props: FolderProps) {
  const { t } = useTranslation("common")
  return (
    <FolderPickerDialog
      {...props}
      adapter={filePickerAdapter(props.scope)}
      getErrorMessage={(error) =>
        fileRequestErrorMessage(error, t("operationFailed"))
      }
    />
  )
}
