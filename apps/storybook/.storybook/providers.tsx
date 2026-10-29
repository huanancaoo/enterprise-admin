import { useState, type ReactNode } from "react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import type { SupportedLocale } from "@tenaro/i18n"
import { createUiI18n } from "@tenaro/i18n/ui"
import { UiI18nProvider } from "@tenaro/i18n/react"
import { bindWorkspaceRequestLocale } from "@tenaro/admin/auth"
import { AdminDirectionProvider, ThemeProvider } from "@tenaro/admin"

export function StoryProviders({
  locale,
  children,
}: {
  locale: SupportedLocale
  children: ReactNode
}) {
  const [instance] = useState(() => {
    const created = createUiI18n(locale)
    bindWorkspaceRequestLocale(created)
    return created
  })
  // 以 Story ID 隔离生命周期，切换场景后必须重新经过 MSW。
  const [queryClient] = useState(
    () => new QueryClient({ defaultOptions: { queries: { retry: false } } })
  )
  return (
    <UiI18nProvider instance={instance}>
      <AdminDirectionProvider>
        <ThemeProvider>
          <QueryClientProvider client={queryClient}>
            {children}
          </QueryClientProvider>
        </ThemeProvider>
      </AdminDirectionProvider>
    </UiI18nProvider>
  )
}
