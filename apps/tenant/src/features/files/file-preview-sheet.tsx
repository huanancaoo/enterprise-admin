import {
  FilePreviewSheet as SharedFilePreviewSheet,
  type FilePreviewSheetProps,
} from "@workspace/admin/files"
import {
  FileDownloadButton,
  ProtectedFilePreview,
  type FileContentTarget,
} from "./file-content"

export function FilePreviewSheet(
  props: FilePreviewSheetProps<FileContentTarget>
) {
  return (
    <SharedFilePreviewSheet
      {...props}
      DownloadButton={FileDownloadButton}
      Preview={ProtectedFilePreview}
    />
  )
}
