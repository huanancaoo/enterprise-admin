import { createContext, useContext, useRef, useState } from "react"
import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn, userEvent, waitFor, within } from "storybook/test"
import { onlineManager } from "@tanstack/react-query"
import { ApiClientError } from "@tenaro/api-client"
import {
  ExecuteFileBatchSchema,
  FileBatchResponseSchema,
  type ExecuteFileBatch,
  type FileBatchResponse,
} from "@tenaro/contracts/file-batches"
import {
  FileResponseSchema,
  FolderResponseSchema,
  type FileEntryResponse,
} from "@tenaro/contracts/files"
import { Button } from "@tenaro/ui/components/button"
import { FileBatchDialog } from "@tenaro/ui/files/file-batch-dialog"
import {
  FileBatches,
  FolderPickerDialog,
  type FileBatchActions,
} from "@tenaro/ui/files"
import { FileBatchResults } from "@tenaro/ui/files/file-batch-results"
import {
  useFileBatch,
  type FileBatchPorts,
} from "@tenaro/ui/files/use-file-batch"
import { fileBatchRecordKey } from "@tenaro/ui/files/file-batch-records"

const id = (value: number) =>
  `d938c694-95d8-45b4-9ab8-${String(value).padStart(12, "0")}`
const date = "2026-10-02T00:00:00.000Z"
const shared = {
  organizationId: id(1),
  revision: 1,
  state: "active",
  operationId: null,
  deletedAt: null,
  expiresAt: null,
  createdAt: date,
  updatedAt: date,
}
const folder = FolderResponseSchema.parse({
  ...shared,
  kind: "folder",
  id: id(2),
  parentId: id(3),
  name: "Manuals",
  path: ["Manuals"],
})
const destination = FolderResponseSchema.parse({
  ...folder,
  id: id(4),
  name: "Archive",
  path: ["Archive"],
})
const child = FileResponseSchema.parse({
  ...shared,
  kind: "file",
  id: id(5),
  parentId: folder.id,
  name: "private-child.txt",
  path: [folder.name, "private-child.txt"],
  currentVersion: {
    id: id(6),
    fileId: id(5),
    bytes: 80,
    contentType: "text/plain",
    sha256: "a".repeat(64),
    previewKind: "text",
    isCurrent: true,
    createdAt: date,
    retiredAt: null,
    expiresAt: null,
  },
})
const solo = FileResponseSchema.parse({
  ...child,
  id: id(7),
  parentId: id(3),
  name: "private-solo.txt",
  path: ["private-solo.txt"],
  currentVersion: { ...child.currentVersion, id: id(8), fileId: id(7) },
})
type Mode =
  | "complete"
  | "partial"
  | "pending"
  | "network"
  | "serverError"
  | "unreadable"
  | "unavailable"
  | "cleaning"
  | "foldersOnly"
  | "blocked"
  | "submitting"
  | "recordsUnreadable"
  | "readRevoked"
  | "readFailure"
  | "postRevoked"
  | "deniedContinuation"
  | "readAccess"
  | "latePost"
  | "lateRead"
  | "readDelayed"
  | "selection"
