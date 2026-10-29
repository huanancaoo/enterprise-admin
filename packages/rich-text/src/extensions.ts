import { Node, type Extensions } from "@tiptap/core"
import { TableKit } from "@tiptap/extension-table"
import StarterKit from "@tiptap/starter-kit"
import { z } from "zod"

// 编辑器命令依靠声明合并；构建后的子路径入口仍须加载同源扩展的类型声明。
export type {} from "@tiptap/starter-kit"
export type {} from "@tiptap/extension-table"

// 文档只保存不可变版本引用；授权读取产生的临时地址只属于编辑器的 NodeView。
const fileVersionId = z.uuid()

function validateFileVersionId(value: unknown) {
  fileVersionId.parse(value)
}

export const FileImage = Node.create({
  name: "fileImage",
  group: "block",
  atom: true,
  draggable: true,
  addAttributes() {
    return {
      fileId: { default: null, validate: validateFileVersionId },
      versionId: { default: null, validate: validateFileVersionId },
      alt: { default: "", validate: "string" },
    }
  },
  parseHTML() {
    return [{ tag: "figure[data-file-image]" }]
  },
  renderHTML({ HTMLAttributes }) {
    return ["figure", { ...HTMLAttributes, "data-file-image": "" }]
  },
})

export const FileAttachment = Node.create({
  name: "fileAttachment",
  group: "block",
  atom: true,
  draggable: true,
  addAttributes() {
    return {
      fileId: { default: null, validate: validateFileVersionId },
      versionId: { default: null, validate: validateFileVersionId },
      label: { default: "", validate: "string" },
    }
  },
  parseHTML() {
    return [{ tag: "div[data-file-attachment]" }]
  },
  renderHTML({ HTMLAttributes }) {
    return ["div", { ...HTMLAttributes, "data-file-attachment": "" }]
  },
})

// 保存校验与编辑器共用扩展配置，避免 marks 排斥、节点组合等语法各自演进。
export function createRichTextExtensions(): Extensions {
  return [
    StarterKit.configure({
      heading: { levels: [1, 2, 3] },
      underline: false,
      horizontalRule: false,
      trailingNode: false,
      link: { openOnClick: false },
    }),
    FileImage,
    FileAttachment,
    TableKit.configure({ table: { resizable: false } }),
  ]
}
