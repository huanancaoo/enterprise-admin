import { AnnouncementRichTextDocumentSchema } from "@tenaro/rich-text"
import { useAnnouncementFilePicker } from "./use-announcement-file-picker"
import { useFileScope } from "../files/queries"
import { filePermissions } from "../files/file-permissions"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { useRouteContext } from "@tanstack/react-router"
import { AdminPage } from "@tenaro/ui/layout"
import {
  ErrorState,
  LoadingState,
  PermissionDeniedState,
} from "@tenaro/ui/feedback"
import { useAuthenticatedSession } from "@tenaro/ui/auth"
import type { FileContentPorts } from "@tenaro/ui/rich-text-editor"
import { saveAnnouncementResource } from "@tenaro/announcements"
import {
  ApiClientError,
  createPlatformAnnouncement,
  getPlatformAnnouncement,
  getPlatformAnnouncementMedia,
  updatePlatformAnnouncement,
  uploadPlatformAnnouncementMedia,
} from "@tenaro/api-client"
import {
  AnnouncementAttachmentSchema,
  AnnouncementDetailSchema,
  CreateAnnouncementSchema,
  UpdateAnnouncementSchema,
} from "@tenaro/contracts/platform-announcements"
import { useMemo, useState } from "react"
import { useTranslation } from "react-i18next"
import { z } from "zod"
import { usePlatformAccessFailure } from "../../lib/use-platform-access-failure"
import {
  AnnouncementEditor,
  type AnnouncementDraftValue,
} from "./announcement-editor"
import { announcementMediaErrorMessage } from "./media"
import { platformAnnouncementKeys } from "./query-keys"

export function PlatformAnnouncementEditPage({
  announcementId,
  onBack,
}: {
  announcementId?: string
  onBack: () => void
}) {
  const { t } = useTranslation("announcements")

  const user = useAuthenticatedSession()!.user
  const { platformAccess } = useRouteContext({ from: "/platform" })
  const canEdit = platformAccess.permissions.includes(
    announcementId
      ? "platform.announcement:update"
      : "platform.announcement:create"
  )
  const query = useQuery({
    queryKey: [
      ...platformAnnouncementKeys.manage(user.id),
      "detail",
      announcementId,
    ],
    enabled: canEdit && Boolean(announcementId),
    queryFn: async ({ signal }) =>
      AnnouncementDetailSchema.parse(
        (await getPlatformAnnouncement(announcementId!, { signal })).data
      ),
    retry: false,
  })
  usePlatformAccessFailure(query.error)
  if (!canEdit)
    return (
      <AdminPage title={t("edit")}>
        <PermissionDeniedState />
      </AdminPage>
    )
  if (announcementId && query.isPending)
    return (
      <AdminPage title={t("edit")}>
        <LoadingState />
      </AdminPage>
    )
  if (
    query.isError &&
    (!query.data ||
      (query.error instanceof ApiClientError &&
        [401, 403].includes(query.error.status)))
  )
    return (
      <AdminPage title={t("edit")}>
        <ErrorState
          message={query.error.message}
          onRetry={() => void query.refetch()}
        />
      </AdminPage>
    )
  return (
    <PlatformAnnouncementEditingSession
      key={announcementId ?? "new"}
      initialDetail={query.data}
      onBack={onBack}
    />
  )
}

function PlatformAnnouncementEditingSession({
  initialDetail,
  onBack,
}: {
  initialDetail: z.infer<typeof AnnouncementDetailSchema> | undefined
  onBack: () => void
}) {
  const user = useAuthenticatedSession()!.user
  const picker = useAnnouncementFilePicker(),
    permissions = filePermissions(useFileScope())
  const client = useQueryClient()
  // 正文草稿和expectedVersion属于同一个编辑会话；后台重取不能推进旧草稿的版本。
  const { t } = useTranslation("announcements")
  const [detail] = useState(() => initialDetail)
  const [newScope] = useState(() => crypto.randomUUID())
  const rejectAccess = usePlatformAccessFailure()
  const ports = useMemo<FileContentPorts>(
    () => ({
      contentScopeKey: JSON.stringify([
        "announcement-editor",
        user.id,
        detail?.id ?? newScope,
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
    [detail?.id, newScope, user.id]
  )
  if (detail?.status === "published")
    return (
      <AdminPage title={t("edit")}>
        <ErrorState message={t("batchHint")} onRetry={onBack} />
      </AdminPage>
    )
  const initialValue: AnnouncementDraftValue = detail
    ? {
        title: detail.title,
        type: detail.type,
        content: detail.content,
        attachments: detail.attachments,
      }
    : {
        title: "",
        type: "notice",
        content: { type: "doc", content: [{ type: "paragraph" }] },
        attachments: [],
      }
  return (
    <>
      <AnnouncementEditor
        mode={detail ? "edit" : "create"}
        initialValue={initialValue}
        ports={ports}
        onPickImage={
          permissions.canReadFiles && permissions.canReadFolders
            ? async (signal) => {
                const file = await picker.pick("image", signal)
                return file
                  ? { fileId: file.fileId, versionId: file.versionId }
                  : null
              }
            : undefined
        }
        onPickAttachment={
          permissions.canReadFiles && permissions.canReadFolders
            ? (signal) => picker.pick("attachment", signal)
            : undefined
        }
        onUploadImage={
          permissions.canUpload
            ? async (file, options) => {
                options.onStage("transmitting")
                const value = AnnouncementAttachmentSchema.parse(
                  (
                    await uploadPlatformAnnouncementMedia(
                      { file },
                      { signal: options.signal }
                    )
                  ).data
                )
                options.onStage("confirming")
                return { fileId: value.fileId, versionId: value.versionId }
              }
            : undefined
        }
        onUploadAttachment={
          permissions.canUpload
            ? async (file, signal) =>
                AnnouncementAttachmentSchema.parse(
                  (await uploadPlatformAnnouncementMedia({ file }, { signal }))
                    .data
                )
            : undefined
        }
        onSave={async (value) => {
          const fields = {
            title: value.title,
            type: value.type,
            content: AnnouncementRichTextDocumentSchema.parse(value.content),
            attachments: value.attachments.map(({ fileId, versionId }) => ({
              fileId,
              versionId,
            })),
            audience: detail?.audience ?? "platform",
            organizationIds: detail?.organizationIds ?? [],
          }
          try {
            if (detail)
              AnnouncementDetailSchema.parse(
                (
                  await updatePlatformAnnouncement(
                    detail.id,
                    UpdateAnnouncementSchema.parse({
                      ...fields,
                      expectedVersion: detail.version,
                    })
                  )
                ).data
              )
            else
              AnnouncementDetailSchema.parse(
                (
                  await createPlatformAnnouncement(
                    CreateAnnouncementSchema.parse(fields)
                  )
                ).data
              )
            await client.invalidateQueries({
              queryKey: platformAnnouncementKeys.manage(user.id),
            })
            onBack()
          } catch (error) {
            void rejectAccess(error)
            throw error
          }
        }}
        onBack={onBack}
      />
      {picker.dialog}
    </>
  )
}