function result(
  input: ExecuteFileBatch,
  mode: Mode,
  complete = false
): FileBatchResponse {
  const parent = input.items.findIndex((item) => item.entryId === folder.id)
  return FileBatchResponseSchema.parse({
    batchId: input.batchId,
    action: input.action,
    createdAt: date,
    items: input.items.map((item, index) => {
      const rootIndex =
        item.entryId === child.id && parent !== -1 ? parent : index
      const root = input.items[rootIndex]!
      const pending = mode === "pending" && !complete
      const unavailable = mode === "unavailable" && root.entryId === solo.id
      const failed =
        mode === "partial" &&
        root.entryId === solo.id &&
        root.expectedRevision === 1
      const cleaning = mode === "cleaning" && !complete
      const phase = failed ? "failed" : cleaning ? "cleaning" : "completed"
      return {
        index,
        entryId: item.entryId,
        requestedOperationId: item.operationId,
        rootIndex,
        operationId: root.operationId,
        state:
          index !== rootIndex
            ? "covered"
            : pending
              ? "pending"
              : unavailable
                ? "unavailable"
                : phase,
        error: failed
          ? { code: "FILE_NAME_CONFLICT" }
          : unavailable
            ? { code: "FORBIDDEN" }
            : null,
        operation:
          pending || unavailable
            ? null
            : {
                id: root.operationId,
                action: input.action,
                phase,
                committedAt: failed ? null : date,
                completedAt: phase === "completed" ? date : null,
                errorCode: failed ? "FILE_NAME_CONFLICT" : null,
                result: failed
                  ? null
                  : {
                      entryId: root.entryId,
                      revision: 2,
                      affectedEntries: root.entryId === folder.id ? 2 : 1,
                    },
                createdAt: date,
                updatedAt: date,
              },
      }
    }),
  })
}
function Content({
  scope,
  recordScope,
  mode,
  action,
  ports,
  canRead,
  onReadAccessChange,
  onReleaseRead,
  onReleasePost,
  onRefresh,
  onScopeChange,
  onAuthorizationChange,
  onAuthorizedRemount,
  onImpact,
}: {
  scope: string
  recordScope: string
  mode: Mode
  action: "move" | "trash" | "restore" | "purge"
  ports: FileBatchPorts
  canRead: boolean
  onReadAccessChange: () => void
  onReleaseRead: () => void
  onReleasePost: () => void
  onRefresh: () => void
  onScopeChange: () => void
  onAuthorizationChange: () => void
  onAuthorizedRemount: () => void
  onImpact: (id: string) => void
}) {
  const [open, setOpen] = useState(false)
  const [selection] = useState<FileEntryResponse[]>(() =>
    (mode === "foldersOnly" ? [child, folder] : [child, folder, solo]).map(
      (entry) =>
        action === "restore" || action === "purge"
          ? {
              ...entry,
              state: "trashed",
              deletedAt: date,
              expiresAt: "2026-11-01T00:00:00.000Z",
            }
          : entry
    )
  )
  const trigger = useRef<HTMLButtonElement | null>(null)
  const batch = useFileBatch({
    contentScopeKey: scope,
    recordScopeKey: recordScope,
    ports,
    canRead,
  })
  const canAct = (entry: FileEntryResponse) =>
    mode !== "foldersOnly" || entry.kind === "folder"
  // i18next-instrument-ignore
  return (
    <div className="space-y-5 p-6">
      <Button
        ref={trigger}
        disabled={!batch.available}
        onClick={() => setOpen(true)}
      >
        Open batch
      </Button>
      <Button variant="outline" onClick={onRefresh}>
        Remount from safe records
      </Button>
      <Button variant="outline" onClick={onScopeChange}>
        Change identity scope
      </Button>
      <Button variant="outline" onClick={onAuthorizationChange}>
        Change authorization version
      </Button>
      <Button variant="outline" onClick={onAuthorizedRemount}>
        Remount with new authorization
      </Button>
      {["readAccess", "latePost", "deniedContinuation"].includes(mode) && (
        <Button onClick={onReadAccessChange}>Toggle read access</Button>
      )}
      {mode === "latePost" && (
        <Button onClick={onReleasePost}>Release held POST</Button>
      )}
      {["lateRead", "readDelayed", "selection"].includes(mode) && (
        <Button onClick={onReleaseRead}>Release held GET</Button>
      )}
      {mode === "lateRead" && (
        <Button onClick={() => void batch.continueOriginal()}>
          Submit original during held GET
        </Button>
      )}
      {mode === "selection" &&
        batch.records.map((item) => (
          <Button key={item.batchId} onClick={() => batch.selectRecord(item)}>
            Select recorded batch {item.batchId}
          </Button>
        ))}
      <output aria-label="Current batch">{batch.record?.batchId}</output>
      <output aria-label="Safe record">
        {sessionStorage.getItem(fileBatchRecordKey(recordScope))}
      </output>
      {Boolean(batch.recordError) && (
        <p role="alert">Safe records unavailable</p>
      )}
      <FileBatchDialog<FileEntryResponse>
        open={open}
        contentScopeKey={scope}
        action={action}
        entries={selection}
        canAct={canAct}
        selectFolder={async () => destination}
        readImpact={async (entryId) => {
          onImpact(entryId)
          return {
            entryId,
            revision: 1,
            fileCount: entryId === folder.id ? 2 : 1,
            folderCount: entryId === folder.id ? 1 : 0,
            bytes: entryId === folder.id ? 160 : 80,
            referenceCount: mode === "blocked" && entryId === folder.id ? 1 : 0,
          }
        }}
        onSubmit={batch.start}
        onClose={() => setOpen(false)}
        returnFocus={() => trigger.current}
      />
      {/* 夹具不代写失败项重试；重读与重新确认由下方正式 FileBatches 场景验证。 */}
      <FileBatchResults
        batch={batch}
        names={new Map(selection.map((entry) => [entry.id, entry.name]))}
        canContinue
        canRetryFailed={false}
        onRetryFailed={() => undefined}
      />
    </div>
  )
}
function Fixture({
  mode = "complete",
  action = "move",
}: {
  mode?: Mode
  action?: "move" | "trash" | "restore" | "purge"
}) {
  const [scope, setScope] = useState(() => {
    const value = "batch-story:" + crypto.randomUUID()
    if (mode === "recordsUnreadable")
      sessionStorage.setItem(
        fileBatchRecordKey(value),
        "invalid existing record"
      )
    return value
  })
  const [canRead, setCanRead] = useState(true)
  const [epoch, setEpoch] = useState(0)
  const [authorizationVersion, setAuthorizationVersion] = useState(1)
  const [calls, setCalls] = useState<ExecuteFileBatch[]>([])
  const [reads, setReads] = useState<string[]>([])
  const [impacts, setImpacts] = useState<string[]>([])
  const [aborted, setAborted] = useState(false)
  const [abortedReads, setAbortedReads] = useState<string[]>([])
  const [completedReads, setCompletedReads] = useState<string[]>([])
  const readCount = useRef(0)
  const releaseRead = useRef<(() => void) | undefined>(undefined)
  const releasePost = useRef<(() => void) | undefined>(undefined)
  const inputs = useRef(new Map<string, ExecuteFileBatch>())
  const counts = useRef(new Map<string, number>())
  const ports: FileBatchPorts = {
    execute: async (input, signal) => {
      ExecuteFileBatchSchema.parse(input)
      inputs.current.set(input.batchId, input)
      const count = (counts.current.get(input.batchId) ?? 0) + 1
      counts.current.set(input.batchId, count)
      setCalls((previous) => [...previous, input])
      if (mode === "latePost")
        await new Promise<void>((resolve) => {
          releasePost.current = resolve
        })
      if (mode === "submitting")
        await new Promise<void>((resolve) =>
          signal.addEventListener(
            "abort",
            () => {
              setAborted(true)
              resolve()
            },
            { once: true }
          )
        )
      if (mode === "deniedContinuation" && count > 1)
        throw new ApiClientError(403, {
          code: "FORBIDDEN",
          requestId: crypto.randomUUID(),
          locale: "en-US",
          message: "Current authorization was revoked.",
        })
      if (mode === "postRevoked")
        throw new ApiClientError(401, {
          code: "UNAUTHENTICATED",
          requestId: crypto.randomUUID(),
          locale: "en-US",
          message: "Current session was revoked.",
        })
      if (mode === "network" || mode === "unreadable")
        throw new TypeError("Network response unavailable")
      if (mode === "serverError")
        throw new ApiClientError(503, {
          code: "FILE_STORAGE_UNAVAILABLE",
          requestId: crypto.randomUUID(),
          locale: "en-US",
          message: "Status must be checked.",
        })
      return result(
        input,
        mode === "lateRead" || mode === "deniedContinuation" ? "pending" : mode,
        count > 1
      )
    },
    read: async (batchId, signal) => {
      const count = ++readCount.current
      setReads((previous) => [...previous, batchId])
      if (
        ["lateRead", "readDelayed"].includes(mode) ||
        (mode === "selection" && count === 1)
      ) {
        // 故意让端口在取消后仍返回旧事实，验证 Query 的取消边界，而不是靠端口丢弃结果。
        signal.addEventListener(
          "abort",
          () => {
            setAbortedReads((previous) => [...previous, batchId])
          },
          { once: true }
        )
        await new Promise<void>((resolve) => {
          releaseRead.current = resolve
        })
      }
      if (mode === "readFailure" && (count === 1 || count === 3))
        throw new ApiClientError(503, {
          code: "FILE_STORAGE_UNAVAILABLE",
          requestId: crypto.randomUUID(),
          locale: "en-US",
          message: "Status must be checked.",
        })
      if (
        (mode === "unreadable" || mode === "readRevoked") &&
        authorizationVersion === 1
      )
        throw new ApiClientError(403, {
          code: "FORBIDDEN",
          requestId: crypto.randomUUID(),
          locale: "en-US",
          message: "Current authorization was revoked.",
        })
      setCompletedReads((previous) => [...previous, batchId])
      return result(
        inputs.current.get(batchId)!,
        mode === "lateRead" || (mode === "selection" && count === 1)
          ? "pending"
          : mode,
        mode === "network" || mode === "cleaning"
      )
    },
  }
  // i18next-instrument-ignore
  return (
    <>
      <output aria-label="POST requests">{JSON.stringify(calls)}</output>
      <output aria-label="GET requests">{JSON.stringify(reads)}</output>
      <output aria-label="Impact requests">{JSON.stringify(impacts)}</output>
      <output aria-label="Aborted request">{String(aborted)}</output>
      <output aria-label="Aborted GET requests">
        {JSON.stringify(abortedReads)}
      </output>
      <output aria-label="Completed GET requests">
        {JSON.stringify(completedReads)}
      </output>
      <Content
        key={epoch}
        scope={scope + ":v" + authorizationVersion}
        recordScope={scope}
        mode={mode}
        action={action}
        ports={ports}
        canRead={canRead}
        onReadAccessChange={() => setCanRead((value) => !value)}
        onReleaseRead={() => releaseRead.current?.()}
        onReleasePost={() => releasePost.current?.()}
        onRefresh={() => setEpoch((value) => value + 1)}
        onScopeChange={() => setScope("batch-story:" + crypto.randomUUID())}
        onAuthorizationChange={() =>
          setAuthorizationVersion((value) => value + 1)
        }
        onAuthorizedRemount={() => {
          setAuthorizationVersion((value) => value + 1)
          setEpoch((value) => value + 1)
        }}
        onImpact={(value) => setImpacts((previous) => [...previous, value])}
      />
    </>
  )
}
const meta = {
  title: "Tenant/File batches",
  component: Fixture,
  globals: { locale: "en-US" },
} satisfies Meta<typeof Fixture>
export default meta
type Story = StoryObj<typeof meta>
const posted = (canvas: HTMLElement): ExecuteFileBatch[] =>
  JSON.parse(within(canvas).getByLabelText("POST requests").textContent!)
