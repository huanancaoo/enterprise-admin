import { useQueryClient, type QueryKey } from "@tanstack/react-query"
import { useAuthenticatedSession } from "@workspace/admin/auth"
import { getPlatformUser, listPlatformUsers } from "@workspace/api-client"
import {
  PlatformUserDetailSchema,
  PlatformUsersPageSchema,
  type PlatformUserDetail,
  type PlatformUsersQuery,
  type PlatformUsersPage,
} from "@workspace/contracts/platform"
import type {
  PasswordLoginUnlockResult,
  PlatformUserMutationResult,
} from "@workspace/contracts/identity-management"
import { authClient } from "../../lib/auth-client"

function userReadScope(actorId: string) {
  return ["platform", actorId, "users"] as const
}

/** 所有普通用户投影共用身份范围；完整邮箱仍只由显式敏感读取获取。 */
export function platformUserQueries(actorId: string) {
  const scope = userReadScope(actorId)
  return {
    page: (search: PlatformUsersQuery) => ({
      queryKey: [...scope, "page", search] as const,
      queryFn: async ({ signal }: { signal: AbortSignal }) =>
        PlatformUsersPageSchema.parse(
          (await listPlatformUsers(search, { signal })).data
        ),
      retry: false,
    }),
    directory: (search: Pick<PlatformUsersQuery, "q" | "pageSize">) => ({
      queryKey: [...scope, "directory", search] as const,
      initialPageParam: 1,
      queryFn: async ({
        signal,
        pageParam,
      }: {
        signal: AbortSignal
        pageParam: number
      }) =>
        PlatformUsersPageSchema.parse(
          (await listPlatformUsers({ ...search, page: pageParam }, { signal }))
            .data
        ),
      getNextPageParam: (lastPage: PlatformUsersPage) =>
        lastPage.page * lastPage.pageSize < lastPage.total
          ? lastPage.page + 1
          : undefined,
      retry: false,
    }),
    detail: (userId: string) => ({
      queryKey: [...scope, "detail", userId] as const,
      queryFn: async ({ signal }: { signal: AbortSignal }) =>
        PlatformUserDetailSchema.parse(
          (await getPlatformUser(userId, { signal })).data
        ),
      retry: false,
    }),
  }
}

export function usePlatformUserChanges() {
  const session = useAuthenticatedSession()!
  const queryClient = useQueryClient()
  const nativeSession = authClient.useSession()
  const scope = userReadScope(session.user.id)
  const queries = platformUserQueries(session.user.id)

  function employeeReads(userId: string) {
    return [["employee", userId], ["employees"], ["role-employees"]].map(
      (key) => ["platform", session.user.id, ...key]
    )
  }

  function refreshOwnSession(userId: string) {
    if (userId === session.user.id)
      void nativeSession.refetch({ query: { disableCookieCache: true } })
  }

  async function publish(
    userId: string,
    update: (
      current: PlatformUserDetail | undefined
    ) => PlatformUserDetail | undefined,
    affectedReads: QueryKey[] = []
  ) {
    const scopes = [scope, ...affectedReads]
    // 用户与任职投影消费同一姓名事实；先取消它们的旧读取，避免迟到响应覆盖保存结果。
    await Promise.all(
      scopes.map((queryKey) => queryClient.cancelQueries({ queryKey }))
    )
    queryClient.setQueryData<PlatformUserDetail>(
      queries.detail(userId).queryKey,
      update
    )
    await Promise.all(
      scopes.map((queryKey) => queryClient.invalidateQueries({ queryKey }))
    )
  }

  return {
    created: async (user: PlatformUserDetail) =>
      publish(user.userId, () => user),
    updated: async (result: PlatformUserMutationResult) => {
      await publish(
        result.userId,
        (current) =>
          current
            ? {
                ...current,
                name: result.name,
                status: result.status,
                version: result.version,
              }
            : current,
        employeeReads(result.userId)
      )
      refreshOwnSession(result.userId)
    },
    renamed: async (result: Pick<PlatformUserDetail, "userId" | "name">) => {
      // 任职返回的是复合版本，不能将它写成用户版本；用户读取重新取得自己的版本。
      await publish(
        result.userId,
        (current) => (current ? { ...current, name: result.name } : current),
        employeeReads(result.userId)
      )
      refreshOwnSession(result.userId)
    },
    unlocked: async (result: PasswordLoginUnlockResult) => {
      // 员工和登录日志也展示同一密码锁事实，刷新范围不应由发起操作的页面决定。
      await publish(
        result.userId,
        (current) =>
          current ? { ...current, lockedUntil: result.lockedUntil } : current,
        [
          ["platform", session.user.id, "login-events"],
          ...employeeReads(result.userId),
        ]
      )
    },
  }
}
