import { lazy, useState, type ComponentType, type ReactNode } from "react"
import { useTranslation } from "react-i18next"
import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn, userEvent, waitFor, within } from "storybook/test"
import {
  AdminPage,
  AppShell,
  WorkspacePage,
  type AdminPageProps,
} from "@tenaro/ui/layout"
import { ErrorState, PermissionDeniedState } from "@tenaro/ui/feedback"
import { Button } from "@tenaro/ui/components/button"
import { RecordDetailExample } from "./page-layout-example"

function LayoutShell({
  workspace = false,
  children,
}: {
  workspace?: boolean
  children: ReactNode
}) {
  return (
    <AppShell
      layout={workspace ? "workspace" : "page"}
      breadcrumb={<span>布局验收</span>}
      sidebar={{
        teamSwitcher: {
          teams: [{ id: "test", name: "示例组织" }],
          value: "test",
          label: "组织",
          onSelect: fn(),
        },
        navigation: [{ label: "主导航", items: [{ title: "示例页面" }] }],
        user: {
          user: { name: "测试用户", email: "test@example.com" },
          accountMenu: () => null,
          signOutMenu: () => null,
          onPersonalSettings: fn(),
        },
      }}
    >
      {children}
    </AppShell>
  )
}

function LayoutExample({ workspace = false }: { workspace?: boolean }) {
  const { t } = useTranslation("common")
  const [state, setState] = useState<"ready" | "error" | "denied">("ready")
  const Page = workspace ? WorkspacePage : AdminPage
  return (
    <LayoutShell workspace={workspace}>
      <Page
        title={
          state === "ready"
            ? "已授权实体"
            : state === "error"
              ? t("errorTitle")
              : t("permissionDenied")
        }
        actions={
          state === "ready" && (
            <>
              <Button onClick={() => setState("error")}>模拟失败</Button>
              <Button onClick={() => setState("denied")}>撤回访问</Button>
            </>
          )
        }
      >
        {state === "ready" ? (
          <div className="min-w-0 space-y-4 p-4">
            {Array.from({ length: 30 }, (_, i) => (
              <p key={i}>业务内容 {i + 1}</p>
            ))}
          </div>
        ) : state === "error" ? (
          <ErrorState onRetry={() => setState("ready")} />
        ) : (
          <PermissionDeniedState />
        )}
      </Page>
    </LayoutShell>
  )
}
const meta = {
  title: "Admin/Page layout",
  component: LayoutExample,
  parameters: {
    layout: "fullscreen",
    viewport: {
      options: {
        desktop: {
          name: "桌面",
          styles: { width: "1600px", height: "900px" },
        },
        mobile: {
          name: "窄屏",
          styles: { width: "375px", height: "812px" },
        },
      },
    },
  },
} satisfies Meta<typeof LayoutExample>
export default meta
type Story = StoryObj<typeof meta>

export const RecordDetail: Story = {
  render: () => <RecordDetailExample onBack={fn()} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const { top } = pageRegions(canvasElement)
    await expect(canvas.getAllByRole("main")).toHaveLength(1)
    await expect(canvas.getAllByRole("heading", { level: 1 })).toHaveLength(1)
    await expect(
      within(top).getByRole("button", { name: "编辑" })
    ).toBeVisible()
  },
}

export const NarrowRecordDetail: Story = {
  globals: { viewport: { value: "mobile" } },
  render: () => <RecordDetailExample onBack={fn()} />,
  play: async ({ canvasElement }) => {
    const { content, aside } = pageRegions(canvasElement)
    await expect(aside.getBoundingClientRect().top).toBeGreaterThan(
      content.getBoundingClientRect().bottom
    )
    await expect(canvasElement.scrollWidth).toBeLessThanOrEqual(
      canvasElement.clientWidth
    )
  },
}

const onRecordBack = fn()