const read = (canvas: HTMLElement): string[] =>
  JSON.parse(within(canvas).getByLabelText("GET requests").textContent!)
async function open(canvas: HTMLElement) {
  await userEvent.click(
    within(canvas).getByRole("button", { name: "Open batch" })
  )
  const dialog = await within(canvas.ownerDocument.body).findByRole("dialog")
  await waitFor(() => expect(dialog).toBeVisible())
  return within(dialog)
}
async function move(canvas: HTMLElement) {
  const popup = await open(canvas)
  await userEvent.click(
    popup.getByRole("button", { name: "Common destination folder" })
  )
  await userEvent.click(
    popup.getByRole("button", { name: "Move selected items" })
  )
  await waitFor(() => expect(posted(canvas)).toHaveLength(1))
}
export const OrderedSelectionAndKeyboard: Story = {
  play: async ({ canvasElement }) => {
    const popup = await open(canvasElement)
    await userEvent.click(
      popup.getByRole("button", { name: "Move selected items" })
    )
    await expect(posted(canvasElement)).toHaveLength(0)
    await expect(
      popup.getByText("Choose a destination folder.", { exact: true })
    ).toBeVisible()
    const destinationButton = popup.getByRole("button", {
      name: "Common destination folder",
    })
    destinationButton.focus()
    await userEvent.keyboard("{Enter}")
    await expect(
      popup.getByRole("button", { name: "Common destination folder" })
    ).toHaveTextContent("Archive")
    await userEvent.click(
      popup.getByRole("button", { name: "Move selected items" })
    )
    await waitFor(() => expect(posted(canvasElement)).toHaveLength(1))
    const [input] = posted(canvasElement)
    await expect(input!.items.map((item) => item.entryId)).toEqual([
      child.id,
      folder.id,
      solo.id,
    ])
    await expect(
      new Set(input!.items.map((item) => item.operationId)).size
    ).toBe(3)
    await expect(input!).toMatchObject({ parentId: destination.id })
    await expect(
      within(canvasElement).getByText(/Handled by item 2/)
    ).toBeVisible()
    await expect(
      within(canvasElement).getByRole("button", { name: "Open batch" })
    ).toHaveFocus()
    const safe = JSON.parse(
      within(canvasElement).getByLabelText("Safe record").textContent!
    )
    await expect(Object.keys(safe[0]).sort()).toEqual([
      "action",
      "batchId",
      "createdAt",
      "itemOperationIds",
      "phase",
      "submitted",
      "updatedAt",
    ])
    await expect(JSON.stringify(safe)).not.toContain(child.name)
    await expect(JSON.stringify(safe)).not.toContain(folder.id)
  },
}
export const ExplicitOriginalContinuation: Story = {
  args: { mode: "pending" },
  play: async ({ canvasElement }) => {
    await move(canvasElement)
    const before = posted(canvasElement)[0]
    await userEvent.click(
      within(canvasElement).getByRole("button", { name: "Check status" })
    )
    await waitFor(() => expect(read(canvasElement)).toHaveLength(1))
    await expect(posted(canvasElement)).toHaveLength(1)
    await userEvent.click(
      within(canvasElement).getByRole("button", {
        name: "Continue original batch",
      })
    )
    await waitFor(() => expect(posted(canvasElement)).toHaveLength(2))
    await expect(posted(canvasElement)[1]).toEqual(before)
  },
}
export const RefreshOnlyQueries: Story = {
  args: { mode: "pending" },
  play: async ({ canvasElement }) => {
    await move(canvasElement)
    const original = posted(canvasElement)[0]!
    await userEvent.click(
      within(canvasElement).getByRole("button", {
        name: "Remount from safe records",
      })
    )
    await waitFor(() => expect(read(canvasElement)).toEqual([original.batchId]))
    await expect(posted(canvasElement)).toHaveLength(1)
    await expect(
      within(canvasElement).queryByRole("button", {
        name: "Continue original batch",
      })
    ).not.toBeInTheDocument()
    await expect(
      within(canvasElement).getByText(/Only batch identities were saved/)
    ).toBeVisible()
  },
}
export const NetworkOnlyQueriesSameBatch: Story = {
  args: { mode: "network" },
  play: async ({ canvasElement }) => {
    await move(canvasElement)
    await waitFor(() =>
      expect(read(canvasElement)).toEqual([posted(canvasElement)[0]!.batchId])
    )
    await expect(posted(canvasElement)).toHaveLength(1)
    await expect(
      within(canvasElement).getAllByText("Completed", { exact: true })
    ).toHaveLength(2)
  },
}
export const ServerFailureDoesNotPostAgain: Story = {
  args: { mode: "serverError" },
  play: async ({ canvasElement }) => {
    await move(canvasElement)
    await waitFor(() => expect(read(canvasElement)).toHaveLength(1))
    await expect(read(canvasElement)[0]).toBe(posted(canvasElement)[0]!.batchId)
    await expect(posted(canvasElement)).toHaveLength(1)
  },
}
export const AuthorizationStopsPolling: Story = {
  args: { mode: "unreadable" },
  play: async ({ canvasElement }) => {
    await move(canvasElement)
    await waitFor(() =>
      expect(
        within(canvasElement).getByText(/Automatic status checks stopped/)
      ).toBeVisible()
    )
    await new Promise((resolve) => setTimeout(resolve, 1700))
    await expect(read(canvasElement)).toHaveLength(1)
    await expect(posted(canvasElement)).toHaveLength(1)
  },
}
export const UnavailableIsNotFailed: Story = {
  args: { mode: "unavailable" },
  play: async ({ canvasElement }) => {
    await move(canvasElement)
    await expect(
      within(canvasElement).getByText("Currently unavailable", { exact: true })
    ).toBeVisible()
    await expect(
      within(canvasElement).queryByText("Failed", { exact: true })
    ).not.toBeInTheDocument()
    await expect(
      within(canvasElement).queryByRole("button", {
        name: "Review failed items in a new batch",
      })
    ).not.toBeInTheDocument()
    await expect(read(canvasElement)).toHaveLength(0)
  },
}
const RetryActions = createContext<FileBatchActions<FileEntryResponse> | null>(
  null
)
const latestSolo = { ...solo, name: "Latest solo.txt", revision: 7 }
function createRetryScenario(unavailable = false) {
  const scope = "batch-retry:" + crypto.randomUUID()
  const requests: ExecuteFileBatch[] = []
  const inputs = new Map<string, ExecuteFileBatch>()
  const readEntry = fn<
    (entryId: string, signal: AbortSignal) => Promise<FileEntryResponse>
  >(async () => {
    if (unavailable)
      throw new ApiClientError(503, {
        code: "FILE_STORAGE_UNAVAILABLE",
        message: "Latest metadata unavailable",
        requestId: id(99),
        locale: "en-US",
      })
    return latestSolo
  })
  const ports: FileBatchPorts = {
    execute: async (input) => {
      requests.push(ExecuteFileBatchSchema.parse(input))
      inputs.set(input.batchId, input)
      return result(input, "partial")
    },
    read: async (batchId) => result(inputs.get(batchId)!, "partial"),
  }
  return {
    scope,
    requests,
    readEntry,
    ports,
    reset() {
      requests.length = 0
      inputs.clear()
      readEntry.mockClear()
      sessionStorage.removeItem(fileBatchRecordKey(scope))
    },
  }
}
function RetryTrigger() {
  const actions = useContext(RetryActions)!
  // i18next-instrument-ignore
  return (
    <Button
      id={actions.triggerId}
      disabled={!actions.available}
      onClick={() => actions.onBatch([child, folder, solo], "move")}
    >
      Open batch
    </Button>
  )
}
function RetryFixture({
  scenario,
}: {
  scenario: ReturnType<typeof createRetryScenario>
}) {
  return (
    <main className="h-svh">
      <FileBatches<FileEntryResponse>
        ActionsContext={RetryActions}
        contentScopeKey={scenario.scope}
        permissions={{
          canReadFiles: true,
          canReadFolders: true,
          canUpdateFiles: true,
          canUpdateFolders: true,
          canDeleteFiles: true,
          canDeleteFolders: true,
          canRestore: true,
          canPurge: true,
        }}
        adapter={{
          recordScopeKey: scenario.scope,
          queryKey: [scenario.scope],
          ports: scenario.ports,
          canAct: () => true,
          readEntry: scenario.readEntry,
          readImpact: async (entryId) => ({
            entryId,
            revision: 1,
            fileCount: entryId === folder.id ? 2 : 1,
            folderCount: entryId === folder.id ? 1 : 0,
            bytes: entryId === folder.id ? 160 : 80,
            referenceCount: 0,
          }),
        }}
        renderFolderPicker={(picker) => (
          <FolderPickerDialog
            {...picker}
            root={destination}
            contentScopeKey={scenario.scope}
            getErrorMessage={String}
            adapter={{
              breadcrumbs: () => ({
                queryKey: [scenario.scope, "breadcrumbs"],
                queryFn: async () => ({ items: [destination] }),
              }),
              entries: (query) => ({
                queryKey: [scenario.scope, "entries", query],
                queryFn: async () => ({
                  items: [],
                  total: 0,
                  page: query.page,
                  pageSize: query.pageSize,
                }),
              }),
            }}
          />
        )}
      >
        <RetryTrigger />
      </FileBatches>
    </main>
  )
}
async function chooseRetryDestination(canvasElement: HTMLElement) {
  const screen = within(canvasElement.ownerDocument.body)
  const popup = within(await screen.findByRole("dialog"))
  await userEvent.click(
    popup.getByRole("button", { name: "Common destination folder" })
  )
  const confirm = await screen.findByRole("button", { name: "Use this folder" })
  await waitFor(() => expect(confirm).toBeEnabled())
  await userEvent.click(confirm)
  await waitFor(() =>
    expect(screen.queryByRole("button", { name: "Use this folder" })).toBeNull()
  )
  return popup
}
async function beginFailedBatch(canvasElement: HTMLElement) {
  await waitFor(() =>
    expect(
      within(canvasElement).getByRole("button", { name: "Open batch" })
    ).toBeEnabled()
  )
  await open(canvasElement)
  const popup = await chooseRetryDestination(canvasElement)
  await userEvent.click(
    popup.getByRole("button", { name: "Move selected items" })
  )
  const retry = await within(canvasElement).findByRole("button", {
    name: "Review failed items in a new batch",
  })
  await waitFor(() => expect(retry).toBeEnabled())
  return retry
}
const retryScenario = createRetryScenario()
export const FailedItemsUseFreshMetadataAndNewBatch: Story = {
  beforeEach: retryScenario.reset,
  render: () => <RetryFixture scenario={retryScenario} />,
  play: async ({ canvasElement }) => {
    const retry = await beginFailedBatch(canvasElement)
    const original = retryScenario.requests[0]!
    await userEvent.click(retry)
    const confirmation = within(
      await within(canvasElement.ownerDocument.body).findByRole("dialog")
    )
    await expect(retryScenario.readEntry).toHaveBeenCalledTimes(1)
    await expect(retryScenario.readEntry).toHaveBeenCalledWith(
      solo.id,
      expect.any(AbortSignal)
    )
    await waitFor(() =>
      expect(confirmation.getByText(latestSolo.name)).toBeVisible()
    )
    await expect(retryScenario.requests).toHaveLength(1)
    const popup = await chooseRetryDestination(canvasElement)
    await userEvent.click(
      popup.getByRole("button", { name: "Move selected items" })
    )
    await waitFor(() => expect(retryScenario.requests).toHaveLength(2))
    const next = retryScenario.requests[1]!
    await expect(next.items).toHaveLength(1)
    await expect(next.items[0]).toMatchObject({
      entryId: solo.id,
      expectedRevision: latestSolo.revision,
    })
    await expect(next.batchId).not.toBe(original.batchId)
    await expect(next.items[0]!.operationId).not.toBe(
      original.items[2]!.operationId
    )
    const safe = JSON.parse(
      sessionStorage.getItem(fileBatchRecordKey(retryScenario.scope))!
    )
    await expect(safe.map((item: { batchId: string }) => item.batchId)).toEqual(
      [original.batchId, next.batchId]
    )
  },
}
const retryUnavailable = createRetryScenario(true)
export const FailedMetadataReadKeepsOriginalBatch: Story = {
  beforeEach: retryUnavailable.reset,
  render: () => <RetryFixture scenario={retryUnavailable} />,
  play: async ({ canvasElement }) => {
    const retry = await beginFailedBatch(canvasElement)
    const original = retryUnavailable.requests[0]!
    await userEvent.click(retry)
    await expect(
      await within(canvasElement).findByRole("alert")
    ).toHaveTextContent("Latest metadata unavailable")
    await expect(retryUnavailable.readEntry).toHaveBeenCalledTimes(1)
    await expect(retryUnavailable.requests).toHaveLength(1)
    await expect(
      within(canvasElement.ownerDocument.body).queryByRole("dialog")
    ).toBeNull()
    await expect(
      JSON.parse(
        sessionStorage.getItem(fileBatchRecordKey(retryUnavailable.scope))!
      ).map((record: { batchId: string }) => record.batchId)
    ).toEqual([original.batchId])
  },
}
export const FolderPermissionCoversChildImpact: Story = {
  args: { mode: "foldersOnly", action: "trash" },
  play: async ({ canvasElement }) => {
    const popup = await open(canvasElement)
    await waitFor(() =>
      expect(
        JSON.parse(
          within(canvasElement).getByLabelText("Impact requests").textContent!
        )
      ).toEqual([folder.id])
    )
    await expect(popup.getByText(/Handled with “Manuals”/)).toBeVisible()
    await userEvent.click(
      popup.getByRole("button", { name: "Move selected items to trash" })
    )
    await expect(posted(canvasElement)).toHaveLength(0)
    await expect(
      popup.getByText("Confirm this action before submitting.", { exact: true })
    ).toBeVisible()
    await userEvent.click(popup.getByRole("checkbox"))
    await userEvent.click(
      popup.getByRole("button", { name: "Move selected items to trash" })
    )
    await waitFor(() => expect(posted(canvasElement)).toHaveLength(1))
  },
}
export const PurgeShowsIndividualImpactChinese: Story = {
  globals: { locale: "zh-CN" },
  args: { action: "purge" },
  play: async ({ canvasElement }) => {
    const popup = await open(canvasElement)
    await waitFor(() =>
      expect(
        JSON.parse(
          within(canvasElement).getByLabelText("Impact requests").textContent!
        )
      ).toEqual([child.id, folder.id, solo.id])
    )
    await expect(popup.getByText(/父子影响不重复相加/)).toBeVisible()
    await userEvent.click(popup.getByRole("checkbox"))
    await userEvent.click(
      popup.getByRole("button", { name: "永久删除所选条目" })
    )
    await waitFor(() => expect(posted(canvasElement)).toHaveLength(1))
    await expect(posted(canvasElement)[0]!.action).toBe("purge")
  },
}
export const RestoreOriginalLocationsArabic: Story = {
  globals: { locale: "ar" },
  args: { action: "restore" },
  play: async ({ canvasElement }) => {
    const popup = await open(canvasElement)
    await expect(
      popup.getByRole("button", { name: "مجلد الوجهة المشترك" })
    ).toBeVisible()
    await expect(canvasElement.closest("[dir]")).toHaveAttribute("dir", "rtl")
    await userEvent.click(
      popup.getByRole("button", { name: "استعادة العناصر المحددة" })
    )
    await waitFor(() => expect(posted(canvasElement)).toHaveLength(1))
    await expect(posted(canvasElement)[0]).not.toHaveProperty("parentId")
  },
}
export const ScopeChangeCancelsOriginalBody: Story = {
  args: { mode: "submitting" },
  play: async ({ canvasElement }) => {
    await move(canvasElement)
    // Modal 被请求锁定；外部身份事件直接触发容器 scope 切换。
    within(canvasElement).getByText("Change identity scope").click()
    await waitFor(() =>
      expect(
        within(canvasElement).getByLabelText("Aborted request")
      ).toHaveTextContent("true")
    )
    await expect(read(canvasElement)).toHaveLength(0)
    await expect(posted(canvasElement)).toHaveLength(1)
  },
}

