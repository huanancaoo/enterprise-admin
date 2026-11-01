import { useQueryClient } from "@tanstack/react-query"
import { AdminPage } from "@tenaro/ui/layout"
import { ErrorState, LoadingState } from "@tenaro/ui/feedback"
import { useAuthenticatedSession } from "@tenaro/ui/auth"
import {
  AnnouncementArticle,
  AnnouncementEntry,
  AnnouncementInbox,
  saveAnnouncementResource,
  useAnnouncementInboxQuery,
  useAnnouncementReading,
  useAnnouncementUnreadQuery,
  type AnnouncementInboxSearch,
} from "@tenaro/announcements"
import {
  getPlatformAnnouncementInboxMedia,
  getPlatformAnnouncementReading,
  listPlatformAnnouncementInbox,
  readPlatformAnnouncement,
} from "@tenaro/api-client"
import { ReadAnnouncementSchema } from "@tenaro/contracts/platform-announcements"
import { useTranslation } from "react-i18next"
import { usePlatformAccessFailure } from "../../lib/use-platform-access-failure"
import { announcementMediaErrorMessage } from "./media"
import { platformAnnouncementKeys } from "./query-keys"

export function PlatformAnnouncementInboxPage({
  search,
  onSearchChange,
  onOpen,
}: {
  search: AnnouncementInboxSearch
  onSearchChange: (value: AnnouncementInboxSearch) => void
  onOpen: (id: string) => void
}) {
  const user = useAuthenticatedSession()!.user
  const { query, status } = useAnnouncementInboxQuery(
    platformAnnouncementKeys.inbox(user.id),
    search,
    (signal) =>
      listPlatformAnnouncementInbox(search, { signal }).then(
        (reply) => reply.data
      )
  )
  usePlatformAccessFailure(query.error)
  return (
    <AnnouncementInbox
      items={query.data?.items ?? []}
      total={query.data?.total ?? 0}
      search={search}
      onSearchChange={onSearchChange}
      onOpen={(item) => onOpen(item.id)}
      status={status}
      error={query.error?.message}
      onRetry={() => void query.refetch()}
    />
  )
}

export function PlatformAnnouncementEntry({ onOpen }: { onOpen: () => void }) {
  const user = useAuthenticatedSession()!.user
  const query = useAnnouncementUnreadQuery(
    platformAnnouncementKeys.inbox(user.id),
    (signal) =>
      listPlatformAnnouncementInbox({ page: 1, pageSize: 1 }, { signal }).then(
        (reply) => reply.data
      )
  )
  usePlatformAccessFailure(query.error)
  return (
    <AnnouncementEntry
      unreadCount={query.isError ? undefined : query.data?.unreadCount}
      onOpen={onOpen}
      error={query.isError}
    />
  )
}

export function PlatformAnnouncementReadPage({
  announcementId,
  onBack,
}: {
  announcementId: string
  onBack: () => void
}) {
  const { t } = useTranslation("announcements")
  const user = useAuthenticatedSession()!.user
  const client = useQueryClient()
  const rejectAccess = usePlatformAccessFailure(undefined)
  const reading = useAnnouncementReading({
    scope: platformAnnouncementKeys.inbox(user.id),
    announcementId,
    contentScopeKey: ["announcement-reading", user.id, announcementId],
    load: (signal) =>
      getPlatformAnnouncementReading(announcementId, { signal }).then(
        (reply) => reply.data
      ),
    markRead: (publicationId) =>
      readPlatformAnnouncement(
        announcementId,
        ReadAnnouncementSchema.parse({ publicationId })
      ).then((reply) => reply.data),
    invalidate: () =>
      client.invalidateQueries({
        queryKey: platformAnnouncementKeys.inbox(user.id),
      }),
    resolveImage: async (reference, signal) =>
      (
        await getPlatformAnnouncementInboxMedia(
          reference.fileId,
          { versionId: reference.versionId },
          { signal }
        )
      ).data,
    downloadFile: async (reference) =>
      saveAnnouncementResource(
        await getPlatformAnnouncementInboxMedia(reference.fileId, {
          versionId: reference.versionId,
        })
      ),
    getFileErrorMessage: announcementMediaErrorMessage,
    onMarkError: (error) => {
      void rejectAccess(error)
    },
  })
  usePlatformAccessFailure(reading.query.error)
  if (reading.query.isPending)
    return (
      <AdminPage title={t("title")}>
        <LoadingState />
      </AdminPage>
    )
  if (reading.query.isError)
    return (
      <AdminPage title={t("title")}>
        <ErrorState
          message={reading.query.error.message}
          onRetry={() => void reading.query.refetch()}
        />
      </AdminPage>
    )
  return (
    <AnnouncementArticle
      item={reading.query.data}
      unread={reading.query.data.unread}
      ports={reading.ports}
      onBack={onBack}
      onMarkRead={reading.onMarkRead}
      markingRead={reading.markingRead}
      readError={reading.readFailed ? t("readFailed") : undefined}
    />
  )
}
