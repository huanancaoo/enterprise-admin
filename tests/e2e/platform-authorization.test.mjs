import { randomUUID } from "node:crypto"
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest"
import { expect as expectUI } from "playwright/test"
import { startBrowserApplication } from "../setup/test-runtime.mjs"
import { platformOperator } from "../setup/platform-operator.mjs"

describe("platform authorization changes in the browser", () => {
  let environment, admin, selfEditor, namedRole, readerRole, currentPage

  async function request(actor, path, method = "GET", body) {
    const response = await fetch(`${environment.baseURL}/api/v1${path}`, {
      method,
      headers: {
        cookie: actor.cookie,
        origin: environment.platformOrigin,
        "content-type": "application/json",
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    })
    expect(response.ok, `${method} ${path}: ${response.status}`).toBe(true)
    return response.json()
  }

  beforeAll(async () => {
    environment = await startBrowserApplication()
    admin = await platformOperator(environment, environment.platformOrigin)
    // 另保留一位有效超管；自我降权只验证当前任职刷新，不触碰最后超管约束。
    selfEditor = await platformOperator(environment, environment.platformOrigin)
    await environment.migrator.query(
      'UPDATE public."user" SET preferred_locale=$3 WHERE id IN ($1,$2)',
      [admin.user.id, selfEditor.user.id, "en-US"]
    )
    namedRole = await request(admin, "/platform/roles", "POST", {
      key: `browser-name-${randomUUID()}`,
      name: "Architecture role original",
      status: "active",
      sort: 0,
    })
    readerRole = await request(admin, "/platform/roles", "POST", {
      key: `browser-reader-${randomUUID()}`,
      name: "Architecture account reader",
      status: "active",
      sort: 0,
    })
    await request(
      admin,
      `/platform/roles/${readerRole.id}/permissions`,
      "PATCH",
      {
        permissions: ["platform.user:read"],
      }
    )
    await request(admin, `/platform/roles/${namedRole.id}/employees`, "POST", {
      userIds: [admin.user.id],
    })
    await request(admin, `/platform/roles/${readerRole.id}/employees`, "POST", {
      userIds: [selfEditor.user.id],
    })
  })

  afterEach(async ({ task }) => {
    if (task.result?.state === "fail" && currentPage && !currentPage.isClosed())
      console.error(
        currentPage.url(),
        await currentPage.locator("body").innerText()
      )
    await currentPage?.context().close()
    currentPage = undefined
  })
  afterAll(async () => environment?.close())

  async function pageFor(actor, path) {
    const context = await environment.browser.newContext({
      viewport: { width: 1440, height: 1000 },
    })
    await context.addCookies(
      actor.cookie.split("; ").map((part) => {
        const separator = part.indexOf("=")
        return {
          name: part.slice(0, separator),
          value: part.slice(separator + 1),
          url: environment.platformOrigin,
        }
      })
    )
    currentPage = await context.newPage()
    await currentPage.goto(`${environment.platformOrigin}${path}`)
    return currentPage
  }

  it("renames an assigned role through the official editor and refreshes the current assignment without reload", async () => {
    const page = await pageFor(admin, "/platform/roles")
    const assignment = page.locator('[data-slot="sidebar-header"]')
    await expectUI(assignment).toContainText(namedRole.name)
    const row = page.getByRole("row").filter({
      has: page.getByRole("cell", { name: namedRole.name, exact: true }),
    })
    await row.getByRole("button", { name: "Edit role", exact: true }).click()
    const dialog = page.getByRole("dialog", { name: "Edit role", exact: true })
    const updatedName = "Architecture role renamed"
    await dialog.getByLabel("Role name", { exact: true }).fill(updatedName)
    const saved = page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname ===
          `/api/v1/platform/roles/${namedRole.id}` &&
        response.request().method() === "PATCH"
    )
    await dialog.getByRole("button", { name: "Save", exact: true }).click()
    expect((await saved).status()).toBe(200)
    await expectUI(dialog).not.toBeVisible()
    await expectUI(
      page.getByRole("cell", { name: updatedName, exact: true })
    ).toBeVisible()
    await expectUI(assignment).toContainText(updatedName)
    await expectUI(assignment).not.toContainText(namedRole.name)

    const access = await request(admin, "/me/platform")
    expect(access.roles.find((role) => role.id === namedRole.id)?.name).toBe(
      updatedName
    )
    expect(access.permissions).toContain("platform.authorization:manage")
  })

  it("rechecks the current route and navigation after saving its own reduced employee roles", async () => {
    const employee = await request(
      admin,
      `/platform/employees/${selfEditor.user.id}`
    )
    const administrator = employee.roles.find(
      (role) => role.key === "platform_admin"
    )
    expect(administrator).toBeDefined()
    const path = `/platform/employees/${selfEditor.user.id}`
    const page = await pageFor(selfEditor, path)
    const roles = page.getByRole("group", { name: "Roles", exact: true })
    const roleForm = page.locator("form").filter({ has: roles })
    await expectUI(
      roles.getByRole("button", {
        name: `Remove ${readerRole.name}`,
        exact: true,
      })
    ).toBeVisible()
    await roles
      .getByRole("button", {
        name: `Remove ${administrator.name}`,
        exact: true,
      })
      .click()
    const saved = page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname ===
          `/api/v1/platform/employees/${selfEditor.user.id}/roles` &&
        response.request().method() === "PATCH"
    )
    await roleForm.getByRole("button", { name: "Save", exact: true }).click()
    expect((await saved).status()).toBe(200)

    // 不刷新或另行导航：提交后的根路由重读必须收回当前页面及导航入口。
    await expectUI(page).toHaveURL(`${environment.platformOrigin}${path}`)
    await expectUI(
      page
        .locator("main")
        .getByRole("heading", { name: "Access denied", exact: true })
        .first()
    ).toBeVisible()
    await expectUI(
      page.getByRole("button", { name: "Choose Roles", exact: true })
    ).toHaveCount(0)
    const navigation = page.locator('[data-slot="sidebar-content"]')
    await expectUI(
      navigation.getByRole("link", { name: "Employees", exact: true })
    ).toHaveCount(0)
    await expectUI(
      navigation.getByRole("link", { name: "Roles", exact: true })
    ).toHaveCount(0)
    await expectUI(
      navigation.getByRole("link", { name: "Global accounts", exact: true })
    ).toBeVisible()
    await expectUI(page.locator('[data-slot="sidebar-header"]')).toContainText(
      readerRole.name
    )
    await expectUI(
      page.locator('[data-slot="sidebar-header"]')
    ).not.toContainText(administrator.name)

    const access = await request(selfEditor, "/me/platform")
    expect(access.roles.map((role) => role.id)).toEqual([readerRole.id])
    expect(access.permissions).toEqual(["platform.user:read"])
    const denied = await page
      .context()
      .request.get(
        `${environment.platformOrigin}/api/v1/platform/employees/${selfEditor.user.id}`
      )
    expect(denied.status()).toBe(403)
    const retained = await request(
      admin,
      `/platform/employees/${selfEditor.user.id}`
    )
    expect(retained.roleIds).toEqual([readerRole.id])
    expect(retained.status).toBe("active")
  })
})
