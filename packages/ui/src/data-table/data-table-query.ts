import { ApiClientError } from "@tenaro/api-client"
import type { DataTableStatus } from "./types"

export function getDataTableQueryStatus(query: {
  isError: boolean
  error: unknown
  isPending: boolean
  isFetching: boolean
}): DataTableStatus {
  if (query.isError)
    return query.error instanceof ApiClientError && query.error.status === 403
      ? "forbidden"
      : "error"
  if (query.isPending) return "loading"
  return query.isFetching ? "refreshing" : "ready"
}
