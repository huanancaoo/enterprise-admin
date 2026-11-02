import { describe, expect, it } from "vitest"
import { CreateAnnouncementSchema } from "../../packages/contracts/src/platform-announcements.js"
import { SaveProjectContentSchema } from "../../packages/contracts/src/project-files.js"
import {
  AnnouncementRichTextDocumentSchema,
  ProjectRichTextDocumentSchema,
} from "../../packages/rich-text/src/index.js"

const fileId = "8a5a8b2b-0668-4f2a-baa3-e6f793de4f32"
const versionId = "c531e8a7-335a-470a-8845-e3a5b335939f"
const paragraph = {
  type: "paragraph",
  content: [{ type: "text", text: "正文" }],
}
const link = (href: string) => ({
  type: "paragraph",
  content: [
    { type: "text", text: "链接", marks: [{ type: "link", attrs: { href } }] },
  ],
})
const document = (content: unknown[]) => ({ type: "doc", content })
const tableDocument = (type: string, attrs?: Record<string, unknown>) =>
  document([
    {
      type: "table",
      content: [
        {
          type: "tableRow",
          content: [{ type, attrs, content: [paragraph] }],
        },
      ],
    },
  ])
const schemas = [
  {
    name: "project",
    contract: SaveProjectContentSchema.shape.document,
    shared: ProjectRichTextDocumentSchema,
  },
  {
    name: "announcement",
    contract: CreateAnnouncementSchema.shape.content,
    shared: AnnouncementRichTextDocumentSchema,
  },
]

