import { describe, expect, it } from "vitest"
import type { FileResponse, FolderResponse } from "@workspace/contracts/files"
import {
  canPerformFileAction,
  canShowFileAction,
} from "../../packages/admin/src/files/file-permissions"

const fields = {
  id: "entry",
  organizationId: "organization",
  parentId: "parent",
  name: "entry",
  path: ["entry"],
  revision: 1,
  state: "active" as const,
  operationId: null,
  deletedAt: null,
  expiresAt: null,
  createdAt: "2026-10-29T00:00:00.000Z",
  updatedAt: "2026-10-29T00:00:00.000Z",
}
const folder: FolderResponse = { ...fields, kind: "folder" }
const file: FileResponse = {
  ...fields,
  kind: "file",
  currentVersion: {
    id: "version",
    fileId: fields.id,
    bytes: 0,
    contentType: "text/plain",
    sha256: "0".repeat(64),
    previewKind: "text",
    isCurrent: true,
    createdAt: fields.createdAt,
    retiredAt: null,
    expiresAt: null,
  },
}
const permissions = {
  canReadFiles: true,
  canReadFolders: true,
  canUpload: true,
  canCreateFolder: true,
  canUpdateFiles: true,
  canUpdateFolders: true,
  canDeleteFiles: true,
  canDeleteFolders: true,
  canRestore: true,
  canPurge: true,
}
const actions = ["rename", "move", "trash", "restore", "purge"] as const

describe.each([file, folder])("$kind 的路径操作权限", (entry) => {
  it.each([
    ["active", [true, true, true, false, false]],
    ["trashed", [false, false, false, true, true]],
  ] as const)("%s 状态只允许对应的操作", (state, expected) => {
    actions.forEach((action, index) => {
      const current = { ...entry, state }
      expect(canShowFileAction(current, action, permissions)).toBe(
        expected[index]
      )
      expect(canPerformFileAction(current, action, permissions)).toBe(
        expected[index]
      )
    })
  })

  it.each(actions)("根目录和缺少读取权限时禁止 %s", (action) => {
    const current = {
      ...entry,
      state: action === "restore" || action === "purge" ? "trashed" : "active",
    } as const
    for (const access of [
      undefined,
      { ...permissions, canReadFiles: false },
      { ...permissions, canReadFolders: false },
    ]) {
      expect(canShowFileAction(current, action, access)).toBe(false)
      expect(canPerformFileAction(current, action, access)).toBe(false)
    }
    const root = { ...current, parentId: null }
    expect(canShowFileAction(root, action, permissions)).toBe(false)
    expect(canPerformFileAction(root, action, permissions)).toBe(false)
  })

  it.each(actions)("进行中的条目可显示 %s，但不能重复执行", (action) => {
    const current = {
      ...entry,
      state: action === "restore" || action === "purge" ? "trashed" : "active",
      operationId: "operation",
    } as const
    expect(canShowFileAction(current, action, permissions)).toBe(true)
    expect(canPerformFileAction(current, action, permissions)).toBe(false)
  })
})

it.each([
  [file, "rename", "canUpdateFiles"],
  [file, "move", "canUpdateFiles"],
  [file, "trash", "canDeleteFiles"],
  [folder, "rename", "canUpdateFolders"],
  [folder, "move", "canUpdateFolders"],
  [folder, "trash", "canDeleteFolders"],
  [file, "restore", "canRestore"],
  [file, "purge", "canPurge"],
  [folder, "restore", "canRestore"],
  [folder, "purge", "canPurge"],
] as const)("$0.kind 的 %s 依赖对应写权限", (entry, action, permission) => {
  const current = {
    ...entry,
    state: action === "restore" || action === "purge" ? "trashed" : "active",
  } as const
  const access = { ...permissions, [permission]: false }
  expect(canShowFileAction(current, action, access)).toBe(false)
  expect(canPerformFileAction(current, action, access)).toBe(false)
})
