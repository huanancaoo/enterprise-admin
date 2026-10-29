import { AuthenticatedSessionProvider } from "@tenaro/admin/auth"
import { authClient } from "@/lib/auth-client"
import { useState } from "react"
import { useTranslation } from "react-i18next"
import {
  RouterProvider,
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  useParams,
} from "@tanstack/react-router"
import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, userEvent, waitFor, within } from "storybook/test"
import {
  createAuthenticatedSessionHandler,
  createProjectDetailHandler,
  createProjectDeleteHandler,
  createProjectEditHandlers,
  organizations,
  projectFixtures,
} from "@tenaro/mocks"
import {
  createProjectAttachmentsScenario,
  personalAvatarUser,
} from "@tenaro/mocks"
import { Button } from "@tenaro/ui/components/button"
import { ProjectDetail } from "./project-detail"
import { ProjectEditForm } from "./project-edit"

const detailPath = "/app/projects/$organizationId/$projectId"
const project = projectFixtures(organizations[0].id, "zh-CN")[0]!

function ProjectDetailStoryRoute() {
  const { organizationId, projectId } = useParams({ strict: false }) as {
    organizationId: string
    projectId: string
  }
  return <ProjectDetail organizationId={organizationId} projectId={projectId} />
}

function createDetailRouter() {
  const rootRoute = createRootRoute()
  const detailRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: detailPath,
    component: ProjectDetailStoryRoute,
  })
  return createRouter({
    routeTree: rootRoute.addChildren([detailRoute]),
    history: createMemoryHistory({
      initialEntries: [`/app/projects/${organizations[0].id}/${project.id}`],
    }),
  })
}

function ProjectDetailStory() {
  const [router] = useState(createDetailRouter)
  return <RouterProvider router={router} />
}

function ProjectEditStory({ refresh = false }: { refresh?: boolean }) {
  const { t } = useTranslation("projects")
  const [initial, setInitial] = useState({
    name: "原始内容",
    description: "原始描述",
  })
  return (
    <>
      {refresh && (
        <Button
          onClick={() =>
            setInitial({ name: "服务端刷新内容", description: "刷新后描述" })
          }
        >
          {t("refreshServerContent")}
        </Button>
      )}
      <ProjectEditForm
        organizationId={organizations[0].id}
        project={project}
        initialLocale="zh-CN"
        attachments={{ revision: 1, items: [] }}
        initial={initial}
        onOpenChange={() => undefined}
      />
    </>
  )
}

const meta = {
  decorators: [
    (Story) => (
      <AuthenticatedSessionProvider
        client={authClient}
        user={personalAvatarUser}
      >
        <Story />
      </AuthenticatedSessionProvider>
    ),
  ],
  title: "Admin/Project detail",
  component: ProjectDetailStory,
  parameters: {
    layout: "fullscreen",
    msw: {
      handlers: {
        session: createAuthenticatedSessionHandler(personalAvatarUser),
        attachments: createProjectAttachmentsScenario().handlers,
        project: [
          ...createProjectEditHandlers(),
          createProjectDeleteHandler(),
          createProjectDetailHandler(),
        ],
      },
    },
  },
} satisfies Meta<typeof ProjectDetailStory>
export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await expect(
      await canvas.findByRole("heading", { name: project.name })
    ).toBeVisible()
    await expect(
      await canvas.findByText("用于验证项目详情的描述。")
    ).toBeVisible()
  },
}

export const Loading: Story = {
  parameters: {
    msw: {
      handlers: {
        attachments: createProjectAttachmentsScenario().handlers,
        project: [createProjectDetailHandler("loading")],
      },
    },
  },
}

export const Error: Story = {
  parameters: {
    msw: {
      handlers: {
        attachments: createProjectAttachmentsScenario().handlers,
        project: [createProjectDetailHandler("serverError")],
      },
    },
  },
}

export const PermissionDenied: Story = {
  parameters: {
    msw: {
      handlers: {
        attachments: createProjectAttachmentsScenario().handlers,
        project: [createProjectDetailHandler("forbidden")],
      },
    },
  },
}

export const NotFound: Story = {
  parameters: {
    msw: {
      handlers: {
        attachments: createProjectAttachmentsScenario().handlers,
        project: [createProjectDetailHandler("notFound")],
      },
    },
  },
}

export const LongText: Story = {
  parameters: {
    msw: {
      handlers: {
        attachments: createProjectAttachmentsScenario().handlers,
        project: [createProjectDetailHandler("longText")],
      },
    },
  },
}

export const RTL: Story = {
  globals: { locale: "ar" },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.closest("[dir]"))?.toHaveAttribute("dir", "rtl")
  },
}

export const DeleteCancel: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const screen = within(canvasElement.ownerDocument.body)
    await userEvent.click(
      await canvas.findByRole("button", { name: "删除项目" })
    )
    const dialogElement = await screen.findByRole("alertdialog")
    const dialog = within(dialogElement)
    await userEvent.click(dialog.getByRole("button", { name: "取消" }))
    await waitFor(() =>
      expect(canvas.getByRole("button", { name: "删除项目" })).toHaveAttribute(
        "aria-expanded",
        "false"
      )
    )
    await expect(
      canvas.getByRole("heading", { name: project.name })
    ).toBeVisible()
  },
}

