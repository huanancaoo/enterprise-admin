import { isPlatformTaskActive as active } from "./task-utils"
import { usePlatformTaskMessages } from "./task-messages"

import { useEffect, useRef, useState } from "react"

import { useRouteContext } from "@tanstack/react-router"

import { useQuery } from "@tanstack/react-query"

import { useTranslation } from "react-i18next"

import { useAuthenticatedSession } from "@tenaro/ui/auth"

import { ErrorState, LoadingState } from "@tenaro/ui/feedback"

import { getPlatformTask, getPlatformTaskResult } from "@tenaro/api-client"

import { PlatformTaskSchema } from "@tenaro/contracts/platform-tasks"

import { DataTable, createDataTableColumnHelper } from "@tenaro/ui/data-table"

import { Button } from "@tenaro/ui/components/button"

import { Badge } from "@tenaro/ui/components/badge"

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@tenaro/ui/components/dialog"

import { usePlatformAccessFailure } from "../../lib/use-platform-access-failure"

import { platformTaskKeys, savePlatformDownload } from "./task-utils"

export function PlatformTaskDetails({
  taskId,
  onClose,
}: {
  taskId: string
  onClose: () => void
}) {
  const { t } = useTranslation(["platformTasks", "common"])
  const user = useAuthenticatedSession()!.user
  const { platformAccess } = useRouteContext({ from: "/platform" })
  const messages = usePlatformTaskMessages()
  const [downloadError, setDownloadError] = useState<string | null>(null)
  const [downloading, setDownloading] = useState(false)
  const downloadController = useRef<AbortController | null>(null)
  useEffect(() => () => downloadController.current?.abort(), [])
  const query = useQuery({
    queryKey: [...platformTaskKeys.scope(user.id), "detail", taskId],
    queryFn: async ({ signal }) =>
      PlatformTaskSchema.parse(
        (await getPlatformTask(taskId, { signal })).data
      ),
    retry: false,
    refetchInterval: (query) =>
      query.state.error
        ? false
        : query.state.data && active(query.state.data.status)
          ? 1500
          : false,
  })
  const rejectAccess = usePlatformAccessFailure(query.error)
  const item = query.data
  const states = {
    pending: t("pending"),
    queued: t("queued"),
    running: t("running"),
    completed: t("completed"),
    failed: t("failed"),
    rejected: t("rejected"),
  }
  const result = item?.result
  const issueColumns = createDataTableColumnHelper<{
    rowNumber: number
    code: string
  }>()
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{t("details")}</DialogTitle>
          <DialogDescription className="break-all">{taskId}</DialogDescription>
        </DialogHeader>
        {query.isPending ? (
          <LoadingState />
        ) : query.isError ? (
          <ErrorState
            message={query.error.message}
            onRetry={() => void query.refetch()}
          />
        ) : (
          item && (
            <div className="space-y-4">
              <Badge variant="secondary">{states[item.status]}</Badge>
              {item.errorCode && (
                <p
                  role="alert"
                  className="text-sm break-words text-destructive"
                >
                  <span>{messages[item.errorCode]}</span>
                  <code className="ms-2 text-xs">{item.errorCode}</code>
                </p>
              )}
              {result && (
                <>
                  <dl className="grid grid-cols-2 gap-3 rounded-lg border p-3 text-sm sm:grid-cols-3">
                    {(
                      [
                        ["total", result.total],
                        ["created", result.created],
                        ["updated", result.updated],
                        ["granted", result.granted],
                        ["skipped", result.skipped],
                        ["failed", result.failed],
                      ] as const
                    ).map(([label, value]) => (
                      <div key={label}>
                        <dt className="text-muted-foreground">{t(label)}</dt>
                        <dd className="font-medium tabular-nums">{value}</dd>
                      </div>
                    ))}
                  </dl>
                  {result.issues.length > 0 && (
                    <section className="space-y-2">
                      <h2 className="text-sm font-semibold">{t("report")}</h2>
                      <DataTable
                        columns={issueColumns.columns([
                          issueColumns.accessor("rowNumber", {
                            header: t("row"),
                            size: 80,
                          }),
                          issueColumns.accessor("code", {
                            header: t("message"),
                            cell: ({ getValue }) => (
                              <span className="break-words whitespace-normal">
                                <span>{messages[getValue()]}</span>
                                <code className="ms-2 text-xs">
                                  {getValue()}
                                </code>
                              </span>
                            ),
                            size: 380,
                          }),
                        ])}
                        data={result.issues}
                        getRowId={(issue) => `${issue.rowNumber}:${issue.code}`}
                        showSearch={false}
                        enableSorting={false}
                        enableRowSelection={false}
                      />
                    </section>
                  )}
                </>
              )}
              {item.resultAvailable &&
                platformAccess.permissions.includes(
                  "platform.task:download"
                ) && (
                  <Button
                    size="sm"
                    disabled={downloading}
                    onClick={() => {
                      setDownloadError(null)
                      setDownloading(true)
                      const controller = new AbortController()
                      downloadController.current = controller
                      void getPlatformTaskResult(taskId, {
                        signal: controller.signal,
                      })
                        .then((reply) => {
                          controller.signal.throwIfAborted()
                          savePlatformDownload(
                            reply.data,
                            `platform-task-${taskId}.xlsx`
                          )
                        })
                        .catch((error: unknown) => {
                          if (controller.signal.aborted) return
                          void rejectAccess(error)
                          setDownloadError(
                            error instanceof Error
                              ? error.message
                              : t("common:operationFailed")
                          )
                        })
                        .finally(() => {
                          if (!controller.signal.aborted) setDownloading(false)
                        })
                    }}
                  >
                    {t("download")}
                  </Button>
                )}
              {downloadError && (
                <p role="alert" className="text-sm text-destructive">
                  {downloadError}
                </p>
              )}
            </div>
          )
        )}
      </DialogContent>
    </Dialog>
  )
}