export const AuthorizationVersionPreservesSafeIdentities: Story = {
  args: { mode: "pending" },
  play: async ({ canvasElement }) => {
    await move(canvasElement)
    const original = posted(canvasElement)[0]!
    await userEvent.click(
      within(canvasElement).getByRole("button", {
        name: "Change authorization version",
      })
    )
    await waitFor(() => expect(read(canvasElement)).toEqual([original.batchId]))
    await expect(posted(canvasElement)).toHaveLength(1)
    await expect(
      within(canvasElement).queryByRole("button", {
        name: "Continue original batch",
      })
    ).not.toBeInTheDocument()
    const safe = JSON.parse(
      within(canvasElement).getByLabelText("Safe record").textContent!
    )
    await expect(safe[0].batchId).toBe(original.batchId)
    await expect(JSON.stringify(safe)).not.toContain(folder.id)
  },
}
export const CommittedCleanupContinuesByQuery: Story = {
  args: { mode: "cleaning" },
  play: async ({ canvasElement }) => {
    await move(canvasElement)
    await waitFor(() =>
      expect(read(canvasElement)).toEqual([posted(canvasElement)[0]!.batchId])
    )
    await expect(posted(canvasElement)).toHaveLength(1)
    await expect(
      within(canvasElement).getAllByText("Completed", { exact: true })
    ).toHaveLength(2)
    await expect(
      within(canvasElement).queryByRole("button", {
        name: "Review failed items in a new batch",
      })
    ).not.toBeInTheDocument()
  },
}
export const ReferencedFolderImpactIsExplicit: Story = {
  args: { mode: "blocked", action: "trash" },
  play: async ({ canvasElement }) => {
    const popup = await open(canvasElement)
    await waitFor(() =>
      expect(
        JSON.parse(
          within(canvasElement).getByLabelText("Impact requests").textContent!
        )
      ).toEqual([folder.id, solo.id])
    )
    await expect(popup.getByText(/Handled with “Manuals”/)).toBeVisible()
    await expect(
      popup.getByText(/This item has references and cannot be deleted/)
    ).toBeVisible()
    await expect(posted(canvasElement)).toHaveLength(0)
  },
}
async function confirmationPreview(
  canvasElement: HTMLElement,
  title: string,
  direction: "ltr" | "rtl"
) {
  const popup = await open(canvasElement)
  const heading = popup.getByRole("heading", { name: title })
  await expect(heading).toBeVisible()
  await expect(getComputedStyle(heading).direction).toBe(direction)
  await expect(popup.getAllByRole("listitem")).toHaveLength(3)
  await expect(popup.getByText(solo.name)).toBeVisible()
  await expect(popup.getByRole("button", { name: title })).toBeVisible()
  return popup
}
export const EnglishConfirmationPreview: Story = {
  args: { mode: "blocked", action: "trash" },
  play: async ({ canvasElement }) => {
    const popup = await confirmationPreview(
      canvasElement,
      "Move selected items to trash",
      "ltr"
    )
    await expect(
      popup.getByRole("checkbox", {
        name: "I confirm moving these items and their folder subtrees to trash.",
      })
    ).toBeVisible()
  },
}
export const ChineseConfirmationPreview: Story = {
  globals: { locale: "zh-CN" },
  args: { mode: "blocked", action: "purge" },
  play: async ({ canvasElement }) => {
    const popup = await confirmationPreview(
      canvasElement,
      "永久删除所选条目",
      "ltr"
    )
    await expect(
      popup.getByRole("checkbox", {
        name: "我已了解这些条目及其版本将被永久删除。",
      })
    ).toBeVisible()
  },
}
export const ArabicConfirmationPreview: Story = {
  globals: { locale: "ar" },
  args: { action: "restore" },
  play: async ({ canvasElement }) => {
    await confirmationPreview(canvasElement, "استعادة العناصر المحددة", "rtl")
  },
}