export const RecordDetailInteractions: Story = {
  render: () => <RecordDetailExample onBack={onRecordBack} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const page = within(canvasElement.ownerDocument.body)
    const edit = canvas.getByRole("button", { name: "编辑" })
    await userEvent.click(edit)
    const editor = within(await page.findByRole("dialog", { name: "编辑记录" }))
    const name = editor.getByLabelText("名称")
    await userEvent.clear(name)
    await userEvent.type(name, "   ")
    await userEvent.click(editor.getByRole("button", { name: "保存" }))
    await expect(await editor.findByText("请输入名称")).toBeVisible()
    await userEvent.clear(name)
    await userEvent.type(name, "更新后的记录")
    await userEvent.click(editor.getByRole("button", { name: "保存" }))
    await waitFor(() => expect(page.queryByRole("dialog")).toBeNull())
    await expect(canvas.getByTestId("record-name")).toHaveTextContent(
      "更新后的记录"
    )
    await expect(canvas.getByRole("status")).toHaveTextContent("已保存")
    await waitFor(() => expect(edit).toHaveFocus())
    await userEvent.click(edit)
    const reopened = within(
      await page.findByRole("dialog", { name: "编辑记录" })
    )
    await expect(reopened.getByLabelText("名称")).toHaveValue("更新后的记录")
    await userEvent.clear(reopened.getByLabelText("名称"))
    await userEvent.type(reopened.getByLabelText("名称"), "未保存草稿")
    await userEvent.click(reopened.getByRole("button", { name: "取消" }))
    await waitFor(() => expect(page.queryByRole("dialog")).toBeNull())
    await expect(canvas.getByTestId("record-name")).toHaveTextContent(
      "更新后的记录"
    )

    const more = canvas.getByRole("button", { name: "更多" })
    await userEvent.click(more)
    await userEvent.click(
      await page.findByRole("menuitem", { name: "查看详情" })
    )
    await waitFor(() =>
      expect(page.getByRole("dialog", { name: "记录详情" })).toBeVisible()
    )
    await userEvent.keyboard("{Escape}")
    await waitFor(() => expect(page.queryByRole("dialog")).toBeNull())
    await waitFor(() => expect(more).toHaveFocus())
    const details = canvas.getByRole("button", { name: "查看详情" })
    await userEvent.click(details)
    const dialog = within(await page.findByRole("dialog", { name: "记录详情" }))
    await waitFor(() =>
      expect(dialog.getByText("REC-20261029-001")).toBeVisible()
    )
    await userEvent.keyboard("{Escape}")
    await waitFor(() => expect(page.queryByRole("dialog")).toBeNull())
    await waitFor(() => expect(details).toHaveFocus())
    await userEvent.click(canvas.getByRole("button", { name: "返回列表" }))
    await expect(onRecordBack).toHaveBeenCalledTimes(1)
  },
}

export const TitleAndAccessBoundary: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const doc = canvasElement.ownerDocument
    await waitFor(() => expect(doc.title).toBe("Tenaro · 已授权实体"))
    await expect(canvas.getAllByRole("main")).toHaveLength(1)
    await expect(canvas.getAllByRole("heading", { level: 1 })).toHaveLength(1)
    await userEvent.click(canvas.getByRole("button", { name: "模拟失败" }))
    await waitFor(() => expect(doc.title).toBe("Tenaro · 加载失败"))
    await expect(canvas.queryByText("业务内容 1", { exact: true })).toBeNull()
    await userEvent.click(canvas.getByRole("button", { name: "重试" }))
    await userEvent.click(canvas.getByRole("button", { name: "撤回访问" }))
    await waitFor(() => expect(doc.title).toBe("Tenaro · 无权访问"))
    await expect(canvas.queryByText("已授权实体")).toBeNull()
    await expect(canvas.queryByRole("button", { name: "模拟失败" })).toBeNull()
    await expect(
      canvasElement.querySelector('[data-slot="sidebar-trigger"]')
    ).toBeVisible()
  },
}

export const WorkspaceScroll: Story = {
  args: { workspace: true },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const content = canvasElement.querySelector<HTMLElement>(
      '[data-slot="workspace-content"]'
    )!
    const heading = canvas.getByRole("heading", { level: 1 })
    const top = heading.getBoundingClientRect().top
    content.scrollTop = content.scrollHeight
    await waitFor(() => expect(content.scrollTop).toBeGreaterThan(0))
    await expect(heading.getBoundingClientRect().top).toBe(top)
    await expect(
      canvasElement.ownerDocument.documentElement.scrollHeight
    ).toBeLessThanOrEqual(window.innerHeight)
    await userEvent.click(canvas.getByRole("button", { name: "模拟失败" }))
    await expect(
      canvasElement.querySelector('[data-slot="sidebar-trigger"]')
    ).toBeVisible()
    await expect(canvas.getAllByRole("heading", { level: 1 })).toHaveLength(1)
  },
}