export const DeletePending: Story = {
  parameters: {
    msw: {
      handlers: {
        attachments: createProjectAttachmentsScenario().handlers,
        project: [
          ...createProjectEditHandlers(),
          createProjectDeleteHandler("loading"),
          createProjectDetailHandler(),
        ],
      },
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const screen = within(canvasElement.ownerDocument.body)
    await userEvent.click(
      await canvas.findByRole("button", { name: "删除项目" })
    )
    const dialogElement = await screen.findByRole("alertdialog")
    const dialog = within(dialogElement)
    await userEvent.click(dialog.getByRole("button", { name: "删除项目" }))
    await expect(
      dialog.getByRole("button", { name: "正在删除…" })
    ).toBeDisabled()
    await expect(dialogElement).toHaveAttribute("aria-busy", "true")
  },
}

export const DeleteFailure: Story = {
  parameters: {
    msw: {
      handlers: {
        attachments: createProjectAttachmentsScenario().handlers,
        project: [
          ...createProjectEditHandlers(),
          createProjectDeleteHandler("error"),
          createProjectDetailHandler(),
        ],
      },
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const screen = within(canvasElement.ownerDocument.body)
    await userEvent.click(
      await canvas.findByRole("button", { name: "删除项目" })
    )
    const dialog = within(await screen.findByRole("alertdialog"))
    await userEvent.click(dialog.getByRole("button", { name: "删除项目" }))
    await expect(await dialog.findByRole("alert")).toHaveTextContent(
      "操作未成功"
    )
  },
}

export const DeleteRTL: Story = {
  globals: { locale: "ar" },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const screen = within(canvasElement.ownerDocument.body)
    await userEvent.click(
      await canvas.findByRole("button", { name: "حذف المشروع" })
    )
    const dialog = await screen.findByRole("alertdialog")
    await expect(canvasElement.closest("[dir]"))?.toHaveAttribute("dir", "rtl")
    await waitFor(() =>
      expect(
        within(dialog).getByRole("button", {
          name: "حذف المشروع",
        })
      ).toBeVisible()
    )
    await expect(dialog.getBoundingClientRect().left).toBeGreaterThanOrEqual(0)
    await expect(dialog.getBoundingClientRect().right).toBeLessThanOrEqual(
      window.innerWidth
    )
  },
}

export const EditRefreshKeepsDraft: Story = {
  render: () => <ProjectEditStory refresh />,
  parameters: {
    msw: {
      handlers: {
        attachments: createProjectAttachmentsScenario().handlers,
        project: [
          ...createProjectEditHandlers("refreshDraft"),
          createProjectDetailHandler(),
        ],
      },
    },
  },
  play: async ({ canvasElement }) => {
    const screen = within(canvasElement.ownerDocument.body)
    const dialog = within(await screen.findByRole("dialog"))
    const name = await dialog.findByLabelText("项目名称")
    await userEvent.clear(name)
    await userEvent.type(name, "本地草稿")
    await userEvent.click(
      within(canvasElement).getByRole("button", {
        name: "刷新服务器内容",
        hidden: true,
      })
    )
    await waitFor(() => expect(name).toHaveValue("本地草稿"))
  },
}

export const EditFailureKeepsDraft: Story = {
  render: () => <ProjectEditStory />,
  parameters: {
    msw: {
      handlers: {
        attachments: createProjectAttachmentsScenario().handlers,
        project: [
          ...createProjectEditHandlers("error"),
          createProjectDetailHandler(),
        ],
      },
    },
  },
  play: async ({ canvasElement }) => {
    const screen = within(canvasElement.ownerDocument.body)
    const dialog = within(await screen.findByRole("dialog"))
    const name = await dialog.findByLabelText("项目名称")
    // 字段先挂载；保存仍需等弹层可见和原生项目授权就绪。
    await waitFor(() => {
      const save = dialog.getByRole("button", { name: "保存项目" })
      expect(save).toBeVisible()
      expect(save).toBeEnabled()
    })
    await userEvent.clear(name)
    await userEvent.type(name, "保留草稿")
    await userEvent.click(dialog.getByRole("button", { name: "保存项目" }))
    await expect(await dialog.findByRole("alert")).toHaveTextContent(
      "操作未成功"
    )
    await expect(name).toHaveValue("保留草稿")
  },
}

export const EditRTL: Story = {
  render: () => <ProjectEditStory />,
  globals: { locale: "ar" },
  play: async ({ canvasElement }) => {
    const screen = within(canvasElement.ownerDocument.body)
    await screen.findByRole("dialog")
    await expect(canvasElement.closest("[dir]"))?.toHaveAttribute("dir", "rtl")
    const dialog = await screen.findByRole("dialog")
    await expect(dialog.getBoundingClientRect().left).toBeGreaterThanOrEqual(0)
    await expect(dialog.getBoundingClientRect().right).toBeLessThanOrEqual(
      window.innerWidth
    )
  },
}