export const NewAuthorizationQueriesPreviousUnavailableBatch: Story = {
  args: { mode: "unreadable" },
  play: async ({ canvasElement }) => {
    await move(canvasElement)
    await waitFor(() =>
      expect(
        within(canvasElement).getByText(/Automatic status checks stopped/)
      ).toBeVisible()
    )
    const original = posted(canvasElement)[0]!
    await expect(read(canvasElement)).toEqual([original.batchId])
    await userEvent.click(
      within(canvasElement).getByRole("button", {
        name: "Change authorization version",
      })
    )
    await waitFor(() =>
      expect(read(canvasElement)).toEqual([original.batchId, original.batchId])
    )
    await expect(posted(canvasElement)).toHaveLength(1)
    await expect(
      within(canvasElement).getAllByText("Completed", { exact: true })
    ).toHaveLength(2)
    await expect(
      within(canvasElement).queryByRole("button", {
        name: "Continue original batch",
      })
    ).not.toBeInTheDocument()
  },
}

export const AuthorizedRemountQueriesPreviousUnavailableBatch: Story = {
  args: { mode: "unreadable" },
  play: async ({ canvasElement }) => {
    await move(canvasElement)
    await waitFor(() =>
      expect(
        within(canvasElement).getByText(/Automatic status checks stopped/)
      ).toBeVisible()
    )
    const original = posted(canvasElement)[0]!
    await expect(read(canvasElement)).toEqual([original.batchId])
    await userEvent.click(
      within(canvasElement).getByRole("button", {
        name: "Remount with new authorization",
      })
    )
    await waitFor(() =>
      expect(read(canvasElement)).toEqual([original.batchId, original.batchId])
    )
    await expect(posted(canvasElement)).toHaveLength(1)
    await expect(
      within(canvasElement).getAllByText("Completed", { exact: true })
    ).toHaveLength(2)
    await expect(
      within(canvasElement).queryByRole("button", {
        name: "Continue original batch",
      })
    ).not.toBeInTheDocument()
    const safe = JSON.parse(
      within(canvasElement).getByLabelText("Safe record").textContent!
    )
    await expect(safe[0].batchId).toBe(original.batchId)
    await expect(Object.keys(safe[0]).sort()).toEqual([
      "action",
      "batchId",
      "createdAt",
      "itemOperationIds",
      "phase",
      "submitted",
      "updatedAt",
    ])
  },
}