export const ReadingWidthAndRTL: Story = {
  globals: { locale: "ar" },
  render: () => (
    <main>
      <AdminPage
        title={"عنوان طويل ".repeat(16)}
        contentWidth="reading"
        back={<Button variant="ghost">العودة</Button>}
        actions={<Button>حفظ</Button>}
      >
        <p>{"محتوى طويل ".repeat(80)}</p>
      </AdminPage>
    </main>
  ),
  play: async ({ canvasElement }) => {
    const content = canvasElement.querySelector<HTMLElement>(
      '[data-slot="page-content"]'
    )!
    const heading = within(canvasElement).getByRole("heading", { level: 1 })
    await expect(getComputedStyle(content).direction).toBe("rtl")
    await expect(content.getBoundingClientRect().width).toBeLessThanOrEqual(896)
    await expect(heading.getBoundingClientRect().right).toBeCloseTo(
      content.getBoundingClientRect().right,
      0
    )
    await expect(canvasElement.scrollWidth).toBeLessThanOrEqual(
      canvasElement.clientWidth
    )
  },
}

function ThreeRegionExample({
  width,
  contentWidth,
  withTop = true,
  withAside = true,
}: {
  width?: number
  contentWidth?: AdminPageProps["contentWidth"]
  withTop?: boolean
  withAside?: boolean
}) {
  return (
    <LayoutShell>
      <div
        data-testid="page-container"
        className="max-w-full"
        style={{ width }}
      >
        <AdminPage
          title="三分区页面"
          contentWidth={contentWidth}
          back={<Button variant="ghost">返回列表</Button>}
          subnav={<nav aria-label="页内导航">概览</nav>}
          top={withTop && <Button variant="outline">顶部操作</Button>}
          aside={
            withAside && (
              <div className="space-y-4">
                <h2 className="text-lg font-semibold">相关信息</h2>
                <p className="text-sm text-muted-foreground">
                  {"related-information/".repeat(12)}
                </p>
                <Button variant="outline">侧栏操作</Button>
              </div>
            )
          }
        >
          <div className="space-y-4">
            <h2 className="text-lg font-semibold">主要内容</h2>
            <Button>主栏操作</Button>
            <p className="text-sm text-muted-foreground">
              {"main-content/".repeat(20)}
            </p>
            {Array.from({ length: 24 }, (_, i) => (
              <p key={i}>内容段落 {i + 1}</p>
            ))}
          </div>
        </AdminPage>
      </div>
    </LayoutShell>
  )
}

function pageRegions(canvasElement: HTMLElement) {
  return {
    body: canvasElement.querySelector<HTMLElement>('[data-slot="page-body"]')!,
    top: canvasElement.querySelector<HTMLElement>('[data-slot="page-top"]')!,
    content: canvasElement.querySelector<HTMLElement>(
      '[data-slot="page-content"]'
    )!,
    aside: canvasElement.querySelector<HTMLElement>(
      '[data-slot="page-aside"]'
    )!,
  }
}

async function verifyThreeRegions(canvasElement: HTMLElement, stacked = false) {
  const canvas = within(canvasElement)
  const { body, top, content, aside } = pageRegions(canvasElement)
  const bodyRect = body.getBoundingClientRect()
  const topRect = top.getBoundingClientRect()
  const contentRect = content.getBoundingClientRect()
  const asideRect = aside.getBoundingClientRect()
  await expect(topRect.width).toBeCloseTo(bodyRect.width, 0)
  await expect(contentRect.top - topRect.bottom).toBeCloseTo(24, 0)
  if (stacked) {
    await expect(asideRect.top - contentRect.bottom).toBeCloseTo(24, 0)
    await expect(asideRect.width).toBeCloseTo(bodyRect.width, 0)
    await expect(contentRect.width).toBeCloseTo(bodyRect.width, 0)
  } else {
    await expect(asideRect.width).toBeCloseTo(320, 0)
    await expect(asideRect.top).toBeCloseTo(contentRect.top, 0)
    await expect(contentRect.width + asideRect.width + 24).toBeCloseTo(
      bodyRect.width,
      0
    )
    const rtl = getComputedStyle(body).direction === "rtl"
    await expect(
      rtl
        ? contentRect.left - asideRect.right
        : asideRect.left - contentRect.right
    ).toBeCloseTo(24, 0)
  }
  await expect(canvas.getAllByRole("main")).toHaveLength(1)
  await expect(canvas.getAllByRole("heading", { level: 1 })).toHaveLength(1)
  await expect(canvas.getByRole("complementary")).toBe(aside)
  const adminPage = canvasElement.querySelector('[data-slot="admin-page"]')!
  await expect(adminPage.firstElementChild).toBe(top)
  await expect(within(top).getByRole("heading", { level: 1 })).toBeVisible()
  await expect(
    within(top).getByRole("button", { name: "返回列表" })
  ).toBeVisible()
  await expect(
    within(top).getByRole("navigation", { name: "页内导航" })
  ).toBeVisible()
  await expect(
    within(top).getByRole("button", { name: "顶部操作" })
  ).toBeVisible()
  for (const region of [body, top, content, aside]) {
    await expect(region.scrollWidth).toBeLessThanOrEqual(region.clientWidth)
    await expect(getComputedStyle(region).overflowY).toBe("visible")
  }
  await expect(canvasElement.scrollWidth).toBeLessThanOrEqual(
    canvasElement.clientWidth
  )
  canvas.getByRole("button", { name: "顶部操作" }).focus()
  await userEvent.tab()
  await expect(canvas.getByRole("button", { name: "主栏操作" })).toHaveFocus()
  await userEvent.tab()
  await expect(canvas.getByRole("button", { name: "侧栏操作" })).toHaveFocus()
}

