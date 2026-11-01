import {
  useLocation,
  useNavigate,
  useParams,
  useSearch,
} from "@tanstack/react-router"
import { getOrganizationLocation } from "@/features/organization/runtime/organization-location"
import type { useOrganizationLocale } from "./use-organization-locale"
import type { useOrganizationWorkspace } from "./use-organization-workspace"

export function useOrganizationNavigation(
  workspace: ReturnType<typeof useOrganizationWorkspace>,
  locale: ReturnType<typeof useOrganizationLocale>
) {
  const pathname = useLocation({ select: (location) => location.pathname })
  const params = useParams({ strict: false })
  const search = useSearch({ strict: false })
  const navigate = useNavigate()
  const location = getOrganizationLocation({ pathname, params, search })

  return {
    ...location,
    async selectOrganization(organizationId: string) {
      const target = workspace.workspace.data?.find(
        (item) => item.id === organizationId
      )
      const selected = await locale.selectOrganization(organizationId, () =>
        target?.status === "ACTIVE"
          ? workspace.selectOrganization(organizationId)
          : Promise.resolve(false)
      )
      // 原生会话写入及目录刷新成功后再换路由；不可用组织仍可直接进入拒绝页面。
      if (target?.status === "ACTIVE" && !selected) return
      await navigate(location.switchTarget(organizationId))
    },
    createOrganization: workspace.createOrganization,
    onCreated(organizationId: string) {
      void navigate(location.createdTarget(organizationId))
    },
  }
}