function failBatchRecordWrites(afterWrites: number) {
  const original = Storage.prototype.setItem
  let writes = 0
  Storage.prototype.setItem = function (key, value) {
    if (key.startsWith("files:batch:") && ++writes > afterWrites)
      throw new DOMException("Batch storage is full", "QuotaExceededError")
    return original.call(this, key, value)
  }
  return () => {
    Storage.prototype.setItem = original
  }
}

export const UnreadableRecordKeepsWorkspaceAvailable: Story = {
  args: { mode: "recordsUnreadable" },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await expect(canvas.getByText("Safe records unavailable")).toBeVisible()
    await expect(
      canvas.getByRole("button", { name: "Open batch" })
    ).toBeDisabled()
    await expect(canvas.getByLabelText("Safe record")).toHaveTextContent(
      "invalid existing record"
    )
    await expect(posted(canvasElement)).toEqual([])
    await expect(read(canvasElement)).toEqual([])
  },
}

export const IdentityWriteFailurePreventsSubmission: Story = {
  beforeEach: () => failBatchRecordWrites(0),
  play: async ({ canvasElement }) => {
    const popup = await open(canvasElement)
    await userEvent.click(
      popup.getByRole("button", { name: "Common destination folder" })
    )
    await userEvent.click(
      popup.getByRole("button", { name: "Move selected items" })
    )
    await waitFor(() =>
      expect(
        within(canvasElement).getByText("Safe records unavailable")
      ).toBeVisible()
    )
    await expect(popup.getByRole("alert")).toBeVisible()
    await expect(posted(canvasElement)).toEqual([])
    await expect(read(canvasElement)).toEqual([])
    await expect(
      within(canvasElement).getByLabelText("Safe record")
    ).toBeEmptyDOMElement()
    await expect(
      within(canvasElement).queryByRole("button", {
        name: "Continue original batch",
      })
    ).toBeNull()
    await userEvent.click(popup.getByRole("button", { name: "Cancel" }))
    await expect(
      within(canvasElement).getByRole("button", { name: "Open batch" })
    ).toBeDisabled()
  },
}

export const ReceiptWriteFailurePreservesCompletedFacts: Story = {
  beforeEach: () => failBatchRecordWrites(1),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await move(canvasElement)
    await waitFor(() =>
      expect(canvas.getAllByText("Completed", { exact: true })).toHaveLength(2)
    )
    await expect(canvas.getByText("Safe records unavailable")).toBeVisible()
    const original = posted(canvasElement)[0]!
    const safe = JSON.parse(canvas.getByLabelText("Safe record").textContent!)
    await expect(safe[0].batchId).toBe(original.batchId)
    await expect(safe[0].phase).toBe("submitting")
    await expect(Object.keys(safe[0]).sort()).toEqual([
      "action",
      "batchId",
      "createdAt",
      "itemOperationIds",
      "phase",
      "submitted",
      "updatedAt",
    ])
    await expect(
      canvas.queryByRole("button", { name: "Continue original batch" })
    ).toBeNull()
    await expect(read(canvasElement)).toEqual([])
    await userEvent.click(
      canvas.getByRole("button", { name: "Remount from safe records" })
    )
    await waitFor(() => expect(read(canvasElement)).toEqual([original.batchId]))
    await waitFor(() =>
      expect(canvas.getAllByText("Completed", { exact: true })).toHaveLength(2)
    )
    await expect(posted(canvasElement)).toHaveLength(1)
    await expect(
      canvas.queryByRole("button", { name: "Continue original batch" })
    ).toBeNull()
  },
}

