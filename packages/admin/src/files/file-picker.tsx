import type { FolderView, FileView, FilePageView } from "./types"
import { useQuery, type UseQueryOptions } from "@tanstack/react-query"
import { fileRequestErrorMessage, fileRequestIsDenied } from "./file-errors"
import { useEffect, useRef, useState, type ReactNode } from "react"
import { useTranslation } from "react-i18next"
import {
  FileListQuerySchema,
  type FileListQuery,
  FileVersionReferenceSchema,
  type FileVersionReference,
} from "@workspace/contracts/files"
import { Button } from "@workspace/ui/components/button"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@workspace/ui/components/dialog"
import { FileBrowser, type FileBrowserProps } from "./file-browser"

export type FilePickerAdapter<
  F extends FileView = FileView,
  D extends FolderView = FolderView,
> = {
  breadcrumbs: (folderId: string) => UseQueryOptions<{ items: D[] }>
  entries: (
    search: FileListQuery
  ) => UseQueryOptions<Omit<FilePageView, "items"> & { items: (F | D)[] }>
}

type PickerLocation<F extends FileView, D extends FolderView> = {
  adapter: FilePickerAdapter<F, D>
  contentScopeKey: string
  root: D
  initialFolderId?: string
}

function usePickerBrowser<F extends FileView, D extends FolderView>({
  adapter,
  contentScopeKey,
  root,
  initialFolderId,
}: PickerLocation<F, D>) {
  const { t } = useTranslation("common")
  const [search, setSearch] = useState(() =>
    FileListQuerySchema.parse({ parentId: initialFolderId ?? root.id })
  )
  const breadcrumbs = useQuery(adapter.breadcrumbs(search.parentId!))
  const entries = useQuery(adapter.entries(search))
  const error = breadcrumbs.error ?? entries.error
  const denied =
    fileRequestIsDenied(breadcrumbs.error) || fileRequestIsDenied(entries.error)
  const browser: Omit<FileBrowserProps<F, D>, "onOpenFile"> = {
    contentScopeKey,
    // 当前目录读回前，根目录只用于浏览外壳；上传和确认都必须等待 ready。
    currentFolder: breadcrumbs.data?.items.at(-1) ?? root,
    breadcrumbs: breadcrumbs.data ?? { items: [root] },
    page: entries.data,
    search,
    status: denied
      ? "forbidden"
      : error
        ? "error"
        : breadcrumbs.isPending || entries.isPending
          ? "loading"
          : breadcrumbs.isFetching || entries.isFetching
            ? "refreshing"
            : "ready",
    error: error
      ? fileRequestErrorMessage(error, t("operationFailed"))
      : undefined,
    onRetry: () => {
      void Promise.all([breadcrumbs.refetch(), entries.refetch()])
    },
    onSearchChange: setSearch,
    onOpenFolder: (folder) =>
      setSearch((current) => ({
        ...current,
        parentId: folder.id,
        name: undefined,
        page: 1,
      })),
    onLocate: (entry) =>
      setSearch((current) => ({
        ...current,
        parentId: entry.parentId ?? root.id,
        name: undefined,
        page: 1,
      })),
  }
  return browser
}

function useFileSelection<F extends FileView, D extends FolderView>(
  browser: Omit<FileBrowserProps<F, D>, "onOpenFile">,
  canPick: (file: F) => boolean
) {
  const [selection, setSelection] = useState<{ scope: string; file: F }>()
  // 目录或查询范围变化后，旧选择不再代表当前可见的文件。
  const scope = JSON.stringify([
    browser.contentScopeKey,
    browser.currentFolder.id,
    browser.search,
  ])
  const selected =
    browser.status !== "forbidden" && selection?.scope === scope
      ? selection.file
      : undefined
  const eligible =
    selected &&
    canPick(selected) &&
    browser.status === "ready" &&
    browser.page?.items.some(
      (entry) =>
        entry.kind === "file" &&
        entry.id === selected.id &&
        entry.state === "active"
    )
  return {
    selected,
    eligible,
    select: (file: F) => setSelection({ scope, file }),
  }
}

// 公告在选中文件后选择历史版本；浏览与选择失效规则仍由同一 module 持有。
export function FilePickerBrowser<
  F extends FileView = FileView,
  D extends FolderView = FolderView,
>(props: PickerLocation<F, D> & { children: (file: F) => ReactNode }) {
  return (
    <FilePickerBrowserContent
      key={JSON.stringify([props.contentScopeKey, props.initialFolderId])}
      {...props}
    />
  )
}

function FilePickerBrowserContent<F extends FileView, D extends FolderView>(
  props: PickerLocation<F, D> & { children: (file: F) => ReactNode }
) {
  const browser = usePickerBrowser(props)
  const canPick = (file: F) => file.state === "active"
  const selection = useFileSelection(browser, canPick)
  return (
    <>
      <FileBrowser<F, D>
        {...browser}
        onOpenFile={selection.select}
        canOpenFile={canPick}
      />
      {selection.eligible && selection.selected
        ? props.children(selection.selected)
        : null}
    </>
  )
}

export type FilePickerProps<
  F extends FileView = FileView,
  D extends FolderView = FolderView,
> = PickerLocation<F, D> & {
  open: boolean
  onOpenChange: (open: boolean) => void
  allowedContentTypes?: readonly string[]
  uploadControl?: ReactNode | ((currentFolder: D) => ReactNode)
  onPick: (
    reference: FileVersionReference,
    signal: AbortSignal
  ) => Promise<void>
  getErrorMessage: (error: unknown) => string
}

export function FilePickerDialog<
  F extends FileView = FileView,
  D extends FolderView = FolderView,
