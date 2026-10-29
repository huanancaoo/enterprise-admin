import {
  FilePreviewSheet as SharedFilePreviewSheet,
  type FilePreviewSheetProps,
} from "@workspace/admin/files"
import { FileDownloadButton, ProtectedFilePreview } from "./file-content"

export function FilePreviewSheet(props: FilePreviewSheetProps) {
  return (
    <SharedFilePreviewSheet
      {...props}
      DownloadButton={FileDownloadButton}
      Preview={ProtectedFilePreview}
    />
  )
}
