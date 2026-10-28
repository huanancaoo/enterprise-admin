import {
  FileEntryActions as SharedFileEntryActions,
  type FileEntryActionProps,
} from "@workspace/admin/files"
import type { FileResponse, FolderResponse } from "@workspace/contracts"
import { useFilePathActions } from "./path-context"
import { useFileUploadActions } from "./upload-context"

export function FileEntryActions(
  props: FileEntryActionProps<FileResponse, FolderResponse>
) {
  const paths = useFilePathActions()
  const uploads = useFileUploadActions()
  return (
    <SharedFileEntryActions<FileResponse, FolderResponse>
      {...props}
      paths={paths}
      uploads={uploads}
    />
  )
}
