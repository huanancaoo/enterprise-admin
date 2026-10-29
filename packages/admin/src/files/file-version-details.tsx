import { useRef, useState, type ComponentType } from "react"
import type { UseQueryResult } from "@tanstack/react-query"
import { useTranslation } from "react-i18next"
import type { FileVersions, FileVersionResponse } from "@tenaro/contracts"
import { createFormatter } from "@tenaro/i18n"
import { useUiLocale } from "@tenaro/i18n/react"
import { Badge } from "@tenaro/ui/components/badge"
import { Button } from "@tenaro/ui/components/button"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@tenaro/ui/components/table"
import {
  ErrorState,
  LoadingState,
  PermissionDeniedState,
} from "../components/page"
import { fileRequestErrorMessage, fileRequestIsDenied } from "./file-errors"
import { formatFileSize } from "./file-format"
import { FilePreviewSheet } from "./file-preview-sheet"
import type { FileView } from "./types"

type FileVersionDetailsProps<F extends FileView> = {
  file: F
  contentScopeKey: string
  versions: Pick<
    UseQueryResult<FileVersions, unknown>,
    "data" | "error" | "isError" | "refetch"
  >
  versionId: string | undefined
  onSelectVersion: (versionId: string) => void
  DownloadButton: ComponentType<{
    target: { file: F; version: FileVersionResponse }
  }>
  Preview: ComponentType<{
    target: { file: F; version: FileVersionResponse }
    contentScopeKey: string
  }>
}

export function FileVersionDetails<F extends FileView>({
  file,
  contentScopeKey,
  versions,
  versionId,
  onSelectVersion,
  DownloadButton,
  Preview,
}: FileVersionDetailsProps<F>) {
  const { t } = useTranslation(["files", "common"])
  const locale = useUiLocale()
  const formatter = createFormatter(locale)
  const [preview, setPreview] = useState(false)
  const previewTrigger = useRef<HTMLButtonElement>(null)

  if (fileRequestIsDenied(versions.error)) return <PermissionDeniedState />
  if (versions.isError)
    return (
      <ErrorState
        message={fileRequestErrorMessage(
          versions.error,
          t("common:operationFailed")
        )}
        onRetry={() => void versions.refetch()}
      />
    )
  if (!versions.data) return <LoadingState />

  // URL 固定版本优先；当前版本刷新不能改写用户正在查看的历史内容。
  const selectedId = versionId ?? file.currentVersion.id
  const selected = versions.data.items.find(
    (version) => version.id === selectedId
  )
  return (
    <div className="min-w-0 space-y-6">
      <section
        aria-label={t("files:content")}
        className="space-y-4 rounded-xl border bg-card p-4 shadow-sm sm:p-5"
      >
        <h2 className="font-semibold">{t("files:content")}</h2>
        {selected ? (
          <>
            <dl className="grid gap-3 text-sm sm:grid-cols-3">
              <div>
                <dt className="text-muted-foreground">{t("files:type")}</dt>
                <dd>{selected.contentType}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">{t("files:size")}</dt>
                <dd>{formatFileSize(selected.bytes, locale)}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">
                  {t("files:versionState")}
                </dt>
                <dd>
                  {selected.isCurrent
                    ? t("files:currentVersion")
                    : t("files:historicalVersion")}
                </dd>
              </div>
            </dl>
            <div className="flex flex-wrap items-start gap-3">
              <Button
                ref={previewTrigger}
                variant="outline"
                onClick={() => setPreview(true)}
              >
                {t("files:preview")}
              </Button>
              <DownloadButton
                key={selected.id}
                target={{ file, version: selected }}
              />
            </div>
            <FilePreviewSheet
              target={preview ? { file, version: selected } : null}
              contentScopeKey={contentScopeKey}
              returnFocus={() => previewTrigger.current}
              onClose={() => setPreview(false)}
              DownloadButton={DownloadButton}
              Preview={Preview}
            />
          </>
        ) : (
          <p role="alert" className="text-sm text-destructive">
            {t("files:versionUnavailable")}
          </p>
        )}
      </section>
      <section
        id="file-versions"
        aria-label={t("files:versions")}
        className="space-y-3"
      >
        <h2 className="font-semibold">{t("files:versions")}</h2>
        <div className="min-w-0 overflow-x-auto rounded-xl border bg-card shadow-sm">
          <Table className="min-w-[40rem]">
            <TableHeader className="bg-muted/40">
              <TableRow>
                <TableHead>{t("files:versionCreatedAt")}</TableHead>
                <TableHead>{t("files:type")}</TableHead>
                <TableHead>{t("files:size")}</TableHead>
                <TableHead>{t("files:versionState")}</TableHead>
                <TableHead>{t("files:expiresAt")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {versions.data.items.map((version) => (
                <TableRow
                  key={version.id}
                  data-state={
                    version.id === selectedId ? "selected" : undefined
                  }
                >
                  <TableCell>
                    <Button
                      variant="link"
                      className="h-auto p-0 text-start whitespace-nowrap"
                      aria-pressed={version.id === selectedId}
                      // 切换版本保留抽屉；正文 adapter 随选中版本重新读取内容。
                      onClick={() => onSelectVersion(version.id)}
                    >
                      {formatter.dateTime(new Date(version.createdAt), "UTC")}
                    </Button>
                  </TableCell>
                  <TableCell className="max-w-56 wrap-anywhere whitespace-normal">
                    {version.contentType}
                  </TableCell>
                  <TableCell>{formatFileSize(version.bytes, locale)}</TableCell>
                  <TableCell>
                    <Badge
                      variant={version.isCurrent ? "default" : "secondary"}
                    >
                      {version.isCurrent
                        ? t("files:currentVersion")
                        : t("files:historicalVersion")}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    {version.expiresAt
                      ? formatter.dateTime(new Date(version.expiresAt), "UTC")
                      : t("files:noExpiry")}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </section>
    </div>
  )
}
