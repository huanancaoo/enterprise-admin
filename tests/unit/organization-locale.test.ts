import { describe, expect, it } from "vitest"
import type { SupportedLocale } from "@tenaro/i18n"
import { getOrganizationLocale } from "../../apps/tenant/src/features/organization/runtime/organization-locale"

function workspace(initial: SupportedLocale = "zh-CN") {
  const runtime = {
    resolvedLanguage: initial,
    async changeLanguage(locale: SupportedLocale) {
      runtime.resolvedLanguage = locale
    },
  }
  return { runtime, locale: getOrganizationLocale(runtime, "user-a") }
}

describe("组织界面语言继承", () => {
  it.each([null, "north"])("首次进入 %s 应用继承语言", (organizationId) => {
    const { runtime, locale } = workspace()
    locale.inherit(organizationId, "en-US")
    expect(runtime.resolvedLanguage).toBe("en-US")
  })

  it.each([null, "north"])(
    "%s 的迟到继承结果保留手动选择，更新的继承值仍生效",
    async (organizationId) => {
      const { runtime, locale } = workspace()
      locale.selectManually(organizationId)
      await runtime.changeLanguage("ar")
      locale.inherit(organizationId, "en-US")
      expect(runtime.resolvedLanguage).toBe("ar")
      locale.inherit(organizationId, "en-US")
      expect(runtime.resolvedLanguage).toBe("ar")
      locale.inherit(organizationId, "zh-CN")
      expect(runtime.resolvedLanguage).toBe("zh-CN")
    }
  )

  it("同用户路由切换延续继承基线，不让重复结果覆盖手选语言", async () => {
    const { runtime, locale } = workspace()
    locale.inherit("north", "en-US")
    locale.selectManually("north")
    await runtime.changeLanguage("ar")
    const nextPage = getOrganizationLocale(runtime, "user-a")
    nextPage.inherit("north", "en-US")
    expect(runtime.resolvedLanguage).toBe("ar")
    nextPage.inherit("north", "zh-CN")
    expect(runtime.resolvedLanguage).toBe("zh-CN")
  })

  it("连续成功切换组织保留语言，后续组织默认语言变更仍生效", async () => {
    const { runtime, locale } = workspace("ar")
    locale.inherit("north", "ar")
    expect(
      await locale.switchOrganization("north", "south", async () => true)
    ).toBe(true)
    locale.inherit("south", "en-US")
    expect(runtime.resolvedLanguage).toBe("ar")
    await locale.switchOrganization("south", "north", async () => true)
    locale.inherit("north", "zh-CN")
    expect(runtime.resolvedLanguage).toBe("ar")
    locale.inherit("north", "en-US")
    expect(runtime.resolvedLanguage).toBe("en-US")
  })

  it("切换尚未完成时到达的目标组织结果也保留当前语言", async () => {
    const { runtime, locale } = workspace("ar")
    locale.inherit("north", "ar")
    const selected = Promise.withResolvers<boolean>()
    const switching = locale.switchOrganization(
      "north",
      "south",
      () => selected.promise
    )
    locale.inherit("south", "en-US")
    expect(runtime.resolvedLanguage).toBe("ar")
    selected.resolve(true)
    await switching
    locale.inherit("south", "en-US")
    expect(runtime.resolvedLanguage).toBe("ar")
  })

  it("切换失败撤销保护，之后直接进入目标组织采用其继承语言", async () => {
    const { runtime, locale } = workspace("ar")
    locale.inherit("north", "ar")
    expect(
      await locale.switchOrganization("north", "south", async () => false)
    ).toBe(false)
    locale.inherit("south", "en-US")
    expect(runtime.resolvedLanguage).toBe("en-US")
  })

  it("切换异常原样抛出且撤销保护", async () => {
    const { runtime, locale } = workspace("ar")
    const failure = new Error("selection failed")
    await expect(
      locale.switchOrganization("north", "south", async () => {
        throw failure
      })
    ).rejects.toBe(failure)
    locale.inherit("south", "en-US")
    expect(runtime.resolvedLanguage).toBe("en-US")
  })

  it("选择当前组织不抑制真正更新的继承语言", async () => {
    const { runtime, locale } = workspace("ar")
    locale.inherit("north", "ar")
    await locale.switchOrganization("north", "north", async () => true)
    locale.inherit("north", "en-US")
    expect(runtime.resolvedLanguage).toBe("en-US")
  })

  it("原生创建成功即保护语言，目录尚未读回时到达的继承结果不会覆盖它", async () => {
    const { runtime, locale } = workspace("ar")
    const result = { data: { id: "created" }, error: null }
    const published = Promise.withResolvers<void>()
    const directory = Promise.withResolvers<void>()
    const creating = (async () => {
      const created = await locale.createOrganization(async () => result)
      // 与工作区相同：先发布原生创建事实，再等待目录读回。
      locale.inherit(created.data.id, "en-US")
      published.resolve()
      await directory.promise
      return created
    })()
    await published.promise
    expect(runtime.resolvedLanguage).toBe("ar")
    directory.resolve()
    expect(await creating).toBe(result)
    locale.inherit("created", "en-US")
    expect(runtime.resolvedLanguage).toBe("ar")
  })

  it("原生创建失败原样返回错误，不保护后续继承", async () => {
    const { runtime, locale } = workspace("ar")
    const failed = { data: null, error: new Error("creation failed") }
    expect(await locale.createOrganization(async () => failed)).toBe(failed)
    locale.inherit("created", "en-US")
    expect(runtime.resolvedLanguage).toBe("en-US")
  })

  it("创建异常不留下保护", async () => {
    const { runtime, locale } = workspace("ar")
    const failure = new Error("creation failed")
    await expect(
      locale.createOrganization(async () => {
        throw failure
      })
    ).rejects.toBe(failure)
    locale.inherit("created", "en-US")
    expect(runtime.resolvedLanguage).toBe("en-US")
  })

  it("换用户重建继承基线，旧用户未完成动作不影响新用户", async () => {
    const { runtime, locale } = workspace("ar")
    locale.inherit("north", "ar")
    const created = Promise.withResolvers<{
      data: { id: string }
      error: null
    }>()
    const creating = locale.createOrganization(() => created.promise)
    const nextUser = getOrganizationLocale(runtime, "user-b")
    created.resolve({ data: { id: "created" }, error: null })
    await creating
    nextUser.inherit("created", "en-US")
    expect(runtime.resolvedLanguage).toBe("en-US")
    getOrganizationLocale(runtime, "user-a").inherit("north", "ar")
    expect(runtime.resolvedLanguage).toBe("ar")
  })

  it("不同运行时互不继承手动选择保护", async () => {
    const first = workspace()
    first.locale.selectManually(null)
    await first.runtime.changeLanguage("ar")
    const second = workspace()
    second.locale.inherit(null, "en-US")
    first.locale.inherit(null, "en-US")
    expect(first.runtime.resolvedLanguage).toBe("ar")
    expect(second.runtime.resolvedLanguage).toBe("en-US")
  })
})
