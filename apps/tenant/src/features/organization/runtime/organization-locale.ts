import type { SupportedLocale } from "@tenaro/i18n"

type LocaleRuntime = {
  readonly resolvedLanguage?: string
  changeLanguage: (locale: SupportedLocale) => Promise<unknown>
}

function createOrganizationLocale(runtime: LocaleRuntime) {
  let inherited:
    | {
        organizationId: string | null
        locale: SupportedLocale
      }
    | undefined
  let pendingOrganizationId: string | undefined
  let manualSelectionPending = false

  return {
    inherit(organizationId: string | null, locale: SupportedLocale) {
      const preserve =
        pendingOrganizationId === organizationId || manualSelectionPending
      manualSelectionPending = false
      if (preserve) pendingOrganizationId = undefined
      if (
        inherited?.organizationId === organizationId &&
        inherited.locale === locale
      )
        return
      inherited = { organizationId, locale }
      if (!preserve && runtime.resolvedLanguage !== locale)
        void runtime.changeLanguage(locale)
    },

    selectManually(organizationId: string | null) {
      if (inherited?.organizationId === organizationId) return
      // 首次继承尚未到达时，只登记其基线，不覆盖用户已经选定的界面语言。
      manualSelectionPending = true
    },

    async switchOrganization(
      currentOrganizationId: string | null | undefined,
      organizationId: string,
      select: () => Promise<boolean>
    ) {
      if (organizationId !== currentOrganizationId)
        pendingOrganizationId = organizationId
      let selected = false
      try {
        selected = await select()
        return selected
      } finally {
        // 只有成功切换才将保护留给新组织的继承结果；失败不能污染后续直接进入。
        if (!selected && pendingOrganizationId === organizationId)
          pendingOrganizationId = undefined
      }
    },

    async createOrganization<
      Result extends { data: { id: string } | null; error: unknown },
    >(create: () => Promise<Result>) {
      const result = await create()
      // 调用方发布新组织事实前先登记保护，不能等目录读回后才处理已到达的继承结果。
      if (!result.error && result.data) pendingOrganizationId = result.data.id
      return result
    },
  }
}

const runtimeLocales = new WeakMap<
  LocaleRuntime,
  { userId: string; locale: ReturnType<typeof createOrganizationLocale> }
>()

export function getOrganizationLocale(runtime: LocaleRuntime, userId: string) {
  let current = runtimeLocales.get(runtime)
  if (current?.userId !== userId) {
    // 同用户的路由切换延续基线；换用户重新开始，旧异步动作仍只影响旧实例。
    current = { userId, locale: createOrganizationLocale(runtime) }
    runtimeLocales.set(runtime, current)
  }
  return current.locale
}
