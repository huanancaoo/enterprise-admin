import { z } from "zod"
import { ProjectRichTextDocumentSchema } from "@tenaro/rich-text"
import {
  FileVersionReferenceSchema,
  FileVersionResponseSchema,
} from "./files.js"

export const ProjectAttachmentsSchema = z.array(FileVersionReferenceSchema)
export const UpdateProjectAttachmentsSchema = z
  .strictObject({
    expectedRevision: z.number().int().min(1),
    items: ProjectAttachmentsSchema,
  })
  .meta({ id: "UpdateProjectAttachments" })
// 项目读者可以了解绑定；内容读取仍由 Files API 的独立授权决定。
export const ProjectAttachmentSchema = FileVersionReferenceSchema.extend({
  name: z.string(),
  bytes: FileVersionResponseSchema.shape.bytes,
  contentType: FileVersionResponseSchema.shape.contentType,
  versionCreatedAt: z.iso.datetime(),
}).meta({ id: "ProjectAttachment" })
export type ProjectAttachment = z.infer<typeof ProjectAttachmentSchema>
export const ProjectAttachmentsResponseSchema = z
  .strictObject({
    revision: z.number().int().min(1),
    items: z.array(ProjectAttachmentSchema),
  })
  .meta({ id: "ProjectAttachmentsResponse" })
export type ProjectAttachmentsResponse = z.infer<
  typeof ProjectAttachmentsResponseSchema
>
export const SaveProjectContentSchema = z
  .strictObject({
    expectedRevision: z.number().int().min(1).nullable(),
    document: ProjectRichTextDocumentSchema,
  })
  .meta({ id: "SaveProjectContent" })
export type SaveProjectContent = z.infer<typeof SaveProjectContentSchema>
