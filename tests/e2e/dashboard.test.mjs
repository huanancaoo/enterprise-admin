import { randomBytes, randomUUID } from "node:crypto"
import { mkdir } from "node:fs/promises"
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest"
import { expect as expectUI } from "playwright/test"
import { startBrowserApplication } from "../setup/test-runtime.mjs"
import { signUpVerified } from "../setup/complete-signup.mjs"
import { platformOperator } from "../setup/platform-operator.mjs"

describe("双端 Dashboard：真实首页、统计与组织范围", () => {
  let environment, owner, organization, projectId
  const contexts = []
  beforeAll(async () => {
    environment = await startBrowserApplication()
    owner = await signUpVerified(
      environment.baseURL,
      environment.tenantOrigin,
      environment.migrator,
      { name: "概览验收用户" }
    )
    organization = await environment.runtime.auth.api.createOrganization({
      headers: owner.headers,
      body: { name: "概览北组织", slug: `dashboard-${randomUUID()}` },
    })
    const project = await fetch(
      `${environment.baseURL}/api/v1/organizations/${organization.id}/projects`,
      {
        method: "POST",
        headers: {
          cookie: owner.cookie,
          origin: environment.tenantOrigin,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          name: "概览真实项目",
          description: null,
          contentLocale: "zh-CN",
        }),
      }
    )
    expect(project.status).toBe(201)
    projectId = (await project.json()).id
    await mkdir("test-results/dashboard", { recursive: true })
  })
  afterEach(async () => {
    for (const context of contexts.splice(0)) await context.close()
  })
  afterAll(() => environment?.close())

  async function pageFor(actor, origin = environment.tenantOrigin) {
    const context = await environment.browser.newContext({
      viewport: { width: 1440, height: 900 },
      extraHTTPHeaders: { "x-real-ip": `10.${[...randomBytes(3)].join(".")}` },
    })
    contexts.push(context)
    if (actor)
      await context.addCookies(
        actor.cookie.split("; ").map((part) => {
          const separator = part.indexOf("=")
          return {
            name: part.slice(0, separator),
            value: part.slice(separator + 1),
            url: origin,
          }
        })
      )
    return context.newPage()
  }

  it("登录后进入唯一组织概览，并从真实接口显示项目、成员和任务总数", async () => {
    const page = await pageFor()
    await page.goto(`${environment.tenantOrigin}/login`)
    await page.getByLabel("邮箱", { exact: true }).fill(owner.email)
    await page.getByLabel("密码", { exact: true }).fill(owner.password)
    await page.getByRole("button", { name: "登录", exact: true }).click()
    await expectUI(page).toHaveURL(
      new RegExp(`/app/dashboard/${organization.id}$`)
    )
    await expectUI(
      page.getByRole("heading", { name: "概览", level: 1 })
    ).toBeVisible()
    await expectUI(
      page
        .getByRole("region", { name: "项目", exact: true })
        .getByRole("status", { name: "1", exact: true })
    ).toBeVisible()
    await expectUI(
      page
        .getByRole("region", { name: "组织成员", exact: true })
        .getByRole("status", { name: "1", exact: true })
    ).toBeVisible()
    await expectUI(
      page
        .getByRole("region", { name: "任务中心", exact: true })
        .getByRole("status", { name: "0", exact: true })
    ).toBeVisible()
    await page.screenshot({
      path: "test-results/dashboard/tenant-desktop.png",
      animations: "disabled",
    })
    await page.getByRole("link", { name: "查看项目", exact: true }).click()
    await expectUI(page).toHaveURL(
      new RegExp(`/app/projects/${organization.id}`)
    )
    await expectUI(
      page.getByRole("link", { name: "概览真实项目", exact: true })
    ).toBeVisible()
  })

  it("多组织选择进入概览，切换后显示目标组织统计并适配窄屏", async () => {
    const south = await environment.runtime.auth.api.createOrganization({
      headers: owner.headers,
      body: { name: "概览南组织", slug: `dashboard-${randomUUID()}` },
    })
    const page = await pageFor(owner)
    await page.goto(`${environment.tenantOrigin}/app`)
    await expectUI(page).toHaveURL(/\/app\/select-organization$/)
    await page
      .getByRole("link", { name: organization.name, exact: true })
      .click()
    await expectUI(page).toHaveURL(
      new RegExp(`/app/dashboard/${organization.id}$`)
    )
    await expectUI(
      page
        .getByRole("region", { name: "项目", exact: true })
        .getByRole("status", { name: "1", exact: true })
    ).toBeVisible()
    await page
      .getByRole("button", { name: new RegExp(organization.name) })
      .click()
    await page.getByRole("menuitem", { name: new RegExp(south.name) }).click()
    await expectUI(page).toHaveURL(new RegExp(`/app/dashboard/${south.id}$`))
    await expectUI(
      page
        .getByRole("region", { name: "项目", exact: true })
        .getByRole("status", { name: "0", exact: true })
    ).toBeVisible()
    await expectUI(
      page.getByRole("link", { name: "查看项目", exact: true })
    ).toHaveAttribute("href", `/app/projects/${south.id}`)
    await page.setViewportSize({ width: 390, height: 844 })
    await expectUI(
      page
        .getByRole("group", { name: "项目变更趋势", exact: true })
        .locator("svg.recharts-surface")
    ).toBeVisible()
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth
      )
    ).toBe(true)
    await page.screenshot({
      path: "test-results/dashboard/tenant-mobile.png",
      animations: "disabled",
      fullPage: true,
    })
  })

  it("平台首页保持概览，统计与当前员工可读取的接口总数一致", async () => {
    const admin = await platformOperator(
      environment,
      environment.platformOrigin
    )
    const page = await pageFor(admin, environment.platformOrigin)
    await page.goto(`${environment.platformOrigin}/platform`)
    await expectUI(page).toHaveURL(/\/platform\/?$/)
    await expectUI(
      page.getByRole("heading", { name: "概览", level: 1 })
    ).toBeVisible()
    for (const [title, resource] of [
      ["组织", "organizations"],
      ["全局账号", "users"],
      ["我的平台任务", "tasks"],
    ]) {
      const response = await page.request.get(
        `${environment.platformOrigin}/api/v1/platform/${resource}?page=1&pageSize=1`
      )
      expect(response.status()).toBe(200)
      const result = await response.json()
      await expectUI(
        page
          .getByRole("region", { name: title, exact: true })
          .getByRole("status", {
            name: new Intl.NumberFormat("zh-CN").format(result.total),
            exact: true,
          })
      ).toBeVisible()
    }
    await expectUI(
      page
        .getByRole("navigation", { name: "主导航", exact: true })
        .getByRole("link", { name: "概览", exact: true })
    ).toHaveAttribute("aria-current", "page")
    await page.screenshot({
      path: "test-results/dashboard/platform-desktop.png",
      animations: "disabled",
    })
    await page.setViewportSize({ width: 390, height: 844 })
    await expectUI(
      page
        .getByRole("group", { name: "新增趋势", exact: true })
        .locator("svg.recharts-surface")
    ).toBeVisible()
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth
      )
    ).toBe(true)
    await page.screenshot({
      path: "test-results/dashboard/platform-mobile.png",
      animations: "disabled",
      fullPage: true,
    })
  })

  it("普通账号不能通过概览路由取得平台数据", async () => {
    const page = await pageFor(owner, environment.platformOrigin)
    await page.goto(`${environment.platformOrigin}/platform`)
    await expectUI(page).toHaveURL(/\/platform\/access-denied$/)
    await expectUI(page.getByRole("region")).toHaveCount(0)
    for (const resource of ["organizations", "users"]) {
      const response = await page.request.get(
        `${environment.platformOrigin}/api/v1/platform/${resource}/trend`
      )
      expect(response.status()).toBe(403)
    }
  })

  it("趋势按 UTC 补齐 28 天、保留已删除项目的变更历史，并隔离组织", async () => {
    const endpoint = `${environment.baseURL}/api/v1/organizations/${organization.id}/projects`
    const headers = {
      cookie: owner.cookie,
      origin: environment.tenantOrigin,
      "content-type": "application/json",
    }
    const read = async (url) => {
      const response = await fetch(url, { headers })
      expect(response.status).toBe(200)
      return response.json()
    }
    const before = await read(`${endpoint}/activity`)
    expect(before.timeZone).toBe("UTC")
    expect(before.points).toHaveLength(28)
    expect(before.points[0].date).toBe(before.from)
    expect(before.points.at(-1).date).toBe(before.to)
    expect(before.points.reduce((sum, point) => sum + point.count, 0)).toBe(1)
    expect(
      (
        await fetch(`${endpoint}/${projectId}`, {
          method: "PATCH",
          headers,
          body: JSON.stringify({ status: "active" }),
        })
      ).status
    ).toBe(200)
    expect(
      (await fetch(`${endpoint}/${projectId}`, { method: "DELETE", headers }))
        .status
    ).toBe(204)
    const after = await read(`${endpoint}/activity`)
    expect(after.points.reduce((sum, point) => sum + point.count, 0)).toBe(3)
    expect(after.points.slice(0, -1).every((point) => point.count === 0)).toBe(
      true
    )
    const other = await environment.runtime.auth.api.createOrganization({
      headers: owner.headers,
      body: { name: "趋势隔离组织", slug: `trend-${randomUUID()}` },
    })
    const isolated = await read(
      `${environment.baseURL}/api/v1/organizations/${other.id}/projects/activity`
    )
    expect(isolated.points).toHaveLength(28)
    expect(isolated.points.every((point) => point.count === 0)).toBe(true)
    const admin = await platformOperator(
      environment,
      environment.platformOrigin
    )
    const page = await pageFor(admin, environment.platformOrigin)
    for (const [resource, expected] of [
      ["organizations", 3],
      ["users", 3],
    ]) {
      const response = await page.request.get(
        `${environment.platformOrigin}/api/v1/platform/${resource}/trend`
      )
      expect(response.status()).toBe(200)
      const series = await response.json()
      expect(series.timeZone).toBe("UTC")
      expect(series.points).toHaveLength(28)
      expect(series.points.reduce((sum, point) => sum + point.count, 0)).toBe(
        expected
      )
    }
  })
})