export const ThreeRegions: Story = {
  name: "Three regions · Long content and scrolling",
  globals: { viewport: { value: "desktop" } },
  render: () => <ThreeRegionExample />,
  play: async ({ canvasElement }) => {
    await verifyThreeRegions(canvasElement)
    const scroll = canvasElement.querySelector<HTMLElement>(
      '[data-slot="page-scroll"]'
    )!
    const { top, content, aside } = pageRegions(canvasElement)
    const header = within(canvasElement).getByRole("heading", { level: 1 })
    scroll.scrollTop = 0
    const before = [header, top, content, aside].map(
      (region) => region.getBoundingClientRect().top
    )
    scroll.scrollTop = 160
    await waitFor(() => expect(scroll.scrollTop).toBe(160))
    for (const [index, region] of [header, top, content, aside].entries()) {
      await expect(region.getBoundingClientRect().top).toBeCloseTo(
        before[index]! - 160,
        0
      )
    }
    scroll.scrollTop = 0
  },
}

export const ContainerBreakpoint: Story = {
  globals: { viewport: { value: "desktop" } },
  render: () => <ThreeRegionExample width={960} />,
  play: async ({ canvasElement }) => {
    const container = within(canvasElement).getByTestId("page-container")
    const { body } = pageRegions(canvasElement)
    await expect(body.getBoundingClientRect().width).toBe(896)
    await verifyThreeRegions(canvasElement)
    // 视口不变，只缩窄父容器，验证断点跟随页面实际可用空间。
    container.style.width = "959px"
    await expect(body.getBoundingClientRect().width).toBe(895)
    await verifyThreeRegions(canvasElement, true)
    container.style.width = "960px"
    await verifyThreeRegions(canvasElement)
  },
}

export const NarrowThreeRegions: Story = {
  globals: { viewport: { value: "mobile" } },
  render: () => <ThreeRegionExample />,
  play: async ({ canvasElement }) => {
    await verifyThreeRegions(canvasElement, true)
  },
}

export const ThreeRegionsRTL: Story = {
  globals: { locale: "ar", viewport: { value: "desktop" } },
  render: () => <ThreeRegionExample />,
  play: async ({ canvasElement }) => {
    await expect(
      getComputedStyle(pageRegions(canvasElement).body).direction
    ).toBe("rtl")
    await verifyThreeRegions(canvasElement)
  },
}

export const FormWidthWithAside: Story = {
  globals: { viewport: { value: "desktop" } },
  render: () => <ThreeRegionExample contentWidth="form" />,
  play: async ({ canvasElement }) => {
    const { top, content, aside } = pageRegions(canvasElement)
    await expect(content.getBoundingClientRect().width).toBe(768)
    await expect(aside.getBoundingClientRect().width).toBe(320)
    await expect(top.getBoundingClientRect().width).toBe(1216)
    await expect(aside.getBoundingClientRect().right).toBe(
      top.getBoundingClientRect().right
    )
  },
}

export const ReadingWidthWithoutAside: Story = {
  globals: { viewport: { value: "desktop" } },
  render: () => <ThreeRegionExample contentWidth="reading" withAside={false} />,
  play: async ({ canvasElement }) => {
    const { top, content, aside } = pageRegions(canvasElement)
    await expect(aside).toBeNull()
    await expect(content.getBoundingClientRect().width).toBe(896)
    await expect(top.getBoundingClientRect().width).toBe(1216)
    await expect(content.getBoundingClientRect().left).toBe(
      top.getBoundingClientRect().left
    )
  },
}

