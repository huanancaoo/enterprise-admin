import { useTranslation } from "react-i18next"
import { useState, type ReactNode } from "react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { LoaderCircle } from "lucide-react"
import { Button } from "../components/button"
import { type AuthenticatedSession } from "./authenticated-session"
import { AuthClientContext } from "./auth-client-context"
import type { WorkspaceAuthClient } from "./client"

export function AuthGate({
  client,
  restoreTitle,
  children,
}: {
  client: WorkspaceAuthClient
  restoreTitle: string
  children: (input: {
    user: AuthenticatedSession["user"] | null
    queryClient: QueryClient
  }) => ReactNode
}) {
  const { t } = useTranslation(["auth", "common"])
  const session = client.useSession()
  // Better Auth 在匿名 refetch（含注册成功）会把 isPending 设回 true；不能卸载入口，否则查收邮件等本地状态会丢。
  const [sessionSettled, setSessionSettled] = useState(false)
  if (!session.isPending && !sessionSettled) setSessionSettled(true)

  const user = session.data?.user ?? null
  const userId = user?.id ?? "anonymous"
  const [queryUserId, setQueryUserId] = useState(userId)
  const [queryClient, setQueryClient] = useState(() => new QueryClient())
  // 每个账号使用独立 QueryClient；登出或换账号后不复用旧组织缓存。
  if (queryUserId !== userId) {
    setQueryUserId(userId)
    setQueryClient(new QueryClient())
  }

  if (session.isPending && !sessionSettled) {
    return (
      <main
        className="flex min-h-svh items-center justify-center gap-2 p-8 text-sm text-muted-foreground"
        role="status"
      >
        <LoaderCircle
          className="size-4 animate-spin motion-reduce:animate-none"
          aria-hidden="true"
        />
        {t("auth:restoring")}
      </main>
    )
  }
  if (session.error) {
    return (
      <main className="mx-auto my-12 w-[calc(100%-3rem)] max-w-md space-y-4 rounded-xl border bg-card p-6 sm:p-8">
        <h1 className="font-heading text-2xl font-semibold tracking-tight">
          {restoreTitle}
        </h1>
        <p
          role="alert"
          className="text-sm leading-relaxed text-muted-foreground"
        >
          {t("auth:restoreFailed")}
        </p>
        <Button onClick={() => void session.refetch()}>
          {t("common:retry")}
        </Button>
      </main>
    )
  }

  return (
    <AuthClientContext.Provider value={client}>
      <QueryClientProvider client={queryClient}>
        {children({ user, queryClient })}
      </QueryClientProvider>
    </AuthClientContext.Provider>
  )
}
