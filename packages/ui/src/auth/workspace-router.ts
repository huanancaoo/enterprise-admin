import { QueryClient } from "@tanstack/react-query"
import type { SupportedLocale } from "@tenaro/i18n"
import type { AuthenticatedSession } from "./authenticated-session"

export type WorkspaceRouterContext = {
  user: AuthenticatedSession["user"] | null
  queryClient: QueryClient
  locale: SupportedLocale
}
