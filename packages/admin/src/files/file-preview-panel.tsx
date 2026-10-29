import { useEffect, useRef, type ReactElement, type ReactNode } from "react"
import type { UseQueryResult } from "@tanstack/react-query"
import { useTranslation } from "react-i18next"
import { HistoryIcon, LinkIcon, XIcon } from "lucide-react"
import { createFormatter } from "@workspace/i18n"
import { useUiLocale } from "@workspace/i18n/react"
import { Button } from "@workspace/ui/components/button"
import {
  ErrorState,
  LoadingState,
  PermissionDeniedState,
} from "../components/page"
import { fileRequestIsDenied, fileRequestErrorMessage } from "./file-errors"
import { formatFileSize } from "./file-format"
import type { FileView, FolderView } from "./types"

export function FilePreviewPanel<TFile extends FileView>({
  entryId,
  fileName,
  entry,
  onClose,
  renderDownload,
  renderActions,
  renderPreview,
  renderDetailsLink,
}: {
  entryId: string
  fileName: string
  entry: Pick<
    UseQueryResult<TFile | FolderView>,
    "data" | "error" | "isError" | "refetch"
  >
  onClose: () => void
  // 查询、内容授权、写操作与路由仍由应用持有，公共面板不推导权限范围。
  renderDownload: (file: TFile) => ReactNode
  renderActions: (file: TFile) => ReactNode
  renderPreview: (file: TFile) => ReactNode
  renderDetailsLink: (
    versionId: string,
    hash: "file-versions" | "file-references"
  ) => ReactElement
}) {
  const { t } = useTranslation(["files", "common"])
  const locale = useUiLocale()
  const panel = useRef<HTMLElement>(null)
  useEffect(() => {
    // 窄屏预览排在列表后面，打开时将内容带入视口；关闭仍返回原文件入口。
    if (window.matchMedia("(max-width: 1023px)").matches)
      panel.current?.scrollIntoView({ block: "start" })
  }, [entryId])
  const file = entry.data?.kind === "file" ? entry.data : undefined
  return (
    <section
      ref={panel}
      role="region"
      aria-label={t("files:preview")}
      className="min-w-0 shrink-0 border-t bg-background p-5 lg:min-h-0 lg:w-72 lg:shrink-0 lg:overflow-y-auto lg:border-s lg:border-t-0 xl:w-80"
    >
      <div className="mb-5 flex items-start justify-between gap-3">
        <h2 className="min-w-0 text-base font-semibold wrap-anywhere">
          {entry.isError ? t("files:preview") : (file?.name ?? fileName)}
        </h2>
        <Button
          variant="ghost"
          size="icon-sm"
          className="-me-2 -mt-1 shrink-0"
          aria-label={t("common:close")}
          onClick={onClose}
        >
          <XIcon />
        </Button>
      </div>
      {fileRequestIsDenied(entry.error) ? (
        <PermissionDeniedState />
      ) : entry.isError ? (
        <ErrorState
          message={fileRequestErrorMessage(
            entry.error,
            t("common:operationFailed")
          )}
          onRetry={() => void entry.refetch()}
        />
      ) : !file ? (
        <div className="flex min-h-48 items-center justify-center rounded-lg bg-muted/40">
          <LoadingState />
        </div>
      ) : file.state !== "active" ? (
        <p className="text-sm text-muted-foreground">
          {t("files:trashedContentUnavailable")}
        </p>
      ) : (
        <div className="space-y-5">
          <div className="flex flex-wrap items-start gap-2">
            {renderDownload(file)}
            {renderActions(file)}
          </div>
          <div className="flex min-h-48 items-center justify-center rounded-lg bg-muted/40 p-4 [&_iframe]:h-[52vh] [&_img]:mx-auto [&_img]:max-h-[52vh] [&>div]:w-full">
            {renderPreview(file)}
          </div>
          <div className="space-y-1 text-xs leading-relaxed text-muted-foreground">
            <p
              className="wrap-anywhere"
              title={file.currentVersion.contentType}
            >
              {file.currentVersion.contentType} ·{" "}
              {formatFileSize(file.currentVersion.bytes, locale)}
            </p>
            <p className="flex flex-wrap gap-2">
              <span>{t("files:updatedAt")}</span>
              {createFormatter(locale).dateTime(
                new Date(file.updatedAt),
                "UTC"
              )}
            </p>
          </div>
          <div className="flex flex-wrap gap-4 border-t pt-4">
            <Button
              nativeButton={false}
              variant="link"
              className="h-auto p-0"
              render={renderDetailsLink(
                file.currentVersion.id,
                "file-versions"
              )}
            >
              <HistoryIcon />
              {t("files:versions")}
            </Button>
            <Button
              nativeButton={false}
              variant="link"
              className="h-auto p-0"
              render={renderDetailsLink(
                file.currentVersion.id,
                "file-references"
              )}
            >
              <LinkIcon />
              {t("files:referencesTitle")}
            </Button>
          </div>
        </div>
      )}
    </section>
  )
}
