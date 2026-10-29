import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react"
import { useQuery } from "@tanstack/react-query"
import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, userEvent, waitFor, within } from "storybook/test"
import { ApiClientError } from "@tenaro/api-client"
import {
  FileVersionDetails,
  FileDownloadButton,
  ProtectedFilePreview,
  fileRequestErrorMessage,
  type FileContentAccess,
  type FileContentTarget,
} from "@tenaro/admin/files"
import type { FileVersionResponse } from "@tenaro/contracts"
import { createFormatter } from "@tenaro/i18n"
import { filePickerImage } from "@tenaro/mocks"
import { Button } from "@tenaro/ui/components/button"

const historical: FileVersionResponse = {
  ...filePickerImage.currentVersion,
  id: "00000000-0000-4000-8000-000000000001",
  bytes: 2048,
  contentType: "text/plain",
  previewKind: "text",
  isCurrent: false,
  createdAt: "2026-10-01T00:00:00.000Z",
  retiredAt: "2026-10-02T00:00:00.000Z",
}
const current: FileVersionResponse = {
  ...historical,
  id: "00000000-0000-4000-8000-000000000002",
  bytes: 4096,
  isCurrent: true,
  createdAt: "2026-10-02T00:00:00.000Z",
  retiredAt: null,
}
const accessContext = createContext<FileContentAccess | null>(null)
function Download({ target }: { target: FileContentTarget }) {
  return (
    <FileDownloadButton target={target} access={useContext(accessContext)!} />
  )
}
function Preview(props: {
  target: FileContentTarget
  contentScopeKey: string
}) {
  return <ProtectedFilePreview {...props} access={useContext(accessContext)!} />
}

function Fixture({
  initialVersionId,
  failure,
}: {
  initialVersionId?: string
  failure?: "error" | "denied"
}) {
  const [versionId, setVersionId] = useState(initialVersionId)
  const [downloaded, setDownloaded] = useState("")
  const [latest, setLatest] = useState(current)
  const element = useRef<HTMLElement>(null)
  const attempts = useRef(0)
  const versions = useQuery({
    queryKey: ["version-details-story", failure],
    queryFn: async () => {
      if (failure && attempts.current++ === 0)
        throw new ApiClientError(failure === "denied" ? 403 : 503, {
          code: failure === "denied" ? "FORBIDDEN" : "FILE_STORAGE_UNAVAILABLE",
          message: "Version read rejected",
          requestId: "version-details-story",
          locale: "en-US",
        })
      return { items: [current, historical] }
    },
  })
  useEffect(() => {
    const root = element.current!
    // 抽屉打开时背景表格不可交互；模拟浏览器前进/后退经路由 adapter 更新版本。
    const navigate = (event: Event) =>
      setVersionId((event as CustomEvent<string>).detail)
    root.addEventListener("route-version-change", navigate)
    return () => root.removeEventListener("route-version-change", navigate)
  }, [])
  const access = useMemo<FileContentAccess>(
    () => ({
      read: async ({ version }) => ({
        data: new Blob([
          (version.id === historical.id
            ? "Historical content"
            : "Current content"
          ).padEnd(version.bytes, " "),
        ]),
      }),
      url: ({ version }) => `/version-details-story/${version.id}`,
      download: async ({ version }) => setDownloaded(version.id),
      onError: () => {},
      errorMessage: fileRequestErrorMessage,
    }),
    []
  )
  // i18next-instrument-ignore
  return (
    <main
      ref={element}
      data-testid="version-details-fixture"
      className="space-y-4 p-6"
    >
      <output aria-label="Selected route version">
        {versionId ?? "current"}
      </output>
      <output aria-label="Downloaded version">{downloaded}</output>
      <Button
        onClick={() => setLatest({ ...current, id: "new-current-version" })}
      >
        Publish new current version
      </Button>
      <accessContext.Provider value={access}>
        <FileVersionDetails
          file={{
            ...filePickerImage,
            name: "Versioned document.txt",
            currentVersion: latest,
          }}
          contentScopeKey="version-details-story"
          versions={versions}
          versionId={versionId}
          onSelectVersion={setVersionId}
          DownloadButton={Download}
          Preview={Preview}
        />
      </accessContext.Provider>
    </main>
  )
}

