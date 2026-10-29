import type { ReactNode } from "react"
import type { Row, RowData, TableOptions } from "@tanstack/react-table"
import type { DataTableFeatures } from "../../hooks/use-data-table"
import type { EmptyStateContent } from "../empty-state"

export type DataTableStatus =
  "ready" | "loading" | "refreshing" | "error" | "forbidden"

export type DataTableOptions<TData extends RowData> = Omit<
  TableOptions<DataTableFeatures, TData>,
  "features" | "manualFiltering" | "getRowId"
>

export type DataTableProps<TData extends RowData> = DataTableOptions<TData> & {
  getRowId: NonNullable<TableOptions<DataTableFeatures, TData>["getRowId"]>
  className?: string
  showSearch?: boolean
  searchPlaceholder?: string
  searchMaxLength?: number
  /** 导入、导出等集合操作位于工具栏末端，与查询条件分组。 */
  toolbarActions?: ReactNode
  /** 常驻筛选条件放在搜索和列筛选之后。 */
  toolbarFilters?: ReactNode
  /** 按父节点加载的树列表由层级导航切换集合，不显示平面分页。 */
  showPagination?: boolean
  /** 同页多个表格需要各自命名分页导航，供读屏用户区分操作对象。 */
  paginationLabel?: string
  /** 行焦点等展示状态独立于批量勾选，不写入 rowSelection。 */
  rowClassName?: (row: Row<DataTableFeatures, TData>) => string | undefined
  status?: DataTableStatus
  error?: string
  onRetry?: () => void
  /** 批量操作由调用方执行；进行中冻结条件、选择和行操作，保持操作对象不变。 */
  isActionPending?: boolean
  /** 仅提供空集合文案；统一布局由表格负责，筛选无结果与越界空页分别呈现。 */
  empty?: EmptyStateContent
  renderExpandedRow?: (row: Row<DataTableFeatures, TData>) => ReactNode
  /** 本地数据为筛选后跨页选中行；manualPagination 时仅为当前页选中行。 */
  renderSelectionActions?: (rows: Row<DataTableFeatures, TData>[]) => ReactNode
} & (
    | { manualFiltering: true; onResetFilters: () => void }
    | { manualFiltering?: false; onResetFilters?: never }
  )