describe.each(schemas)("$name rich text", ({ contract, shared }) => {
  it("normalizes unknown properties and native defaults without changing the caller's value", () => {
    const input = {
      type: "doc",
      references: ["untrusted"],
      content: [
        {
          type: "paragraph",
          attrs: { foreign: true },
          content: [
            {
              type: "text",
              text: "正文",
              marks: [{ type: "bold", attrs: { foreign: true } }],
            },
          ],
        },
        {
          type: "orderedList",
          content: [{ type: "listItem", content: [paragraph] }],
        },
        { type: "codeBlock" },
        {
          type: "fileImage",
          attrs: { fileId, versionId, src: "blob:temporary" },
        },
        {
          type: "fileAttachment",
          attrs: { fileId, versionId, url: "https://temporary.test" },
        },
      ],
    }
    const expected = document([
      {
        type: "paragraph",
        content: [{ type: "text", text: "正文", marks: [{ type: "bold" }] }],
      },
      {
        type: "orderedList",
        attrs: { start: 1, type: null },
        content: [{ type: "listItem", content: [paragraph] }],
      },
      { type: "codeBlock", attrs: { language: null } },
      { type: "fileImage", attrs: { fileId, versionId, alt: "" } },
      { type: "fileAttachment", attrs: { fileId, versionId, label: "" } },
    ])
    for (const schema of [contract, shared]) {
      const parsed = schema.parse(input)
      expect(parsed).toEqual(expected)
      expect(schema.parse(parsed)).toEqual(expected)
    }
    expect(input.references).toEqual(["untrusted"])
    expect(input.content[0]).toHaveProperty("attrs.foreign", true)
  })

  it("uses native standard-node attributes instead of the former handwritten restrictions", () => {
    const input = document([
      { type: "heading", attrs: { level: 4 }, content: paragraph.content },
      {
        type: "orderedList",
        attrs: { start: 0 },
        content: [{ type: "listItem", content: [paragraph] }],
      },
      {
        type: "table",
        content: [
          {
            type: "tableRow",
            content: [
              {
                type: "tableCell",
                attrs: { colspan: 1, rowspan: 1, colwidth: [0] },
                content: [paragraph],
              },
            ],
          },
        ],
      },
    ])
    for (const schema of [contract, shared])
      expect(schema.parse(input)).toMatchObject(input)
  })

  it.each(["tableCell", "tableHeader"])(
    "rejects JSON column widths that would crash rendering in %s",
    (type) => {
      const input = tableDocument(type, {
        colspan: 1,
        rowspan: 1,
        colwidth: [{ toString: null, valueOf: null }],
      })
      for (const schema of [contract, shared])
        expect(schema.safeParse(input).success).toBe(false)
    }
  )

  it.each(["tableCell", "tableHeader"])(
    "rejects malformed spans, column widths and alignment in %s",
    (type) => {
      const invalidAttributes = [
        ...["colspan", "rowspan"].flatMap((name) =>
          [0, -1, 1.5, "2", null, true, {}].map((value) => ({ [name]: value }))
        ),
        ...[0, "100", {}, ["100"], [null], [-1], [1.5]].map((colwidth) => ({
          colwidth,
        })),
        ...["justify", 0, {}].map((align) => ({ align })),
      ]
      for (const attrs of invalidAttributes) {
        const input = tableDocument(type, attrs)
        for (const schema of [contract, shared])
          expect(schema.safeParse(input).success, JSON.stringify(attrs)).toBe(
            false
          )
      }
    }
  )

  it("accepts the enabled blocks and marks and rejects disabled or unknown types", () => {
    const input = document([
      { type: "blockquote", content: [paragraph] },
      {
        type: "bulletList",
        content: [{ type: "listItem", content: [paragraph] }],
      },
      {
        type: "paragraph",
        content: [
          ...["bold", "italic", "strike", "code"].map((type) => ({
            type: "text",
            text: type,
            marks: [{ type }],
          })),
          { type: "hardBreak", marks: [{ type: "bold" }] },
        ],
      },
    ])
    for (const schema of [contract, shared]) {
      expect(schema.parse(input)).toEqual(input)
      for (const content of [
        [{ type: "horizontalRule" }],
        [{ type: "image", attrs: { src: "https://public.test/image.png" } }],
        [{ type: "unknown" }],
        [{ type: "paragraph", content: [{ type: "text", text: "" }] }],
        [
          {
            type: "paragraph",
            content: [
              { type: "text", text: "下划线", marks: [{ type: "underline" }] },
            ],
          },
        ],
      ])
        expect(schema.safeParse(document(content)).success).toBe(false)
    }
  })

  it("rejects malformed file identities and unsafe links after structural parsing", () => {
    for (const schema of [contract, shared]) {
      for (const type of ["fileImage", "fileAttachment"])
        for (const attrs of [
          { fileId, versionId: "invalid" },
          { fileId: null, versionId },
          { versionId },
        ])
          expect(schema.safeParse(document([{ type, attrs }])).success).toBe(
            false
          )
      for (const href of [
        "javascript:alert(1)",
        "data:text/html,unsafe",
        "/api/v1/organizations/org/files/entries/id",
      ]) {
        expect(schema.safeParse(document([link(href)])).success).toBe(false)
        expect(
          schema.safeParse({
            ...document([paragraph]),
            marks: [{ type: "link", attrs: { href } }],
          }).success
        ).toBe(false)
      }
      expect(
        schema.parse(document([link("https://example.test")]))
      ).toMatchObject(document([link("https://example.test")]))
    }
  })
})

describe("rich text business boundaries", () => {
  it("keeps independent immutable file and version identities", () => {
    for (const type of ["fileImage", "fileAttachment"]) {
      const label = type === "fileImage" ? { alt: "图片" } : { label: "附件" }
      const input = document([{ type, attrs: { fileId, versionId, ...label } }])
      expect(ProjectRichTextDocumentSchema.parse(input)).toEqual(input)
      expect(AnnouncementRichTextDocumentSchema.parse(input)).toEqual(input)
    }
  })

  it("keeps the announcement private-link restriction stricter than the project restriction", () => {
    for (const href of [
      "/api/v1/platform/settings",
      "/api/v1/organizations/org/projects/id",
    ]) {
      const input = document([link(href)])
      expect(ProjectRichTextDocumentSchema.parse(input)).toMatchObject(input)
      expect(AnnouncementRichTextDocumentSchema.safeParse(input).success).toBe(
        false
      )
    }
  })
})
