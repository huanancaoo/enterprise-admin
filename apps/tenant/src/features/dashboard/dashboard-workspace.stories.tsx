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
  createEmptyTenantAnnouncementInboxHandler,
  createTenantDashboardScenario,
  createWorkspaceSessionHandlers,
  organizations,
  taskCenterUser,
} from "@tenaro/mocks"
import { router as applicationRouter } from "../../router"
import { authClient } from "../../lib/auth-client"

function WorkspaceRouter(context: WorkspaceRouterContext) {
  const [router] = useState(() =>
    createRouter({
      routeTree: applicationRouter.routeTree,
      history: createMemoryHistory({
        initialEntries: [`/app/dashboard/${organizations[0].id}`],
      }),
      context,
    })
  )
  return <RouterProvider router={router} context={context} />
}
function DashboardWorkspace() {
  const locale = useUiLocale()
  const { t } = useTranslation("organization")
  return (
    <AuthGate client={authClient} restoreTitle={t("management")}>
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
const scenario = createTenantDashboardScenario("success", "zh-CN")
const arabicScenario = createTenantDashboardScenario("success", "ar")
const sessions = [
  createEmptyTenantAnnouncementInboxHandler(),
  createAuthenticatedSessionHandler({ ...taskCenterUser, name: "Alex Morgan" }),
]
const meta = {
  title: "Admin/Dashboard workspace",
  component: DashboardWorkspace,
  globals: { locale: "zh-CN" },
  parameters: {
    layout: "fullscreen",
    msw: {
      handlers: {
        dashboard: [
          ...sessions,
          ...scenario.handlers,
          ...createWorkspaceSessionHandlers(),
        ],
      },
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
      handlers: {
        dashboard: [
          ...sessions,
          ...arabicScenario.handlers,
          ...createWorkspaceSessionHandlers({
            organizationLocales: { [organizations[0].id]: "ar" },
          }),
        ],
      },
    },
  },
}
