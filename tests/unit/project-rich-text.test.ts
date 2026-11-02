import { describe, expect, it } from "vitest"
import { createRequire } from "node:module"
import { createRichTextExtensions as createEditorExtensions } from "../../packages/ui/src/rich-text-editor/extensions"
import { createRichTextExtensions } from "../../packages/rich-text/src/extensions.js"
import {
  ProjectRichTextDocumentSchema,
  type JSONContent,
} from "../../packages/rich-text/src/index.js"
import { SaveProjectContentSchema } from "../../packages/contracts/src/project-files.js"

const requireRichText = createRequire(
  new URL("../../packages/rich-text/package.json", import.meta.url)
)
const { getSchema } = requireRichText("@tiptap/core")
const fileId = "8a5a8b2b-0668-4f2a-baa3-e6f793de4f32"
const versionId = "c531e8a7-335a-470a-8845-e3a5b335939f"
const paragraph = {
  type: "paragraph",
  content: [{ type: "text", text: "摘要保持纯文本" }],
}
const image = { type: "fileImage", attrs: { fileId, versionId, alt: "图片" } }

describe("Shared official rich text schema", () => {
  it("keeps the save contract exportable as OpenAPI after runtime normalization", () => {
    const json = SaveProjectContentSchema["~standard"].jsonSchema.input({
      target: "openapi-3.0",
    })
    expect(json).toHaveProperty("$ref", "#/definitions/SaveProjectContent")
    expect(json).toHaveProperty("definitions.SaveProjectContent", {
      type: "object",
      required: expect.arrayContaining(["expectedRevision", "document"]),
      properties: {
        expectedRevision: expect.any(Object),
        document: expect.any(Object),
      },
      additionalProperties: false,
    })
  })

  it("keeps React NodeViews on the shared schema and accepts their native serialization", () => {
    const shared = getSchema(createRichTextExtensions())
    const editor = getSchema(createEditorExtensions({}))
    const input: JSONContent = {
      type: "doc",
      content: [
        {
          type: "orderedList",
          content: [{ type: "listItem", content: [paragraph] }],
        },
        {
          type: "table",
          content: [
            {
              type: "tableRow",
              content: [
                {
                  type: "tableHeader",
                  attrs: {
                    colspan: 2,
                    rowspan: 2,
                    colwidth: [0, 120],
                    align: "right",
                  },
                  content: [paragraph],
                },
                { type: "tableCell", content: [paragraph] },
              ],
            },
            {
              type: "tableRow",
              content: [
                {
                  type: "tableCell",
                  attrs: { colwidth: [80], align: "center" },
                  content: [paragraph],
                },
              ],
            },
          ],
        },
        {
          type: "paragraph",
          content: [
            { type: "text", text: "第一行", marks: [{ type: "bold" }] },
            { type: "hardBreak", marks: [{ type: "bold" }] },
            { type: "text", text: "第二行", marks: [{ type: "bold" }] },
          ],
        },
        { type: "codeBlock" },
        image,
        { type: "fileAttachment", attrs: { fileId, versionId } },
      ],
    }
    const editorDocument = editor.nodeFromJSON(input)
    const sharedDocument = shared.nodeFromJSON(input)
    editorDocument.check()
    sharedDocument.check()
    expect(editorDocument.toJSON()).toEqual(sharedDocument.toJSON())
    expect(
      ProjectRichTextDocumentSchema.parse(editorDocument.toJSON())
    ).toEqual(editorDocument.toJSON())
    const header = editorDocument.child(1).firstChild.firstChild
    expect(header.attrs).toEqual({
      colspan: 2,
      rowspan: 2,
      colwidth: [0, 120],
      align: "right",
    })
    expect(editorDocument.child(1).firstChild.lastChild.attrs).toEqual({
      colspan: 1,
      rowspan: 1,
      colwidth: null,
      align: null,
    })
    expect(editor.nodes.tableHeader.spec.toDOM(header)).toContainEqual(
      expect.objectContaining({ style: "text-align: right" })
    )
    expect(() =>
      editor.nodes.table.spec.toDOM(editorDocument.child(1))
    ).not.toThrow()
    expect(() =>
      shared.nodes.table.spec.toDOM(sharedDocument.child(1))
    ).not.toThrow()
  })

  it.each(["tableCell", "tableHeader"])(
    "rejects malformed %s attributes in the shared extensions and React NodeViews",
    (type) => {
      const schemas = [
        getSchema(createRichTextExtensions()),
        getSchema(createEditorExtensions({})),
      ]
      for (const attrs of [
        { colwidth: [{ toString: null, valueOf: null }] },
        { colspan: 0 },
        { rowspan: "2" },
        { align: {} },
      ]) {
        const input = {
          type: "doc",
          content: [
            {
              type: "table",
              content: [
                {
                  type: "tableRow",
                  content: [{ type, attrs, content: [paragraph] }],
                },
              ],
            },
          ],
        }
        for (const schema of schemas)
          expect(() => schema.nodeFromJSON(input).check()).toThrow()
      }
    }
  )

  it("rejects invalid node content and incompatible marks through the shared and HTTP schemas", () => {
    const schema = getSchema(createRichTextExtensions())
    const textWithMarks = (types: string[]) => ({
      type: "paragraph",
      content: [
        {
          type: "text",
          text: "无效样式组合",
          marks: types.map((type) => ({ type })),
        },
      ],
    })
    for (const content of [
      [],
      [textWithMarks(["bold", "code"])],
      [textWithMarks(["bold", "bold"])],
      [{ type: "paragraph", content: [image] }],
      [{ type: "bulletList", content: [paragraph] }],
      [
        {
          type: "bulletList",
          content: [{ type: "listItem", content: [image] }],
        },
      ],
      [{ type: "table", content: [paragraph] }],
      [
        {
          type: "table",
          content: [{ type: "tableRow", content: [paragraph] }],
        },
      ],
      [{ type: "blockquote", content: [] }],
      [
        {
          type: "codeBlock",
          content: [{ type: "text", text: "code", marks: [{ type: "bold" }] }],
        },
      ],
    ]) {
      const input = { type: "doc", content }
      expect(() => schema.nodeFromJSON(input).check()).toThrow()
      expect(ProjectRichTextDocumentSchema.safeParse(input).success).toBe(false)
      expect(
        SaveProjectContentSchema.safeParse({
          expectedRevision: null,
          document: input,
        }).success
      ).toBe(false)
    }
  })

  it("validates immutable file identities in the shared extensions and React NodeViews", () => {
    const schemas = [
      getSchema(createRichTextExtensions()),
      getSchema(createEditorExtensions({})),
    ]
    for (const type of ["fileImage", "fileAttachment"]) {
      for (const attrs of [
        { fileId, versionId: "not-a-uuid" },
        { fileId: "not-a-uuid", versionId },
        { fileId },
      ]) {
        const input = { type: "doc", content: [{ type, attrs }] }
        for (const schema of schemas)
          expect(() => schema.nodeFromJSON(input).check()).toThrow()
        expect(ProjectRichTextDocumentSchema.safeParse(input).success).toBe(
          false
        )
      }
    }
  })
})
