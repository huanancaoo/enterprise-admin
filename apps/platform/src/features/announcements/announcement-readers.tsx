import { AdminPage } from "@tenaro/ui/layout"
import { useMemo } from "react"
import { useTranslation } from "react-i18next"
import type { z } from "zod"
import type { AnnouncementReadersPageSchema } from "@tenaro/contracts/platform-announcements"
import {
  DataTable,
  createDataTableColumnHelper,
  type DataTableStatus,
} from "@tenaro/ui/data-table"
import { createFormatter } from "@tenaro/i18n"
import { useUiLocale } from "@tenaro/i18n/react"
import { Button } from "@tenaro/ui/components/button"

type Reader = z.infer<typeof AnnouncementReadersPageSchema>["items"][number]
const helper = createDataTableColumnHelper<Reader>()
export function AnnouncementReaders({
  title,
  items,
  total,
  page,
  pageSize,
  onPageChange,
  onBack,
  status,
  error,
  onRetry,
}: {
  title: string
  items: Reader[]
  total: number
  page: number
  pageSize: number
  onPageChange: (page: number, pageSize: number) => void
  onBack: () => void
  status: DataTableStatus
  error?: string
  onRetry: () => void
}) {
  const { t } = useTranslation("announcements")
  const locale = useUiLocale()
  const columns = useMemo(
    () =>
      helper.columns([
        helper.accessor("name", {
          header: t("reader"),
          cell: ({ row, getValue }) => (
            <div className="min-w-0">
              <p className="truncate font-medium">{getValue() ?? "—"}</p>
              <bdi className="text-xs text-muted-foreground">
                {row.original.maskedEmail}
              </bdi>
            </div>
          ),
          size: 320,
          meta: { label: t("reader") },
        }),
        helper.accessor("readAt", {
          header: t("readAt"),
          cell: ({ getValue }) =>
            createFormatter(locale).dateTime(new Date(getValue()), "UTC"),
          size: 200,
          meta: { label: t("readAt") },
        }),
      ]),
    [locale, t]
  )
  const pagination = { pageIndex: page - 1, pageSize }
  return (
    <AdminPage
      title={t("readers")}
      description={title}
      back={
        <Button size="sm" variant="ghost" onClick={onBack}>
          {t("back")}
        </Button>
      }
    >
      <DataTable
        columns={columns}
        data={items}
        rowCount={total}
        getRowId={(item) => item.userId}
        status={status}
        error={error}
        onRetry={onRetry}
        empty={{ title: t("noReaders") }}
        manualPagination
        enableSorting={false}
        enableRowSelection={false}
        showSearch={false}
        state={{ pagination }}
        onPaginationChange={(updater) => {
          const next =
            typeof updater === "function" ? updater(pagination) : updater
          onPageChange(
            next.pageSize === pageSize ? next.pageIndex + 1 : 1,
            next.pageSize
          )
        }}
      />
    </AdminPage>
  )
}
