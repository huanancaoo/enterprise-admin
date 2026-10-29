import { ReactNodeViewRenderer } from "@tiptap/react"
import {
  FileAttachment as BaseFileAttachment,
  FileImage as BaseFileImage,
} from "@tenaro/rich-text/extensions"
import { FileAttachmentView, FileImageView } from "./file-content"

export const FileImage = BaseFileImage.extend({
  addNodeView() {
    return ReactNodeViewRenderer(FileImageView)
  },
})

export const FileAttachment = BaseFileAttachment.extend({
  addNodeView() {
    return ReactNodeViewRenderer(FileAttachmentView)
  },
})