async function expectCompleted(canvasElement: HTMLElement) {
  await waitFor(() =>
    expect(
      within(canvasElement).getAllByText("Completed", { exact: true })
    ).toHaveLength(2)
  )
}
const completedReads = (canvas: HTMLElement): string[] =>
  JSON.parse(
    within(canvas).getByLabelText("Completed GET requests").textContent!
  )
const abortedReads = (canvas: HTMLElement): string[] =>
  JSON.parse(within(canvas).getByLabelText("Aborted GET requests").textContent!)

export const RefetchRevocationHidesConfirmedReceipt: Story = {
  args: { mode: "readRevoked" },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await move(canvasElement)
    await expectCompleted(canvasElement)
    const original = posted(canvasElement)[0]!
    await userEvent.click(canvas.getByRole("button", { name: "Check status" }))
    await waitFor(() =>
      expect(canvas.getByText(/Automatic status checks stopped/)).toBeVisible()
    )
    await expect(canvas.queryByRole("table")).not.toBeInTheDocument()
    await expect(read(canvasElement)).toEqual([original.batchId])
    await expect(posted(canvasElement)).toEqual([original])
    await userEvent.click(
      canvas.getByRole("button", { name: "Change authorization version" })
    )
    await expectCompleted(canvasElement)
    await expect(read(canvasElement)).toEqual([
      original.batchId,
      original.batchId,
    ])
    await expect(posted(canvasElement)).toEqual([original])
    await expect(
      canvas.queryByRole("button", { name: "Continue original batch" })
    ).not.toBeInTheDocument()
  },
}

export const ReadFailureUsesManualCheckAndReconnect: Story = {
  args: { mode: "readFailure" },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await move(canvasElement)
    await expectCompleted(canvasElement)
    const original = posted(canvasElement)[0]!
    await userEvent.click(canvas.getByRole("button", { name: "Check status" }))
    await waitFor(() => expect(canvas.getByRole("alert")).toBeVisible())
    await expect(canvas.queryByRole("table")).not.toBeInTheDocument()
    await expect(read(canvasElement)).toEqual([original.batchId])
    await userEvent.click(canvas.getByRole("button", { name: "Check status" }))
    await expectCompleted(canvasElement)
    await expect(read(canvasElement)).toEqual([
      original.batchId,
      original.batchId,
    ])
    await expect(posted(canvasElement)).toEqual([original])
    await expect(canvas.queryByRole("alert")).not.toBeInTheDocument()
    await userEvent.click(canvas.getByRole("button", { name: "Check status" }))
    await waitFor(() => expect(canvas.getByRole("alert")).toBeVisible())
    await expect(canvas.queryByRole("table")).not.toBeInTheDocument()
    onlineManager.setOnline(false)
    onlineManager.setOnline(true)
    await expectCompleted(canvasElement)
    await expect(read(canvasElement)).toEqual(Array(4).fill(original.batchId))
    await expect(posted(canvasElement)).toEqual([original])
    await expect(canvas.queryByRole("alert")).not.toBeInTheDocument()
  },
}

export const SameScopeReadAccessMustReconfirm: Story = {
  args: { mode: "readAccess" },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await move(canvasElement)
    await expectCompleted(canvasElement)
    const original = posted(canvasElement)[0]!
    await userEvent.click(
      canvas.getByRole("button", { name: "Toggle read access" })
    )
    await waitFor(() =>
      expect(canvas.queryByRole("table")).not.toBeInTheDocument()
    )
    await userEvent.click(canvas.getByRole("button", { name: "Check status" }))
    await expect(read(canvasElement)).toEqual([])
    await userEvent.click(
      canvas.getByRole("button", { name: "Toggle read access" })
    )
    await expectCompleted(canvasElement)
    await expect(read(canvasElement)).toEqual([original.batchId])
    await expect(posted(canvasElement)).toEqual([original])
  },
}

export const OlderReadCannotReplaceNewPostReceipt: Story = {
  args: { mode: "lateRead" },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await move(canvasElement)
    const original = posted(canvasElement)[0]!
    await userEvent.click(canvas.getByRole("button", { name: "Check status" }))
    await waitFor(() => expect(read(canvasElement)).toEqual([original.batchId]))
    // 通过公开 hook 命令接口制造交错；正常 Results 在 GET 期间禁用继续按钮。
    await userEvent.click(
      canvas.getByRole("button", { name: "Submit original during held GET" })
    )
    await expectCompleted(canvasElement)
    await expect(posted(canvasElement)).toEqual([original, original])
    await expect(abortedReads(canvasElement)).toEqual([original.batchId])
    await userEvent.click(
      canvas.getByRole("button", { name: "Release held GET" })
    )
    await waitFor(() =>
      expect(completedReads(canvasElement)).toEqual([original.batchId])
    )
    await expectCompleted(canvasElement)
    await expect(
      canvas.queryByText("Not started", { exact: true })
    ).not.toBeInTheDocument()
    await expect(
      JSON.parse(canvas.getByLabelText("Safe record").textContent!)[0].phase
    ).toBe("settled")
    await expect(read(canvasElement)).toEqual([original.batchId])
  },
}

export const RemountWaitsForNewConfirmation: Story = {
  args: { mode: "readDelayed" },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await move(canvasElement)
    await expectCompleted(canvasElement)
    const original = posted(canvasElement)[0]!
    await userEvent.click(
      canvas.getByRole("button", { name: "Remount from safe records" })
    )
    await waitFor(() => expect(read(canvasElement)).toEqual([original.batchId]))
    await expect(canvas.queryByRole("table")).not.toBeInTheDocument()
    await expect(
      canvas.queryByRole("button", { name: "Continue original batch" })
    ).not.toBeInTheDocument()
    await userEvent.click(
      canvas.getByRole("button", { name: "Release held GET" })
    )
    await expectCompleted(canvasElement)
    await expect(posted(canvasElement)).toEqual([original])
  },
}

export const SelectionDiscardsPreviousReadAndOriginalBody: Story = {
  args: { mode: "selection" },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await move(canvasElement)
    await expectCompleted(canvasElement)
    const original = posted(canvasElement)[0]!
    const popup = await open(canvasElement)
    await userEvent.click(
      popup.getByRole("button", { name: "Common destination folder" })
    )
    await userEvent.click(
      popup.getByRole("button", { name: "Move selected items" })
    )
    await waitFor(() => expect(posted(canvasElement)).toHaveLength(2))
    await expectCompleted(canvasElement)
    const next = posted(canvasElement)[1]!
    await userEvent.click(
      canvas.getByRole("button", {
        name: `Select recorded batch ${original.batchId}`,
      })
    )
    await waitFor(() => expect(read(canvasElement)).toEqual([original.batchId]))
    await userEvent.click(
      canvas.getByRole("button", {
        name: `Select recorded batch ${next.batchId}`,
      })
    )
    await waitFor(() =>
      expect(read(canvasElement)).toEqual([original.batchId, next.batchId])
    )
    await expectCompleted(canvasElement)
    await expect(canvas.getByLabelText("Current batch")).toHaveTextContent(
      next.batchId
    )
    await expect(abortedReads(canvasElement)).toEqual([original.batchId])
    await userEvent.click(
      canvas.getByRole("button", { name: "Release held GET" })
    )
    await waitFor(() =>
      expect(completedReads(canvasElement)).toEqual([
        next.batchId,
        original.batchId,
      ])
    )
    await expectCompleted(canvasElement)
    await expect(canvas.getByLabelText("Current batch")).toHaveTextContent(
      next.batchId
    )
    await expect(
      canvas.getByText(/Only batch identities were saved/)
    ).toBeVisible()
    await expect(posted(canvasElement)).toEqual([original, next])
  },
}

