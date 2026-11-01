import { type ReactNode } from "react"
import {
  AuthenticatedSessionContext,
  type AuthenticatedSession,
} from "./authenticated-session"
import type { WorkspaceAuthClient } from "./client"
import { useAuthAction } from "./use-auth-action"

export function AuthenticatedSessionProvider({
  client,
  user,
  children,
}: {
  client: WorkspaceAuthClient
  user: AuthenticatedSession["user"]
  children: ReactNode
}) {
  const action = useAuthAction()
  const nativeSession = client.useSession()
  return (
    <AuthenticatedSessionContext.Provider
      value={{
        user,
        signingOut: action.pending,
        signOutError: action.error,
        signOut: async () => {
          const current = nativeSession.data
          if (!current) return false
          const ok = await action.run(() =>
            client.multiSession.revoke({ sessionToken: current.session.token })
          )
          if (ok)
            await nativeSession.refetch({ query: { disableCookieCache: true } })
          return ok
        },
      }}
    >
      {children}
    </AuthenticatedSessionContext.Provider>
  )
}
