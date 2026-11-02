import { useState } from "react"
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Link,
  RouterProvider,
} from "@tanstack/react-router"
import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, userEvent, waitFor, within } from "storybook/test"
import { AuthenticatedSessionProvider } from "@tenaro/ui/auth"
import {
  createAuthenticatedSessionHandler,
  createTenantDashboardScenario,
  organizations,
  taskCenterUser,
} from "@tenaro/mocks"
import { authClient } from "../../lib/auth-client"
import { DashboardRoute } from "./dashboard-page"

function DashboardStory() {
  const [router] = useState(() => {
    const root = createRootRoute()
    // 固定标签只用于驱动 Story 中的真实路由切换。
    // i18next-instrument-ignore
    const dashboard = createRoute({
      getParentRoute: () => root,
      path: "/app/dashboard/$organizationId",
      component: () => (
        <main>
          <Link
            to="/app/dashboard/$organizationId"
            params={{ organizationId: organizations[1].id }}
          >
            Switch organization
          </Link>
          <DashboardRoute />
        </main>
      ),
    })
    return createRouter({
      routeTree: root.addChildren([dashboard]),
      history: createMemoryHistory({
        initialEntries: [`/app/dashboard/${organizations[0].id}`],
      }),
    })
  })
  return (
    <AuthenticatedSessionProvider client={authClient} user={taskCenterUser}>
      <RouterProvider router={router} />
    </AuthenticatedSessionProvider>
  )
}

const scenario = createTenantDashboardScenario()
const session = createAuthenticatedSessionHandler(taskCenterUser)
const handlers = [session, ...scenario.handlers]

const meta = {
  title: "Admin/Dashboard",
  component: DashboardStory,
  globals: { locale: "en-US" },
  beforeEach: scenario.reset,
  parameters: { msw: { handlers: { dashboard: handlers } } },
} satisfies Meta<typeof DashboardStory>
export default meta
type Story = StoryObj<typeof meta>

export const CountsAndShortcuts: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    for (const [name, count, target] of [
      ["Projects", "26", "/app/projects/"],
      ["Organization members", "3", "/app/members/"],
      ["Task center", "9", "/app/tasks/"],
    ]) {
      const card = within(await canvas.findByRole("region", { name }))
      await waitFor(async () =>
        expect(await card.findByRole("status", { name: count })).toBeVisible()
      )
      await expect(card.getByRole("link")).toHaveAttribute(
        "href",
        expect.stringContaining(target + organizations[0].id)
      )
    }
    await waitFor(() =>
      expect(canvas.getByText("All organization tasks")).toBeVisible()
    )
  },
}

export const OrganizationSwitch: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await within(
      await canvas.findByRole("region", { name: "Projects" })
    ).findByRole("status", { name: "26" })
    await userEvent.click(
      canvas.getByRole("link", { name: "Switch organization" })
    )
    const projects = within(
      await canvas.findByRole("region", { name: "Projects" })
    )
    await waitFor(async () =>
      expect(await projects.findByRole("status", { name: "0" })).toBeVisible()
    )
    expect(projects.queryByText("26")).toBeNull()
    await expect(projects.getByRole("link")).toHaveAttribute(
      "href",
      `/app/projects/${organizations[1].id}`
    )
  },
}

export const AuthorizationChange: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await canvas.findByText("All organization tasks")
    await within(
      await canvas.findByRole("region", { name: "Task center" })
    ).findByRole("status", { name: "9" })
    scenario.downgrade()
    await userEvent.click(
      canvas.getByRole("button", { name: "Refresh overview" })
    )
    await waitFor(async () =>
      expect(await canvas.findByText("My tasks")).toBeVisible()
    )
    const tasks = within(
      await canvas.findByRole("region", { name: "Task center" })
    )
    await waitFor(async () =>
      expect(await tasks.findByRole("status", { name: "1" })).toBeVisible()
    )
    expect(tasks.queryByText("9")).toBeNull()
  },
}

const deniedScenario = createTenantDashboardScenario("forbidden")
export const PermissionDenied: Story = {
  parameters: {
    msw: { handlers: { dashboard: [session, ...deniedScenario.handlers] } },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const projects = within(
      await canvas.findByRole("region", { name: "Projects" })
    )
    await waitFor(async () =>
      expect(await projects.findByText("Access denied")).toBeVisible()
    )
    expect(projects.queryByText("0")).toBeNull()
    await waitFor(async () =>
      expect(
        await within(
          await canvas.findByRole("region", { name: "Organization members" })
        ).findByRole("status", { name: "3" })
      ).toBeVisible()
    )
  },
}

const loadingScenario = createTenantDashboardScenario("loading")
export const Loading: Story = {
  parameters: {
    msw: { handlers: { dashboard: [session, ...loadingScenario.handlers] } },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const projects = within(
      await canvas.findByRole("region", { name: "Projects" })
    )
    await waitFor(async () =>
      expect(await projects.findByRole("status")).toBeVisible()
    )
    expect(projects.queryByText("0")).toBeNull()
  },
}

export const Arabic: Story = { globals: { locale: "ar" } }

const emptyScenario = createTenantDashboardScenario("empty")
export const Empty: Story = {
  parameters: {
    msw: { handlers: { dashboard: [session, ...emptyScenario.handlers] } },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await waitFor(async () =>
      expect(
        await within(
          await canvas.findByRole("region", { name: "Projects" })
        ).findByRole("status", { name: "0" })
      ).toBeVisible()
    )
    await waitFor(async () =>
      expect(
        await canvas.findByText("Your projects will appear here once created.")
      ).toBeVisible()
    )
    expect(canvasElement.textContent).not.toContain("NaN")
  },
}
