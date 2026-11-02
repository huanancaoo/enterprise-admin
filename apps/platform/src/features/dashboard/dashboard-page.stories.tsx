import { useState } from "react"
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router"
import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, userEvent, waitFor, within } from "storybook/test"
import { AuthenticatedSessionProvider } from "@tenaro/ui/auth"
import {
  createAuthenticatedSessionHandler,
  createPlatformAccessFixture,
  createPlatformDashboardScenario,
  platformOrganizationActor,
} from "@tenaro/mocks"
import { authClient } from "../../lib/auth-client"
import { PlatformDashboardPage } from "./dashboard-page"

const scenario = createPlatformDashboardScenario()
const permissions = [
  "platform.organization:read",
  "platform.user:read",
  "platform.task:read",
]
function DashboardStory({ allowed = permissions }: { allowed?: string[] }) {
  const [router] = useState(() => {
    const root = createRootRoute()
    const platform = createRoute({
      getParentRoute: () => root,
      path: "/platform",
      beforeLoad: () => ({
        platformAccess: {
          ...createPlatformAccessFixture(platformOrganizationActor.id),
          permissions: allowed,
        },
      }),
    })
    const dashboard = createRoute({
      getParentRoute: () => platform,
      path: "/",
      component: () => (
        <main>
          <PlatformDashboardPage />
        </main>
      ),
    })
    return createRouter({
      routeTree: root.addChildren([platform.addChildren([dashboard])]),
      history: createMemoryHistory({ initialEntries: ["/platform"] }),
    })
  })
  return (
    <AuthenticatedSessionProvider
      client={authClient}
      user={platformOrganizationActor}
    >
      <RouterProvider router={router} />
    </AuthenticatedSessionProvider>
  )
}

const session = createAuthenticatedSessionHandler(platformOrganizationActor)
const handlers = [session, ...scenario.handlers]
const meta = {
  title: "Platform/Dashboard",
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
      ["Organizations", "42", "/platform/organizations"],
      ["Global accounts", "71", "/platform/users"],
      ["My platform tasks", "8", "/platform/tasks"],
    ]) {
      const card = within(await canvas.findByRole("region", { name }))
      await waitFor(async () =>
        expect(await card.findByRole("status", { name: count })).toBeVisible()
      )
      await expect(card.getByRole("link")).toHaveAttribute(
        "href",
        expect.stringContaining(target)
      )
    }
    expect(scenario.reads).toContainEqual({
      resource: "organizations",
      pageSize: "5",
      status: null,
    })
    expect(scenario.reads).toContainEqual({
      resource: "users",
      pageSize: "3",
      status: null,
    })
    expect(scenario.reads).toContainEqual({
      resource: "tasks",
      pageSize: "5",
      status: null,
    })
    await waitFor(() =>
      expect(
        canvas.getByRole("button", { name: "Refresh overview" })
      ).toBeEnabled()
    )
    await userEvent.click(
      canvas.getByRole("button", { name: "Refresh overview" })
    )
    await waitFor(() => expect(scenario.reads).toHaveLength(14))
  },
}

export const PermissionFiltered: Story = {
  args: { allowed: ["platform.organization:read"] },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await within(
      await canvas.findByRole("region", { name: "Organizations" })
    ).findByRole("status", { name: "42" })
    expect(canvas.queryByRole("region", { name: "Global accounts" })).toBeNull()
    expect(
      canvas.queryByRole("region", { name: "My platform tasks" })
    ).toBeNull()
    await waitFor(() => expect(scenario.reads).toHaveLength(4))
    expect(
      scenario.reads.every((read) => read.resource === "organizations")
    ).toBe(true)
  },
}

export const NoReadableMetrics: Story = {
  args: { allowed: [] },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await waitFor(async () =>
      expect(
        await canvas.findByRole("heading", { name: "Overview", level: 1 })
      ).toBeVisible()
    )
    await waitFor(() =>
      expect(canvas.getByText("No overview available")).toBeVisible()
    )
    expect(scenario.reads).toHaveLength(0)
  },
}

const failedScenario = createPlatformDashboardScenario("unavailable")
export const PartialFailure: Story = {
  parameters: {
    msw: { handlers: { dashboard: [session, ...failedScenario.handlers] } },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await waitFor(async () =>
      expect(
        await within(
          await canvas.findByRole("region", { name: "Organizations" })
        ).findByText("Statistics unavailable")
      ).toBeVisible()
    )
    await waitFor(async () =>
      expect(
        await within(
          await canvas.findByRole("region", { name: "Global accounts" })
        ).findByRole("status", { name: "71" })
      ).toBeVisible()
    )
    expect(
      within(
        await canvas.findByRole("region", { name: "Organizations" })
      ).queryByText("0")
    ).toBeNull()
  },
}

const loadingScenario = createPlatformDashboardScenario("loading")
export const Loading: Story = {
  parameters: {
    msw: { handlers: { dashboard: [session, ...loadingScenario.handlers] } },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const card = within(
      await canvas.findByRole("region", { name: "Organizations" })
    )
    await waitFor(async () =>
      expect(await card.findByRole("status")).toBeVisible()
    )
    expect(card.queryByText("0")).toBeNull()
  },
}

export const Arabic: Story = { globals: { locale: "ar" } }

const emptyScenario = createPlatformDashboardScenario("empty")
export const Empty: Story = {
  parameters: {
    msw: { handlers: { dashboard: [session, ...emptyScenario.handlers] } },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await waitFor(async () =>
      expect(
        await within(
          await canvas.findByRole("region", { name: "Organizations" })
        ).findByRole("status", { name: "0" })
      ).toBeVisible()
    )
    await waitFor(async () =>
      expect(await canvas.findByText("No organizations yet.")).toBeVisible()
    )
    await waitFor(async () =>
      expect(await canvas.findByText("No task history yet.")).toBeVisible()
    )
    expect(canvasElement.textContent).not.toContain("NaN")
  },
}
