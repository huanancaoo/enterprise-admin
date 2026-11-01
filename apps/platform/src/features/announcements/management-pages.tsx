import { useQuery, useQueryClient } from "@tanstack/react-query"
import { useRouteContext } from "@tanstack/react-router"
import { AdminPage } from "@tenaro/ui/layout"
import { ErrorState, LoadingState } from "@tenaro/ui/feedback"
import { useAuthenticatedSession } from "@tenaro/ui/auth"
import { getDataTableQueryStatus } from "@tenaro/ui/data-table"
import type { FileContentPorts } from "@tenaro/ui/rich-text-editor"
import {
  AnnouncementArticle,
  saveAnnouncementResource,
} from "@tenaro/announcements"
import {
  deletePlatformAnnouncement,
  getPlatformAnnouncement,
  getPlatformAnnouncementMedia,
  listPlatformAnnouncementReaders,
  listPlatformAnnouncements,
  publishPlatformAnnouncement,
  withdrawPlatformAnnouncement,
} from "@tenaro/api-client"
import {
  AnnouncementDetailSchema,
  AnnouncementPageSchema,
  AnnouncementReadersPageSchema,
  AnnouncementVersionSchema,
  PublishAnnouncementSchema,
} from "@tenaro/contracts/platform-announcements"
import { useMemo } from "react"
import { useTranslation } from "react-i18next"
import { usePlatformAccessFailure } from "../../lib/use-platform-access-failure"
import {
  AnnouncementList,
  type AnnouncementManagementSearch,
} from "./announcement-list"
import { AnnouncementOrganizationsField } from "./announcement-organizations"
import { AnnouncementReaders } from "./announcement-readers"
import { announcementMediaErrorMessage } from "./media"
import { platformAnnouncementKeys } from "./query-keys"

export function PlatformAnnouncementsPage({
  search,
  onSearchChange,
  onCreate,
  onEdit,
  onView,
  onReaders,
}: {
  search: AnnouncementManagementSearch
  onSearchChange: (value: AnnouncementManagementSearch) => void
  onCreate: () => void
  onEdit: (id: string) => void
  onView: (id: string) => void
  onReaders: (id: string) => void
}) {
  const user = useAuthenticatedSession()!.user
  const client = useQueryClient()
  const { platformAccess } = useRouteContext({ from: "/platform" })
  const prefix = platformAnnouncementKeys.manage(user.id)
  const query = useQuery({
    queryKey: [...prefix, "list", search],
    queryFn: async ({ signal }) =>
      AnnouncementPageSchema.parse(
        (await listPlatformAnnouncements(search, { signal })).data
      ),
    retry: false,
  })
  const rejectAccess = usePlatformAccessFailure(query.error)
  const write = async (request: () => Promise<unknown>) => {
    try {
      await request()
      await client.invalidateQueries({ queryKey: prefix })
      await client.invalidateQueries({
        queryKey: platformAnnouncementKeys.inbox(user.id),
      })
    } catch (error) {
      void rejectAccess(error)
      throw error
    }
  }
  return (
    <AnnouncementList
      items={query.data?.items ?? []}
      total={query.data?.total ?? 0}
      search={search}
      onSearchChange={onSearchChange}
      status={getDataTableQueryStatus(query)}
      error={query.error?.message}
      onRetry={() => void query.refetch()}
      permissions={platformAccess.permissions}
      onCreate={onCreate}
      onEdit={onEdit}
      onView={onView}
      onReaders={onReaders}
      onPublish={(id, value, version) =>
        write(() =>
          publishPlatformAnnouncement(
            id,
            PublishAnnouncementSchema.parse({
              expectedVersion: version,
              audience: value.target,
              organizationIds:
                value.target === "organizations" ? value.organizationIds : [],
            })
          )
        )
      }
      onWithdraw={(id, version) =>
        write(() =>
          withdrawPlatformAnnouncement(
            id,
            AnnouncementVersionSchema.parse({ expectedVersion: version })
          )
        )
      }
      onDelete={(id, version) =>
        write(() =>
          deletePlatformAnnouncement(
            id,
            AnnouncementVersionSchema.parse({ expectedVersion: version })
          )
        )
      }
      renderOrganizations={(value, onChange, invalid) => (
        <AnnouncementOrganizationsField
          value={value}
          onChange={onChange}
          invalid={invalid}
        />
      )}
    />
  )
}

export function PlatformAnnouncementReadersPage({
  announcementId,
  search,
  onSearchChange,
  onBack,
}: {
  announcementId: string
  search: { page: number; pageSize: number }
  onSearchChange: (value: { page: number; pageSize: number }) => void
  onBack: () => void
}) {
  const user = useAuthenticatedSession()!.user
  const query = useQuery({
    queryKey: [
      ...platformAnnouncementKeys.manage(user.id),
      "readers",
      announcementId,
      search,
    ],
    queryFn: async ({ signal }) =>
      AnnouncementReadersPageSchema.parse(
        (
          await listPlatformAnnouncementReaders(announcementId, search, {
            signal,
          })
        ).data
      ),
    retry: false,
  })
  usePlatformAccessFailure(query.error)
  return (
    <AnnouncementReaders
      title={announcementId}
      items={query.data?.items ?? []}
      total={query.data?.total ?? 0}
      page={search.page}
      pageSize={search.pageSize}
      onPageChange={(page, pageSize) => onSearchChange({ page, pageSize })}
      onBack={onBack}
      status={getDataTableQueryStatus(query)}
      error={query.error?.message}
      onRetry={() => void query.refetch()}
    />
  )
}

export function PlatformAnnouncementPreviewPage({
  announcementId,
  onBack,
}: {
  announcementId: string
  onBack: () => void
}) {
  const { t } = useTranslation("announcements")

  const user = useAuthenticatedSession()!.user
  const query = useQuery({
    queryKey: [
      ...platformAnnouncementKeys.manage(user.id),
      "preview",
      announcementId,
    ],
    queryFn: async ({ signal }) =>
      AnnouncementDetailSchema.parse(
        (await getPlatformAnnouncement(announcementId, { signal })).data
      ),
    retry: false,
  })
  usePlatformAccessFailure(query.error)
  const version = query.data?.version
  const ports = useMemo<FileContentPorts>(
    () => ({
      contentScopeKey: JSON.stringify([
        "announcement-preview",
        user.id,
        announcementId,
        version,
      ]),
      resolveImage: async (reference, signal) =>
        (
          await getPlatformAnnouncementMedia(
            reference.fileId,
            { versionId: reference.versionId },
            { signal }
          )
        ).data,
      downloadFile: async (reference) =>
        saveAnnouncementResource(
          await getPlatformAnnouncementMedia(reference.fileId, {
            versionId: reference.versionId,
          })
        ),
      getFileErrorMessage: announcementMediaErrorMessage,
    }),
    [announcementId, user.id, version]
  )
  if (query.isPending)
    return (
      <AdminPage title={t("title")}>
        <LoadingState />
      </AdminPage>
    )
  if (query.isError)
    return (
      <AdminPage title={t("title")}>
        <ErrorState
          message={query.error.message}
          onRetry={() => void query.refetch()}
        />
      </AdminPage>
    )
  return <AnnouncementArticle item={query.data} ports={ports} onBack={onBack} />
}
