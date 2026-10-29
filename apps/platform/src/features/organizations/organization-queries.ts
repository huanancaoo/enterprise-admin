import { useQueryClient } from "@tanstack/react-query"
import { useAuthenticatedSession } from "@workspace/admin/auth"
import {
  dropOrganizationQueries,
  getPlatformOrganization,
  listPlatformOrganizations,
} from "@workspace/api-client"
import {
  PlatformOrganizationDetailSchema,
  PlatformOrganizationPageSchema,
  type PlatformOrganizationQuery,
  type PlatformOrganizationPage,
} from "@workspace/contracts/platform"

function organizationReadScope(actorId: string) {
  return ["platform", actorId, "organizations"] as const
}

export function platformOrganizationQueries(actorId: string) {
  const scope = organizationReadScope(actorId)
  return {
    page: (search: PlatformOrganizationQuery) => ({
      queryKey: [...scope, "page", search] as const,
      queryFn: async ({ signal }: { signal: AbortSignal }) =>
        PlatformOrganizationPageSchema.parse(
          (await listPlatformOrganizations(search, { signal })).data
        ),
      retry: false,
    }),
    directory: (search: Pick<PlatformOrganizationQuery, "q" | "pageSize">) => ({
      queryKey: [...scope, "directory", search] as const,
      initialPageParam: 1,
      queryFn: async ({
        signal,
        pageParam,
      }: {
        signal: AbortSignal
        pageParam: number
      }) =>
        PlatformOrganizationPageSchema.parse(
          (
            await listPlatformOrganizations(
              {
                ...search,
                page: pageParam,
                sortBy: "createdAt",
                sortOrder: "desc",
              },
              { signal }
            )
          ).data
        ),
      getNextPageParam: (lastPage: PlatformOrganizationPage) =>
        lastPage.page * lastPage.pageSize < lastPage.total
          ? lastPage.page + 1
          : undefined,
      retry: false,
    }),
    // 页面、已选标签与精确 ID 查找读取同一事实；请求随最后一个观察者离开而取消。
    detail: (organizationId: string) => ({
      queryKey: [...scope, "detail", organizationId] as const,
      queryFn: async ({ signal }: { signal: AbortSignal }) =>
        PlatformOrganizationDetailSchema.parse(
          (await getPlatformOrganization(organizationId, { signal })).data
        ),
      retry: false,
    }),
  }
}

export function usePlatformOrganizationChanges() {
  const session = useAuthenticatedSession()!
  const queryClient = useQueryClient()
  const scope = organizationReadScope(session.user.id)

  async function refresh() {
    await queryClient.cancelQueries({ queryKey: scope })
    await queryClient.invalidateQueries({ queryKey: scope })
  }

  return {
    refresh,
    committed: (organizationId: string) => {
      // 组织状态变更使该组织的授权及内容读取失效；平台其余事实不受此次发布影响。
      dropOrganizationQueries(queryClient, organizationId)
      return refresh()
    },
  }
}