export const DeniedPostStopsUntilFreshAuthorization: Story = {
  args: { mode: "postRevoked" },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await move(canvasElement)
    await waitFor(() =>
      expect(canvas.getByText(/Automatic status checks stopped/)).toBeVisible()
    )
    const original = posted(canvasElement)[0]!
    await expect(read(canvasElement)).toEqual([])
    await expect(canvas.queryByRole("table")).not.toBeInTheDocument()
    await userEvent.click(
      canvas.getByRole("button", { name: "Change authorization version" })
    )
    await expectCompleted(canvasElement)
    await expect(read(canvasElement)).toEqual([original.batchId])
    await expect(posted(canvasElement)).toEqual([original])
  },
}

export const OfflineCommandIsNotQueuedForReplay: Story = {
  args: { mode: "network" },
  beforeEach: () => {
    onlineManager.setOnline(false)
    return () => onlineManager.setOnline(true)
  },
  play: async ({ canvasElement }) => {
    await move(canvasElement)
    const original = posted(canvasElement)[0]!
    await expect(read(canvasElement)).toEqual([])
    onlineManager.setOnline(true)
    await expectCompleted(canvasElement)
    await expect(read(canvasElement)).toEqual([original.batchId])
    await expect(posted(canvasElement)).toEqual([original])
  },
}

export const ReadRevokedDuringPostNeedsFreshConfirmation: Story = {
  args: { mode: "latePost" },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await move(canvasElement)
    const original = posted(canvasElement)[0]!
    // 真实授权事件可以发生在提交锁定 Modal 时；这两项控制分别模拟授权变化和服务器响应。
    canvas.getByText("Toggle read access").click()
    canvas.getByText("Release held POST").click()
    await waitFor(() =>
      expect(
        within(canvasElement.ownerDocument.body).queryByRole("dialog")
      ).not.toBeInTheDocument()
    )
    await waitFor(() =>
      expect(
        JSON.parse(canvas.getByLabelText("Safe record").textContent!)[0].phase
      ).toBe("settled")
    )
    await expect(canvas.queryByRole("table")).not.toBeInTheDocument()
    await expect(read(canvasElement)).toEqual([])
    await userEvent.click(
      canvas.getByRole("button", { name: "Toggle read access" })
    )
    await expectCompleted(canvasElement)
    await expect(read(canvasElement)).toEqual([original.batchId])
    await expect(posted(canvasElement)).toEqual([original])
  },
}

async function denyContinuation(canvasElement: HTMLElement) {
  const canvas = within(canvasElement)
  await move(canvasElement)
  await waitFor(() =>
    expect(canvas.getAllByText("Not started", { exact: true })).toHaveLength(2)
  )
  await userEvent.click(
    canvas.getByRole("button", { name: "Continue original batch" })
  )
  await waitFor(() =>
    expect(canvas.getByText(/Automatic status checks stopped/)).toBeVisible()
  )
  const original = posted(canvasElement)[0]!
  await expect(posted(canvasElement)).toEqual([original, original])
  await expect(read(canvasElement)).toEqual([])
  return original
}

export const DeniedContinuationKeepsPriorReceiptUntilExplicitRead: Story = {
  args: { mode: "deniedContinuation" },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const original = await denyContinuation(canvasElement)
    // POST 的拒绝没有否定先前已确认的 pending 收据；GET 拒绝才隐藏读取结果。
    await expect(
      canvas.getAllByText("Not started", { exact: true })
    ).toHaveLength(2)
    await userEvent.click(canvas.getByRole("button", { name: "Check status" }))
    await expectCompleted(canvasElement)
    await expect(canvas.queryByRole("alert")).not.toBeInTheDocument()
    await expect(read(canvasElement)).toEqual([original.batchId])
    await expect(posted(canvasElement)).toEqual([original, original])
  },
}

export const SameScopeReadRecoveryClearsDeniedPostLifecycle: Story = {
  args: { mode: "deniedContinuation" },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const original = await denyContinuation(canvasElement)
    await userEvent.click(
      canvas.getByRole("button", { name: "Toggle read access" })
    )
    await waitFor(() =>
      expect(canvas.queryByRole("table")).not.toBeInTheDocument()
    )
    await userEvent.click(
      canvas.getByRole("button", { name: "Toggle read access" })
    )
    await expectCompleted(canvasElement)
    await expect(canvas.queryByRole("alert")).not.toBeInTheDocument()
    await expect(read(canvasElement)).toEqual([original.batchId])
    await expect(posted(canvasElement)).toEqual([original, original])
  },
}

export const CachedSafeIdentityRemountSurvivesReadAccessRoundTrip: Story = {
  args: { mode: "readAccess" },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await move(canvasElement)
    await expectCompleted(canvasElement)
    const original = posted(canvasElement)[0]!
    await userEvent.click(
      canvas.getByRole("button", { name: "Remount from safe records" })
    )
    await waitFor(() => expect(read(canvasElement)).toEqual([original.batchId]))
    await expectCompleted(canvasElement)
    await expect(
      canvas.getByText(/Only batch identities were saved/)
    ).toBeVisible()
    await expect(
      canvas.queryByRole("button", { name: "Continue original batch" })
    ).not.toBeInTheDocument()
    await userEvent.click(
      canvas.getByRole("button", { name: "Toggle read access" })
    )
    await waitFor(() =>
      expect(canvas.queryByRole("table")).not.toBeInTheDocument()
    )
    await userEvent.click(canvas.getByRole("button", { name: "Check status" }))
    await expect(read(canvasElement)).toEqual([original.batchId])
    await userEvent.click(
      canvas.getByRole("button", { name: "Toggle read access" })
    )
    await waitFor(() =>
      expect(completedReads(canvasElement)).toEqual([
        original.batchId,
        original.batchId,
      ])
    )
    await expectCompleted(canvasElement)
    await expect(read(canvasElement)).toEqual([
      original.batchId,
      original.batchId,
    ])
    await expect(posted(canvasElement)).toEqual([original])
    await expect(
      canvas.queryByRole("button", { name: "Continue original batch" })
    ).not.toBeInTheDocument()
  },
}
