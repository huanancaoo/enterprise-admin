import { useEffect, useEffectEvent, useMemo, useRef } from "react"
import {
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query"
import { z } from "zod"
import {
  AnnouncementInboxPageSchema,
  AnnouncementReadingSchema,
  AnnouncementReadResultSchema,
  ReadAnnouncementSchema,
  type AnnouncementInboxQuery,
  type AnnouncementReading,
} from "@tenaro/contracts/platform-announcements"
import { getDataTableQueryStatus } from "@tenaro/ui/data-table"
import type { FileContentPorts } from "@tenaro/ui/rich-text-editor"
import type { DataTableStatus } from "@tenaro/ui/data-table"

type InboxPage = z.infer<typeof AnnouncementInboxPageSchema>

type ReadingIdentity = {
  client: QueryClient
  key: readonly unknown[]
  publicationId: AnnouncementReading["publicationId"] | undefined
}

type ReadAttempt = {
  identity: ReadingIdentity
  publicationId: string
  markRead: (publicationId: string) => Promise<unknown>
  invalidate: () => Promise<void>
  onMarkError?: (error: unknown) => void
}

export function useAnnouncementUnreadQuery(
  scope: readonly unknown[],
  list: (signal: AbortSignal) => Promise<unknown>
) {
  return useQuery({
    queryKey: [...scope, "unread"],
    queryFn: async ({ signal }) =>
      AnnouncementInboxPageSchema.parse(await list(signal)),
    retry: false,
  })
}

export function useAnnouncementInboxQuery(
  scope: readonly unknown[],
  search: AnnouncementInboxQuery,
  list: (signal: AbortSignal) => Promise<unknown>
) {
  const query = useQuery({
    queryKey: [...scope, "list", search],
    queryFn: async ({ signal }) =>
      AnnouncementInboxPageSchema.parse(await list(signal)),
    retry: false,
  })
  return {
    query,
    status: getDataTableQueryStatus(query) satisfies DataTableStatus,
  }
}

export function useAnnouncementReading(input: {
  scope: readonly unknown[]
  announcementId: string
  contentScopeKey: readonly unknown[]
  load: (signal: AbortSignal) => Promise<unknown>
  markRead: (publicationId: string) => Promise<unknown>
  invalidate: () => Promise<void>
  resolveImage: FileContentPorts["resolveImage"]
  downloadFile: FileContentPorts["downloadFile"]
  getFileErrorMessage: (error: unknown) => string
  onMarkError?: (error: unknown) => void
}) {
  const client = useQueryClient()
  const serializedKey = JSON.stringify([
    ...input.scope,
    "reading",
    input.announcementId,
  ])
  const key = useMemo(
    () => JSON.parse(serializedKey) as readonly unknown[],
    [serializedKey]
  )
  const query = useQuery({
    queryKey: key,
    queryFn: async ({ signal }) =>
      AnnouncementReadingSchema.parse(await input.load(signal)),
    retry: false,
  })
  const publicationId = query.data?.publicationId
  // 返回原位置是新的一次阅读，不能继承离开前的失败或自动尝试记录。
  const identity = useMemo(
    () => ({ client, key, publicationId }),
    [client, key, publicationId]
  )
  const mark = useMutation({
    mutationFn: async (attempt: ReadAttempt) =>
      AnnouncementReadResultSchema.parse(
        await attempt.markRead(attempt.publicationId)
      ),
    onSuccess: async (result, attempt) => {
      const { client, key } = attempt.identity
      // 先终止旧 GET，再确认提交所属的发布批次，避免迟到正文覆盖已读事实。
      await client.cancelQueries({ queryKey: key, exact: true })
      client.setQueryData(key, (previous: AnnouncementReading | undefined) =>
        previous?.publicationId === attempt.publicationId &&
        result.publicationId === attempt.publicationId
          ? { ...previous, unread: false }
          : previous
      )
      await attempt.invalidate()
    },
    onError: (error, attempt) => {
      attempt.onMarkError?.(error)
    },
  })
  const onMarkRead = () => {
    // 在途 mutation 的 options 会跟随重渲染更新，请求、刷新及错误处理归属必须随提交冻结。
    mark.mutate({
      identity,
      publicationId: ReadAnnouncementSchema.parse({ publicationId })
        .publicationId,
      markRead: input.markRead,
      invalidate: input.invalidate,
      onMarkError: input.onMarkError,
    })
  }
  const attempted = useRef<ReadingIdentity | null>(null)
  const markCurrentReading = useEffectEvent(onMarkRead)
  useEffect(() => {
    // 普通重取不重新尝试；失败后的再次提交只由显式重试发起。
    if (
      !query.isSuccess ||
      !query.data.unread ||
      attempted.current === identity
    )
      return
    attempted.current = identity
    markCurrentReading()
  }, [identity, query.isSuccess, query.data?.unread])
  const currentAttempt = mark.variables?.identity === identity
  const unreadAttempt = currentAttempt && query.data?.unread === true
  const readFailed = unreadAttempt && mark.isError
  const scopeKey = JSON.stringify(input.contentScopeKey)
  const ports = useMemo<FileContentPorts>(
    () => ({
      contentScopeKey: JSON.stringify([
        ...(JSON.parse(scopeKey) as unknown[]),
        publicationId,
      ]),
      resolveImage: input.resolveImage,
      downloadFile: input.downloadFile,
      getFileErrorMessage: input.getFileErrorMessage,
    }),
    [
      scopeKey,
      input.downloadFile,
      input.getFileErrorMessage,
      input.resolveImage,
      publicationId,
    ]
  )
  return {
    query,
    ports,
    onMarkRead,
    markingRead: unreadAttempt && mark.isPending,
    readFailed,
  }
}

export type { InboxPage }