const meta = {
  title: "Admin/File version details",
  component: Fixture,
  globals: { locale: "en-US" },
} satisfies Meta<typeof Fixture>
export default meta
type Story = StoryObj<typeof meta>
const versionLabel = (version: FileVersionResponse) =>
  createFormatter("en-US").dateTime(new Date(version.createdAt), "UTC")

export const KeepsPreviewAcrossVersionNavigation: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const root = within(canvasElement.ownerDocument.body)
    const oldVersion = await canvas.findByRole("button", {
      name: versionLabel(historical),
    })
    await userEvent.click(oldVersion)
    await expect(
      canvas.getByLabelText("Selected route version")
    ).toHaveTextContent(historical.id)
    await expect(canvas.getAllByText("2 KB")).toHaveLength(2)
    const previewButton = canvas.getByRole("button", {
      name: "Preview",
    })
    await userEvent.click(previewButton)
    const dialog = await root.findByRole("dialog", {
      name: "Versioned document.txt",
    })
    // 正文读取可能早于开场动画；先确认抽屉可见，再验证切换版本不会关闭它。
    await waitFor(() => expect(dialog).toBeVisible())
    await waitFor(() =>
      expect(within(dialog).getByRole("region")).toHaveTextContent(
        "Historical content"
      )
    )
    canvas
      .getByTestId("version-details-fixture")
      .dispatchEvent(
        new CustomEvent("route-version-change", { detail: current.id })
      )
    await waitFor(() =>
      expect(within(dialog).getByRole("region")).toHaveTextContent(
        "Current content"
      )
    )
    await expect(dialog).toBeVisible()
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Download file" })
    )
    await expect(canvas.getByLabelText("Downloaded version")).toHaveTextContent(
      current.id
    )
    await userEvent.click(within(dialog).getByRole("button", { name: "Close" }))
    await waitFor(() =>
      expect(root.queryByRole("dialog")).not.toBeInTheDocument()
    )
    await waitFor(() => expect(previewButton).toHaveFocus())
    await expect(canvas.getAllByText("4 KB")).toHaveLength(2)
    await userEvent.click(oldVersion)
    await userEvent.click(
      canvas.getByRole("button", { name: "Publish new current version" })
    )
    await expect(oldVersion).toHaveAttribute("aria-pressed", "true")
    await userEvent.click(previewButton)
    const reopened = await root.findByRole("dialog", {
      name: "Versioned document.txt",
    })
    await waitFor(() =>
      expect(within(reopened).getByRole("region")).toHaveTextContent(
        "Historical content"
      )
    )
    await userEvent.click(
      within(reopened).getByRole("button", { name: "Close" })
    )
    await waitFor(() =>
      expect(root.queryByRole("dialog")).not.toBeInTheDocument()
    )
  },
}

export const UnavailableFixedVersionDoesNotSelectCurrent: Story = {
  args: { initialVersionId: "unavailable-version" },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await expect(await canvas.findByRole("alert")).toHaveTextContent(/version/i)
    await expect(
      canvas.queryByRole("button", { name: "Preview" })
    ).not.toBeInTheDocument()
    await expect(
      canvas.queryByRole("button", { name: "Download file" })
    ).not.toBeInTheDocument()
    await expect(
      canvas.getByLabelText("Selected route version")
    ).toHaveTextContent("unavailable-version")
    await userEvent.click(
      canvas.getByRole("button", { name: versionLabel(historical) })
    )
    await expect(canvas.getByRole("button", { name: "Preview" })).toBeVisible()
  },
}

export const RetriesVersionReadThroughAdapter: Story = {
  args: { failure: "error" },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await expect(await canvas.findByText("Version read rejected")).toBeVisible()
    await userEvent.click(canvas.getByRole("button", { name: "Retry" }))
    await expect(
      await canvas.findByRole("button", { name: versionLabel(current) })
    ).toHaveAttribute("aria-pressed", "true")
  },
}

export const DeniedReadDoesNotExposeVersions: Story = {
  args: { failure: "denied" },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await expect(await canvas.findByText("Access denied")).toBeVisible()
    await expect(canvas.queryByRole("table")).not.toBeInTheDocument()
    await expect(
      canvas.queryByRole("button", { name: "Preview" })
    ).not.toBeInTheDocument()
  },
}
