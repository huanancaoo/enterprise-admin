import { useContext, useEffect } from "react"
import { I18nContext } from "react-i18next"
import { useQuery } from "@tanstack/react-query"
import { useAuthenticatedSession } from "@tenaro/ui/auth"
import {
  getMyPreferencesOptions,
  getOrganizationAccessOptions,
} from "@tenaro/api-client"
import { getOrganizationLocale } from "@/features/organization/runtime/organization-locale"

export function useOrganizationLocale(
  organizationId: string | null | undefined
) {
  // 继承状态属于 Provider 的稳定实例；翻译 hook 的视图对象会随语言变化。
  const { i18n } = useContext(I18nContext)
  const session = useAuthenticatedSession()!
  const locale = getOrganizationLocale(i18n, session.user.id)
  const access = useQuery({
    ...getOrganizationAccessOptions(organizationId ?? ""),
    enabled: Boolean(organizationId),
  })
  const preferences = useQuery({
    ...getMyPreferencesOptions(session.user.id),
    enabled: organizationId === null,
  })
  // undefined 表示组织事实尚未读回，null 才表示已确认没有组织。
  const inheritedLocale = organizationId
    ? access.data?.data.effectiveLocale
    : organizationId === null &&
        preferences.isSuccess &&
        !preferences.isFetching
      ? preferences.data.data.effectiveLocale
      : undefined
  useEffect(() => {
    if (organizationId !== undefined && inheritedLocale)
      locale.inherit(organizationId, inheritedLocale)
  }, [inheritedLocale, locale, organizationId])

  return {
    access,
    onLocaleSelect: () => locale.selectManually(organizationId ?? null),
    selectOrganization: (nextId: string, select: () => Promise<boolean>) =>
      locale.switchOrganization(organizationId, nextId, select),
  }
}
