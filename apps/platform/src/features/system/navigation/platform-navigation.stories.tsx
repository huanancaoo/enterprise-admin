import { useState } from "react"
import { useTranslation } from "react-i18next"
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
  useLocation,
} from "@tanstack/react-router"
import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, userEvent, waitFor, within } from "storybook/test"
import { createPlatformAccessFixture } from "@tenaro/mocks"
import { NavMain } from "@tenaro/ui/layout"
import {
  Sidebar,
  SidebarContent,
  SidebarProvider,
  SidebarTrigger,
} from "@tenaro/ui/components/sidebar"
import { platformPages } from "./platform-pages"
import { usePlatformNavigation } from "./use-platform-navigation"

function NavigationStory({
  permissions,
  initialPath,
}: {
  permissions: string[]
  initialPath: string
}) {
  const [router] = useState(() => {
    const root = createRootRoute()
    const platform = createRoute({
      getParentRoute: () => root,
      path: "/platform",
      beforeLoad: () => ({
        platformAccess: {
          ...createPlatformAccessFixture("navigation-user"),
          permissions,
        },
      }),
      component: NavigationView,
    })
    const page = createRoute({
      getParentRoute: () => platform,
      path: "$",
      validateSearch: (search) => search,
    })
    const home = createRoute({
      getParentRoute: () => platform,
      path: "/",
    })
    return createRouter({
      routeTree: root.addChildren([platform.addChildren([home, page])]),
      history: createMemoryHistory({ initialEntries: [initialPath] }),
    })
  })
  return <RouterProvider router={router} />
}

function NavigationView() {
  const { t } = useTranslation("common")
  const navigation = usePlatformNavigation()
  const { pathname, search } = useLocation()
  return (
    <SidebarProvider
      labels={{
        toggle: t("toggleSidebar"),
        mobileTitle: t("sidebar"),
        mobileDescription: t("sidebarDescription"),
      }}
    >
      <Sidebar collapsible="icon">
        <SidebarContent>
          <NavMain label={t("navigation")} items={navigation.items} />
        </SidebarContent>
      </Sidebar>
      <main className="w-full p-6">
        <SidebarTrigger />
        <h1>{navigation.section?.name ?? t("navigation")}</h1>
        <output aria-label={t("navigation")}>
          {JSON.stringify({ pathname, search })}
        </output>
      </main>
    </SidebarProvider>
  )
}
const meta = {
  title: "Platform/System/Navigation access",
  component: NavigationStory,
  globals: { locale: "zh-CN" },
  parameters: { layout: "fullscreen", a11y: { test: "error" } },
  args: {
    permissions: Object.values(platformPages).map((page) => page.permission),
    initialPath: "/platform/roles/role/permissions",
  },
} satisfies Meta<typeof NavigationStory>
export default meta
type Story = StoryObj<typeof meta>

export const FixedHierarchy: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const navigation = within(
      await canvas.findByRole("navigation", { name: "主导航" })
    )
    await expect(
      navigation.getByRole("link", { name: "角色管理" })
    ).toHaveAttribute("aria-current", "page")
    await expect(
      navigation.queryByRole("link", { name: "菜单管理" })
    ).toBeNull()
    await userEvent.click(navigation.getByRole("button", { name: "安全审计" }))
    const login = navigation.getByRole("link", { name: "登录日志" })
    const target = new URL(login.getAttribute("href")!, window.location.origin)
    await expect(target.searchParams.get("page")).toBe("1")
    await expect(target.searchParams.get("pageSize")).toBe("20")
    await userEvent.click(login)
    await waitFor(() =>
      expect(canvas.getByRole("link", { name: "登录日志" })).toHaveAttribute(
        "aria-current",
        "page"
      )
    )
    await waitFor(() =>
      expect(
        JSON.parse(canvas.getByRole("status", { name: "主导航" }).textContent!)
      ).toEqual({
        pathname: "/platform/login-events",
        search: { page: 1, pageSize: 20 },
      })
    )
  },
}
export const RestrictedRole: Story = {
  args: {
    permissions: ["platform.post:read", "platform.settings:read"],
    initialPath: "/platform/posts",
  },
  play: async ({ canvasElement }) => {
    const navigation = within(
      await within(canvasElement).findByRole("navigation", { name: "主导航" })
    )
    await expect(
      navigation
        .getAllByRole("button")
        .map((button) => button.getAttribute("aria-label"))
    ).toEqual(["平台团队", "系统配置"])
    await expect(
      navigation.getByRole("link", { name: "岗位管理" })
    ).toBeVisible()
    await expect(
      navigation.queryByRole("link", { name: "角色管理" })
    ).toBeNull()
  },
}
