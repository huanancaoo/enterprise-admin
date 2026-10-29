import { useTranslation } from "react-i18next"
import { Button } from "@workspace/ui/components/button"
import { EmptyState, type EmptyStateContent } from "../empty-state"
import { useDataTableContext } from "../../hooks/use-data-table"

export function DataTableEmpty({
  empty,
  hasFilters,
  onResetFilters,
}: {
  empty?: EmptyStateContent
  hasFilters: boolean
  onResetFilters: () => void
}) {
  const { t } = useTranslation("common")
  const table = useDataTableContext()
  if (table.getRowCount() > 0) {
    return (
      <EmptyState
        title={t("tableEmptyPage")}
        description={t("tableEmptyPageDescription")}
      >
        <Button variant="outline" onClick={() => table.setPageIndex(0)}>
          {t("tableFirstPage")}
        </Button>
      </EmptyState>
    )
  }
  const content = hasFilters
    ? { title: t("emptyTitle"), description: t("emptyDescription") }
    : (empty ?? {
        title: t("tableNoData"),
        description: t("tableNoDataDescription"),
      })
  return (
    <EmptyState {...content}>
      {hasFilters && (
        <Button variant="outline" onClick={onResetFilters}>
          {t("clearFilters")}
        </Button>
      )}
    </EmptyState>
  )
}
