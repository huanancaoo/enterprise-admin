import { http, HttpResponse } from "msw"

export function createAuthenticatedSessionHandler(
  user: { id: string; name: string; email: string; image?: string | null },
  activeOrganizationId?: string
) {
  return http.get("*/api/auth/get-session", () =>
    HttpResponse.json({
      user: {
        ...user,
        emailVerified: true,
        createdAt: "2026-10-01T00:00:00Z",
        updatedAt: "2026-10-01T00:00:00Z",
      },
      session: {
        id: `session-${user.id}`,
        token: `storybook-session-${user.id}`,
        userId: user.id,
        activeOrganizationId,
        expiresAt: "2099-01-01T00:00:00Z",
        createdAt: "2026-10-01T00:00:00Z",
        updatedAt: "2026-10-01T00:00:00Z",
      },
    })
  )
}