>({ open, onOpenChange, ...props }: FilePickerProps<F, D>) {
  return open ? (
    <FilePickerContent
      key={JSON.stringify([props.contentScopeKey, props.initialFolderId])}
      {...props}
      onOpenChange={onOpenChange}
    />
  ) : null
}

function FilePickerContent<F extends FileView, D extends FolderView>({
  allowedContentTypes,
  uploadControl,
  onPick,
  getErrorMessage,
  onOpenChange,
  ...location
}: Omit<FilePickerProps<F, D>, "open">) {
  const { t } = useTranslation(["files", "common"])
  const browser = usePickerBrowser(location)
  const canPick = (file: F) =>
    file.state === "active" &&
    (!allowedContentTypes ||
      allowedContentTypes.includes(file.currentVersion.contentType))
  const { selected, eligible, select } = useFileSelection(browser, canPick)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string>()
  const controller = useRef<AbortController | undefined>(undefined)
  useEffect(() => () => controller.current?.abort(), [])
  const confirm = async () => {
    if (!eligible || !selected || pending) return
    setPending(true)
    setError(undefined)
    const request = new AbortController()
    controller.current = request
    try {
      await onPick(
        FileVersionReferenceSchema.parse({
          fileId: selected.id,
          versionId: selected.currentVersion.id,
        }),
        request.signal
      )
    } catch (cause) {
      if (request.signal.aborted) return
      setError(getErrorMessage(cause))
      setPending(false)
      return
    }
    if (request.signal.aborted) return
    setPending(false)
    onOpenChange(false)
  }
  return (
    <Dialog
      open
      onOpenChange={(nextOpen) => {
        if (!pending) onOpenChange(nextOpen)
      }}
    >
      <DialogContent
        showCloseButton={false}
        className="max-h-[90dvh] overflow-y-auto sm:max-w-5xl"
        aria-busy={pending}
      >
        <DialogHeader>
          <DialogTitle>{t("files:pickFile")}</DialogTitle>
          <DialogDescription>
            {t("files:pickFileDescription")}
          </DialogDescription>
        </DialogHeader>
        <FileBrowser<F, D>
          {...browser}
          isActionPending={pending || browser.isActionPending}
          canOpenFile={canPick}
          onOpenFile={(file) => {
            select(file)
            setError(undefined)
          }}
          actions={
            browser.status === "ready"
              ? typeof uploadControl === "function"
                ? uploadControl(browser.currentFolder)
                : uploadControl
              : undefined
          }
        />
        <p role="status" className="min-w-0 text-sm [overflow-wrap:anywhere]">
          {selected
            ? t("files:selectedFile", { name: selected.name })
            : t("files:noFileSelected")}
        </p>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <DialogFooter>
          <DialogClose render={<Button variant="outline" disabled={pending} />}>
            {t("common:cancel")}
          </DialogClose>
          <Button
            disabled={!eligible || pending}
            onClick={() => void confirm()}
          >
            {pending ? t("common:submitting") : t("files:useFile")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export type FolderPickerProps<
  F extends FileView = FileView,
  D extends FolderView = FolderView,
> = PickerLocation<F, D> & {
  open: boolean
  onOpenChange: (open: boolean) => void
  canPick: (folder: D) => boolean
  onPick: (folder: D, signal: AbortSignal) => Promise<void>
  getErrorMessage: (error: unknown) => string
}

export function FolderPickerDialog<
  F extends FileView = FileView,
  D extends FolderView = FolderView,
>({ open, onOpenChange, ...props }: FolderPickerProps<F, D>) {
  return open ? (
    <FolderPickerContent
      key={JSON.stringify([props.contentScopeKey, props.initialFolderId])}
      {...props}
      onOpenChange={onOpenChange}
    />
  ) : null
}

function FolderPickerContent<F extends FileView, D extends FolderView>({
  canPick,
  onPick,
  getErrorMessage,
  onOpenChange,
  ...location
}: Omit<FolderPickerProps<F, D>, "open">) {
  const { t } = useTranslation(["files", "common"])
  const browser = usePickerBrowser(location)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string>()
  const controller = useRef<AbortController | undefined>(undefined)
  useEffect(() => () => controller.current?.abort(), [])
  const eligible =
    browser.status === "ready" &&
    !browser.isActionPending &&
    canPick(browser.currentFolder)
  const confirm = async () => {
    if (!eligible || pending) return
    setPending(true)
    setError(undefined)
    const request = new AbortController()
    controller.current = request
    try {
      await onPick(browser.currentFolder, request.signal)
    } catch (cause) {
      if (request.signal.aborted) return
      setError(getErrorMessage(cause))
      setPending(false)
      return
    }
    if (request.signal.aborted) return
    setPending(false)
    onOpenChange(false)
  }
  return (
    <Dialog
      open
      onOpenChange={(nextOpen) => {
        if (!pending) onOpenChange(nextOpen)
      }}
    >
      <DialogContent
        showCloseButton={false}
        className="max-h-[90dvh] overflow-y-auto sm:max-w-5xl"
        aria-busy={pending}
      >
        <DialogHeader>
          <DialogTitle>{t("files:pickFolder")}</DialogTitle>
          <DialogDescription>
            {t("files:pickFolderDescription")}
          </DialogDescription>
        </DialogHeader>
        <FileBrowser<F, D>
          {...browser}
          isActionPending={pending || browser.isActionPending}
          canOpenFile={() => false}
          onOpenFile={() => undefined}
        />
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <DialogFooter>
          <DialogClose render={<Button variant="outline" disabled={pending} />}>
            {t("common:cancel")}
          </DialogClose>
          <Button
            disabled={!eligible || pending}
            onClick={() => void confirm()}
          >
            {pending ? t("common:submitting") : t("files:useFolder")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