export const WithoutOptionalRegions: Story = {
  globals: { viewport: { value: "desktop" } },
  render: () => <ThreeRegionExample withTop={false} withAside={false} />,
  play: async ({ canvasElement }) => {
    const { body, top, content, aside } = pageRegions(canvasElement)
    await expect(within(top).getByRole("heading", { level: 1 })).toBeVisible()
    await expect(
      canvasElement.querySelector('[data-slot="page-top-content"]')
    ).toBeNull()
    await expect(aside).toBeNull()
    await expect(content.getBoundingClientRect().width).toBe(
      body.getBoundingClientRect().width
    )
    await expect(
      content.getBoundingClientRect().top - top.getBoundingClientRect().bottom
    ).toBeCloseTo(24, 0)
  },
}

function PendingContentExample({
  workspace = false,
  region = "main",
}: {
  workspace?: boolean
  region?: "main" | "top" | "aside"
}) {
  const [{ Content, complete }] = useState(() => {
    let complete!: () => void
    const promise = new Promise<{ default: ComponentType }>((resolve) => {
      complete = () => resolve({ default: () => <p>正文已就绪</p> })
    })
    return {
      Content: lazy(() => promise),
      complete,
    }
  })
  const Page = workspace ? WorkspacePage : AdminPage
  const slots = workspace
    ? {}
    : {
        subnav: <nav aria-label="页内导航">概览</nav>,
        top: region === "top" ? <Content /> : <p>顶部已就绪</p>,
        aside: region === "aside" ? <Content /> : <p>侧栏已就绪</p>,
      }
  return (
    <main className="flex h-svh flex-col">
      <Page
        {...slots}
        title="岗位管理"
        back={<Button variant="ghost">返回列表</Button>}
        actions={<Button onClick={complete}>完成正文加载</Button>}
      >
        {region === "main" ? <Content /> : <p>主栏已就绪</p>}
      </Page>
    </main>
  )
}

const verifyPendingHeader: Story["play"] = async ({ canvasElement }) => {
  const canvas = within(canvasElement)
  const heading = canvas.getByRole("heading", { name: "岗位管理", level: 1 })
  const back = canvas.getByRole("button", { name: "返回列表" })
  await expect(canvas.getByRole("status")).toHaveAttribute("aria-busy", "true")
  await expect(heading).toBeVisible()
  await expect(back).toBeVisible()
  const subnav = canvasElement.querySelector('[data-slot="admin-page"]')
    ? canvas.getByRole("navigation", { name: "页内导航" })
    : null
  if (subnav) await expect(subnav).toBeVisible()
  await waitFor(() =>
    expect(canvasElement.ownerDocument.title).toBe("Tenaro · 岗位管理")
  )
  await expect(canvas.getAllByRole("heading", { level: 1 })).toHaveLength(1)
  await userEvent.click(canvas.getByRole("button", { name: "完成正文加载" }))
  await expect(await canvas.findByText("正文已就绪")).toBeVisible()
  await expect(canvas.queryByRole("status")).toBeNull()
  await expect(canvas.getByRole("heading", { level: 1 })).toBe(heading)
  await expect(canvas.getByRole("button", { name: "返回列表" })).toBe(back)
  if (subnav)
    await expect(canvas.getByRole("navigation", { name: "页内导航" })).toBe(
      subnav
    )
  await expect(canvasElement.ownerDocument.title).toBe("Tenaro · 岗位管理")
}

export const PageHeaderDuringContentLoading: Story = {
  render: () => <PendingContentExample />,
  play: async (context) => {
    await expect(
      within(context.canvasElement).getByText("顶部已就绪")
    ).toBeVisible()
    await verifyPendingHeader!(context)
  },
}

export const WorkspaceHeaderDuringContentLoading: Story = {
  render: () => <PendingContentExample workspace />,
  play: verifyPendingHeader,
}

export const PageHeaderDuringTopLoading: Story = {
  render: () => <PendingContentExample region="top" />,
  play: async (context) => {
    const canvas = within(context.canvasElement)
    const { top } = pageRegions(context.canvasElement)
    await expect(within(top).getByRole("status")).toBeVisible()
    await expect(canvas.getByText("主栏已就绪")).toBeVisible()
    await expect(canvas.getByText("侧栏已就绪")).toBeVisible()
    await verifyPendingHeader!(context)
  },
}

export const PageHeaderDuringAsideLoading: Story = {
  render: () => <PendingContentExample region="aside" />,
  play: async (context) => {
    await expect(
      within(context.canvasElement).getByText("顶部已就绪")
    ).toBeVisible()
    await verifyPendingHeader!(context)
  },
}
