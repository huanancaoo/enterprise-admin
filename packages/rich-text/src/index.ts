import { getSchema, type JSONContent } from "@tiptap/core"
import { isAllowedUri } from "@tiptap/extension-link"
import type { Node } from "@tiptap/pm/model"
import { z } from "zod"
import { createRichTextExtensions } from "./extensions.js"

export type { JSONContent } from "@tiptap/core"

// 公开声明通过本包引用 Tiptap 类型，HTTP 契约无需直接依赖编辑器包。
export interface RichTextContent extends JSONContent {
  content?: RichTextContent[]
}
export interface RichTextNode extends RichTextContent {
  type: string
  content?: RichTextNode[]
}
export interface RichTextDocument extends RichTextNode {
  type: "doc"
  content: RichTextNode[]
}

// HTTP/OpenAPI 只描述 JSONContent 的递归外形；可用节点、属性和嵌套规则由扩展决定。
const JsonNodeSchema: z.ZodType<RichTextNode, RichTextContent> = z
  .lazy(() =>
    z.looseObject({
      type: z.string(),
      attrs: z.record(z.string(), z.unknown()).optional(),
      content: z.array(JsonNodeSchema).optional(),
      text: z.string().optional(),
      marks: z
        .array(
          z.looseObject({
            type: z.string(),
            attrs: z.record(z.string(), z.unknown()).optional(),
          })
        )
        .optional(),
    })
  )
  .meta({ id: "RichTextNode" })

const DocumentJsonSchema: z.ZodType<RichTextDocument, RichTextContent> =
  z.looseObject({
    type: z.literal("doc"),
    content: z.array(JsonNodeSchema),
  })
const editorSchema = getSchema(createRichTextExtensions())

function documentSchema(
  privateResourcePath: RegExp
): z.ZodType<RichTextDocument, RichTextContent> {
  return DocumentJsonSchema.transform((value, ctx) => {
    try {
      const document = editorSchema.nodeFromJSON(value)
      document.check()
      const checkLinks = (node: Node) => {
        for (const mark of node.marks) {
          if (mark.type.name !== "link") continue
          const href: unknown = mark.attrs.href
          if (
            typeof href !== "string" ||
            !isAllowedUri(href, []) ||
            privateResourcePath.test(
              new URL(href, "https://document.invalid").pathname
            )
          ) {
            throw new Error("Private resources must use structured references")
          }
        }
      }
      checkLinks(document)
      document.descendants(checkLinks)
      // 保存、响应与文件引用索引都消费这份结果，不能校验后再持久化未规范化的输入。
      return document.toJSON()
    } catch (error) {
      ctx.issues.push({
        code: "custom",
        message:
          error instanceof Error ? error.message : "Invalid editor document",
        input: value,
      })
      return z.NEVER
    }
  }).pipe(DocumentJsonSchema)
}

export const ProjectRichTextDocumentSchema = documentSchema(
  /^\/api\/v1\/organizations\/[^/]+\/files(?:\/|$)/
).meta({ id: "ProjectRichTextDocument" })

export const AnnouncementRichTextDocumentSchema = documentSchema(
  /^\/api\/v1\/(?:organizations|platform)\//
).meta({ id: "AnnouncementRichTextDocument" })
