import { useState } from "react"
import {
  createMemoryHistory,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router"
import type { Meta, StoryObj } from "@storybook/react-vite"
import { AuthGate, type WorkspaceRouterContext } from "@tenaro/ui/auth"
import { useUiLocale } from "@tenaro/i18n/react"
import { useTranslation } from "react-i18next"
import {
  createAuthenticatedSessionHandler,
  createEmptyPlatformAnnouncementInboxHandler,
  createPlatformDashboardScenario,
  createWorkspaceSessionHandlers,
  platformOrganizationActor,
} from "@tenaro/mocks"
import { router as applicationRouter } from "../../router"
import { authClient } from "../../lib/auth-client"

function WorkspaceRouter(context: WorkspaceRouterContext) {
  const [router] = useState(() =>
    createRouter({
      routeTree: applicationRouter.routeTree,
      history: createMemoryHistory({ initialEntries: ["/platform"] }),
      context,
    })
  )
  return <RouterProvider router={router} context={context} />
}
function DashboardWorkspace() {
  const locale = useUiLocale()
  const { t } = useTranslation("auth")
  return (
    <AuthGate client={authClient} restoreTitle={t("platformTitle")}>
      {({ user, queryClient }) => (
        <WorkspaceRouter
          user={user}
          queryClient={queryClient}
          locale={locale}
        />
      )}
    </AuthGate>
  )
}
const scenario = createPlatformDashboardScenario("success", "zh-CN")
const arabicScenario = createPlatformDashboardScenario("success", "ar")
const meta = {
  title: "Platform/Dashboard workspace",
  component: DashboardWorkspace,
  globals: { locale: "zh-CN" },
  parameters: {
    layout: "fullscreen",
    msw: {
      handlers: [
        createEmptyPlatformAnnouncementInboxHandler(),
        createAuthenticatedSessionHandler({
          ...platformOrganizationActor,
          name: "Alex Morgan",
        }),
        ...scenario.handlers,
        ...createWorkspaceSessionHandlers(),
      ],
    },
  },
} satisfies Meta<typeof DashboardWorkspace>
export default meta
type Story = StoryObj<typeof meta>
export const Default: Story = {}
export const Arabic: Story = {
  globals: { locale: "ar" },
  parameters: {
    msw: {
      handlers: [
        createEmptyPlatformAnnouncementInboxHandler(),
        createAuthenticatedSessionHandler({
          ...platformOrganizationActor,
          name: "Alex Morgan",
        }),
        ...arabicScenario.handlers,
        ...createWorkspaceSessionHandlers(),
      ],
    },
  },
}
