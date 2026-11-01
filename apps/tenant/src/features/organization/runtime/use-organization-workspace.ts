import { authClient } from "@/lib/auth-client"
import {
  dropOrganizationQueries,
  getWorkspaceOrganizationsOptions,
} from "@tenaro/api-client"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { useAuthAction, useAuthenticatedSession } from "@tenaro/ui/auth"
import { useContext, useEffect, useRef } from "react"
import { I18nContext } from "react-i18next"
import { getOrganizationLocale } from "@/features/organization/runtime/organization-locale"

// QueryClient 由 AuthGate 按账号隔离；此 Key 仅持有当前账号的组织事实。
const workspaceQuery = getWorkspaceOrganizationsOptions()

export function useOrganizationWorkspace() {
  const { i18n } = useContext(I18nContext)
  const session = useAuthenticatedSession()!
  const locale = getOrganizationLocale(i18n, session.user.id)
  const workspace = useQuery(workspaceQuery)
  const queryClient = useQueryClient()
  const action = useAuthAction()

  function run(write: Parameters<typeof action.run>[0]) {
    return action.run(async () => {
      const result = await write()
      // 写入成功后读回组织事实；整个读回过程仍属于本次动作的忙碌期。
      // 刷新失败由 workspace 的查询错误展示，不能把已成功的写入当作失败重提。
      if (!result.error) await queryClient.invalidateQueries(workspaceQuery)
      return result
    })
  }

  return {
    workspace,
    pending: action.pending || workspace.isFetching,
    error: action.error,
    createOrganization: async (input: { name: string; slug: string }) => {
      let organizationId: string | undefined
      const ok = await run(async () => {
        const result = await locale.createOrganization(() =>
          authClient.organization.create({
            name: input.name.trim(),
            slug: input.slug.trim(),
            keepCurrentActiveOrganization: false,
          })
        )
        if (!result.error) {
          organizationId = result.data.id
          // 原生写入已切换 Session 的 activeOrganization，目录刷新不能继续保留旧身份事实。
          queryClient.setQueryData(
            ["auth", "active-organization"],
            organizationId
          )
        }
        return result
      })
      return ok ? organizationId : undefined
    },
    selectOrganization: (organizationId: string) =>
      run(async () => {
        const result = await authClient.organization.setActive({
          organizationId,
        })
        if (!result.error)
          queryClient.setQueryData(
            ["auth", "active-organization"],
            organizationId
          )
        return result
      }),
  }
}

export function useDropStaleOrganizationQueries(
  organizationId: string | undefined
) {
  const queryClient = useQueryClient()
  const previousId = useRef(organizationId)
  useEffect(() => {
    const previous = previousId.current
    if (previous && previous !== organizationId)
      dropOrganizationQueries(queryClient, previous)
    previousId.current = organizationId
  }, [organizationId, queryClient])
}
