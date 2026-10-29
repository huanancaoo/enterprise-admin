import {
  FileEntryActions as SharedFileEntryActions,
  type FileEntryActionProps,
} from "@tenaro/ui/files"
import { useFilePathActions } from "./path-context"
import { useFileUploadActions } from "./upload-context"

export function FileEntryActions(props: FileEntryActionProps) {
  const paths = useFilePathActions()
  const uploads = useFileUploadActions()
  return <SharedFileEntryActions {...props} paths={paths} uploads={uploads} />
}
