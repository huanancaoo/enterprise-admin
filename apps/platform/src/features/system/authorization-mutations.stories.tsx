import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, userEvent, waitFor, within } from "storybook/test"
import { useTranslation } from "react-i18next"
import {
  createPlatformEmployeesRolesScenario,
  createWorkspaceSessionHandlers,
} from "@tenaro/mocks"
import { EmployeeRoleStory } from "./employees-roles.story-fixture"

function ConcurrentAuthorizationReaders({
  page = "roles",
}: {
  page?: "roles" | "role-employees" | "role-permissions"
}) {
  const { t } = useTranslation(["roles", "employees"])
  return (
    <main className="grid gap-6 lg:grid-cols-2">
      <section aria-label={t("roles:title")}>
        <EmployeeRoleStory page={page} embedded />
      </section>
      <section aria-label={t("employees:profile")}>
        <EmployeeRoleStory page="employee-detail" embedded />
      </section>
      {page === "roles" && (
        <section aria-label={t("roles:permissionsTitle")}>
          <EmployeeRoleStory page="role-permissions" readOnly embedded />
        </section>
      )}
    </main>
  )
}

const fixture = createPlatformEmployeesRolesScenario()
const meta = {
  title: "Platform/System/Authorization changes",
  component: ConcurrentAuthorizationReaders,
  globals: { locale: "en-US" },
  beforeEach: fixture.reset,
  parameters: {
    layout: "fullscreen",
    msw: {
      handlers: [...fixture.handlers, ...createWorkspaceSessionHandlers()],
    },
  },
} satisfies Meta<typeof ConcurrentAuthorizationReaders>
export default meta
type Story = StoryObj<typeof meta>

export const RoleNameReachesAssignmentAndRoleReaders: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const actions = within(canvas.getByRole("region", { name: "Roles" }))
    const employee = within(
      canvas.getByRole("region", { name: "Employee profile" })
    )
    const role = within(
      canvas.getByRole("region", { name: "Role permissions" })
    )
    await employee.findByText("Support")
    await role.findByText("Support")
    await userEvent.click(
      await actions.findByRole("button", { name: "Edit role" })
    )
    const screen = within(canvasElement.ownerDocument.body)
    const dialog = within(await screen.findByRole("dialog"))
    const name = dialog.getByRole("textbox", { name: "Role name" })
    await userEvent.clear(name)
    await userEvent.type(name, "Customer support")
    await userEvent.click(dialog.getByRole("button", { name: "Save" }))
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    await actions.findByText("Customer support")
    await employee.findByText("Customer support")
    await role.findByText("Customer support")
  },
}

export const RevokedAssignmentReachesEmployeeDetail: Story = {
  args: { page: "role-employees" },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const actions = within(canvas.getByRole("region", { name: "Roles" }))
    const employee = within(
      canvas.getByRole("region", { name: "Employee profile" })
    )
    await employee.findByText("Support")
    const link = await actions.findByRole("link", { name: "Mina Chen" })
    await userEvent.click(within(link.closest("tr")!).getByRole("checkbox"))
    await userEvent.click(
      actions.getByRole("button", { name: "Revoke 1 employee assignment" })
    )
    const dialog = within(
      await within(canvasElement.ownerDocument.body).findByRole("dialog")
    )
    await userEvent.click(dialog.getByRole("button", { name: "Revoke" }))
    await waitFor(() => expect(employee.queryByText("Support")).toBeNull())
    await waitFor(() =>
      expect(actions.queryByRole("link", { name: "Mina Chen" })).toBeNull()
    )
    await expect(
      employee.getByRole("heading", { name: "Mina Chen" })
    ).toBeVisible()
  },
}

export const RoleRenamePreservesUnsavedAssignment: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const actions = within(canvas.getByRole("region", { name: "Roles" }))
    const employee = within(
      canvas.getByRole("region", { name: "Employee profile" })
    )
    await userEvent.click(
      await employee.findByRole("button", { name: "Remove Support" })
    )
    await userEvent.click(
      await actions.findByRole("button", { name: "Edit role" })
    )
    const screen = within(canvasElement.ownerDocument.body)
    const dialog = within(await screen.findByRole("dialog"))
    const name = dialog.getByRole("textbox", { name: "Role name" })
    await userEvent.clear(name)
    await userEvent.type(name, "Customer support")
    await userEvent.click(dialog.getByRole("button", { name: "Save" }))
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    await actions.findByText("Customer support")
    // 任职尚未保存；角色投影刷新不能把已移除的角色加回草稿。
    await expect(employee.queryByText("Support")).toBeNull()
    await expect(employee.queryByText("Customer support")).toBeNull()
  },
}

const failure = createPlatformEmployeesRolesScenario("mutationFailure")
export const FailedWriteKeepsDraftAndExistingReaders: Story = {
  beforeEach: failure.reset,
  parameters: {
    msw: {
      handlers: [...failure.handlers, ...createWorkspaceSessionHandlers()],
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const actions = within(canvas.getByRole("region", { name: "Roles" }))
    const employee = within(
      canvas.getByRole("region", { name: "Employee profile" })
    )
    await employee.findByText("Support")
    await userEvent.click(
      await actions.findByRole("button", { name: "Edit role" })
    )
    const dialog = within(
      await within(canvasElement.ownerDocument.body).findByRole("dialog")
    )
    const name = dialog.getByRole("textbox", { name: "Role name" })
    await userEvent.clear(name)
    await userEvent.type(name, "Uncommitted name")
    await userEvent.click(dialog.getByRole("button", { name: "Save" }))
    await dialog.findByRole("alert")
    await expect(name).toHaveValue("Uncommitted name")
    await expect(employee.getByText("Support")).toBeVisible()
    await expect(employee.queryByText("Uncommitted name")).toBeNull()
  },
}
