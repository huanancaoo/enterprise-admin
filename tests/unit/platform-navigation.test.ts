import { describe, expect, it } from "vitest"
import {
  platformNavigationModel,
  platformPages,
} from "../../apps/platform/src/features/system/navigation/platform-pages"

const allPermissions = Object.values(platformPages).map(
  (page) => page.permission
)

describe("固定平台导航", () => {
  it("八个一级入口包含概览和全部 17 个业务页面且每个页面只有一个归属", () => {
    const { items, home } = platformNavigationModel(allPermissions, "/platform")
    expect(items.map((item) => item.id)).toEqual([
      "dashboard",
      "organizations",
      "users",
      "content",
      "team",
      "security",
      "operations",
      "configuration",
    ])
    expect(items.map((item) => item.children.map((child) => child.id))).toEqual(
      [
        [],
        [],
        [],
        ["announcements", "files"],
        ["employees", "departments", "posts", "roles"],
        ["sessions", "login-events", "audit-events"],
        ["tasks", "schedules", "monitor"],
        ["dictionaries", "parameters", "settings"],
      ]
    )
    const pages = items.flatMap((item) =>
      item.target ? [item] : item.children
    )
    expect(pages).toHaveLength(18)
    expect(
      pages
        .filter((item) => item.id !== "dashboard")
        .map((item) => item.id)
        .toSorted()
    ).toEqual(Object.keys(platformPages).toSorted())
    expect(pages.every((page) => page.children.length === 0)).toBe(true)
    expect(home).toEqual({ to: "/platform" })
  })

  it.each(Object.entries(platformPages))(
    "%s 的入口和深链共用页面权限及查询定义，首页始终为概览",
    (key, page) => {
      const model = platformNavigationModel(
        [page.permission],
        `${page.target.to}/detail`
      )
      expect(model.home).toEqual({ to: "/platform" })
      expect(model.section?.id).toBe(key)
      expect(model.section?.isActive).toBe(true)
      expect(page.validateSearch(page.target.search)).toBeDefined()
      expect(
        platformNavigationModel([], page.target.to).section
      ).toBeUndefined()
      expect(
        platformNavigationModel([page.permission], `${page.target.to}-extra`)
          .section
      ).toBeUndefined()
    }
  )

  it("受限角色保留概览、获准页面和非空目录，撤权后概览仍可进入", () => {
    const permissions = [
      "platform.post:read",
      "platform.audit:read",
      "platform.settings:read",
    ]
    const model = platformNavigationModel(
      permissions,
      "/platform/audit-events/event"
    )
    expect(model.items.map((item) => item.id)).toEqual([
      "dashboard",
      "team",
      "security",
      "configuration",
    ])
    expect(model.ancestors.map((item) => item.id)).toEqual(["security"])
    expect(model.home).toEqual({ to: "/platform" })
    expect(
      platformNavigationModel(["platform.audit:read"], "/platform").home
    ).toEqual({ to: "/platform" })
    expect(platformNavigationModel([], "/platform")).toMatchObject({
      items: [{ id: "dashboard", isActive: true }],
      home: { to: "/platform" },
      section: { id: "dashboard", isActive: true },
      ancestors: [],
    })
  })
})
