import type { PaginationState, Updater } from "@tanstack/react-table"
import { functionalUpdate } from "@tanstack/react-router"

export function getPaginationSearch(
  current: PaginationState,
  updater: Updater<PaginationState>
) {
  const next = functionalUpdate(updater, current)
  return {
    // 服务端页码从 1 开始；修改每页条数后重新从首页读取，避免沿用旧页边界。
    page: next.pageSize === current.pageSize ? next.pageIndex + 1 : 1,
    pageSize: next.pageSize,
  }
}
