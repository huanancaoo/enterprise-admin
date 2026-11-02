import { StrictMode, useEffect, useRef, useState } from "react"
import { createRoot } from "react-dom/client"
import { useTranslation } from "react-i18next"
import { UiI18nProvider } from "@tenaro/i18n/react"
import { AdminDirectionProvider } from "@tenaro/ui/workspace"
import type { Meta, StoryObj } from "@storybook/react-vite"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import {
  AnnouncementArticle,
  useAnnouncementReading,
  type AnnouncementReading,
} from "@tenaro/announcements"
import { expect, fn, userEvent, waitFor, within } from "storybook/test"

const firstId = "10000000-0000-4000-8000-000000000001"
const secondId = "10000000-0000-4000-8000-000000000002"
const firstPublication = "20000000-0000-4000-8000-000000000001"
const nextPublication = "20000000-0000-4000-8000-000000000002"
const timestamp = "2026-10-17T10:00:00.000Z"

type Position = {
  user: string
  organization: string
  announcement: string
}

function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (error: unknown) => void
  const promise = new Promise<T>((accept, fail) => {
    resolve = accept
    reject = fail
  })
  return { promise, resolve, reject }
}

function document(id: string): AnnouncementReading {
  return {
    id,
    title: id === firstId ? "First announcement" : "Second announcement",
    type: "notice",
    status: "published",
    audience: "platform",
    version: 1,
    publicationId: firstPublication,
    publishedAt: timestamp,
    createdAt: timestamp,
    updatedAt: timestamp,
    authorName: "Publisher",
    unread: true,
    content: { type: "doc", content: [{ type: "paragraph" }] },
    attachments: [],
  }
}

function createScenario() {
  const documents = new Map([
    [firstId, document(firstId)],
    [secondId, document(secondId)],
  ])
  const requests: (ReturnType<typeof deferred<unknown>> & {
    position: Position
    publicationId: string
  })[] = []
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false, refetchOnWindowFocus: false },
    },
  })
  const positions: Position[] = [
    {
      user: "first-user",
      organization: "first-organization",
      announcement: firstId,
    },
    {
      user: "second-user",
      organization: "second-organization",
      announcement: secondId,
    },
  ]
  return {
    client,
    documents,
    positions,
    requests,
    effects: { setup: fn(), cleanup: fn() },
    load: fn<
      (position: Position, signal: AbortSignal) => Promise<AnnouncementReading>
    >(async (position) => ({ ...documents.get(position.announcement)! })),
    invalidate: fn<(position: Position) => Promise<void>>(async () => {}),
    onMarkError: fn<(position: Position, error: unknown) => void>(),
    markRead(position: Position, publicationId: string) {
      const request = { ...deferred<unknown>(), position, publicationId }
      requests.push(request)
      return request.promise
    },
    complete(index: number) {
      const request = requests[index]!
      const current = documents.get(request.position.announcement)!
      if (current.publicationId === request.publicationId)
        documents.set(current.id, { ...current, unread: false })
      request.resolve({
        publicationId: request.publicationId,
        readAt: timestamp,
      })
    },
  }
}

type Scenario = ReturnType<typeof createScenario>

function ReadingView({
  scenario,
  position,
}: {
  scenario: Scenario
  position: Position
}) {
  const reading = useAnnouncementReading({
    scope: ["announcements", position.user, position.organization],
    announcementId: position.announcement,
    contentScopeKey: [
      position.user,
      position.organization,
      position.announcement,
    ],
    load: (signal) => scenario.load(position, signal),
    markRead: (publicationId) => scenario.markRead(position, publicationId),
    invalidate: () => scenario.invalidate(position),
    resolveImage: async () => new Blob(),
    downloadFile: async () => {},
    getFileErrorMessage: String,
    onMarkError: (error) => scenario.onMarkError(position, error),
  })
  // 场景控件和状态使用固定测试标签，不属于产品翻译目录。
  // i18next-instrument-ignore
  return (
    <>
      <button onClick={() => void reading.query.refetch()}>
        Refresh reading
      </button>
      <button onClick={reading.onMarkRead}>Confirm reading</button>
      <output aria-label="Mark status">
        {reading.readFailed
          ? "failed"
          : reading.markingRead
            ? "pending"
            : "idle"}
      </output>
      {reading.query.isSuccess ? (
        <>
          <output aria-label="Read status">
            {reading.query.data.unread ? "unread" : "read"}
          </output>
          <AnnouncementArticle
            item={reading.query.data}
            ports={reading.ports}
            onBack={() => {}}
            onMarkRead={reading.onMarkRead}
            markingRead={reading.markingRead}
            readError={reading.readFailed ? "Read receipt failed" : undefined}
          />
        </>
      ) : (
        <p>{reading.query.isError ? "Reading failed" : "Loading reading"}</p>
      )}
    </>
  )
}

function ReadingScenario({ scenario }: { scenario: Scenario }) {
  useEffect(() => {
    scenario.effects.setup()
    return () => {
      scenario.effects.cleanup()
    }
  }, [scenario])
  const [index, setIndex] = useState(0)
  const [visible, setVisible] = useState(true)
  const [, renderAgain] = useState(0)
  const position = scenario.positions[index]!
  // i18next-instrument-ignore
  return (
    <>
      <div>
        <button onClick={() => setIndex(0)}>Open first reading</button>
        <button onClick={() => setIndex(1)}>Open second reading</button>
        <button onClick={() => setVisible((current) => !current)}>
          Toggle reader
        </button>
        <button onClick={() => renderAgain((current) => current + 1)}>
          Render again
        </button>
      </div>
      <QueryClientProvider client={scenario.client}>
        {visible && <ReadingView scenario={scenario} position={position} />}
      </QueryClientProvider>
    </>
  )
}

function StrictReadingRoot({ scenario }: { scenario: Scenario }) {
  const container = useRef<HTMLDivElement>(null)
  const { i18n } = useTranslation()
  useEffect(() => {
    // 首次 Effect 重跑只发生在严格根；独立根保留正式组件需要的语言与方向上下文。
    const root = createRoot(container.current!)
    root.render(
      <StrictMode>
        <UiI18nProvider instance={i18n}>
          <AdminDirectionProvider>
            <ReadingScenario scenario={scenario} />
          </AdminDirectionProvider>
        </UiI18nProvider>
      </StrictMode>
    )
    return () => queueMicrotask(() => root.unmount())
  }, [i18n, scenario])
  return <div ref={container} />
}

const meta = {
  title: "Platform/System/Announcement reading",
  globals: { locale: "en-US" },
  parameters: { layout: "padded" },
} satisfies Meta
export default meta
type Story = StoryObj<typeof meta>

function scenarioStory(
  play: (
    canvas: ReturnType<typeof within>,
    scenario: Scenario
  ) => Promise<void>,
  prepare: (scenario: Scenario) => void = () => {},
  strict = false
): Story {
  let current: Scenario
  return {
    render: function RenderReadingScenario() {
      const [scenario] = useState(() => {
        const created = createScenario()
        prepare(created)
        return created
      })
      current = scenario
      return strict ? (
        <StrictReadingRoot scenario={scenario} />
      ) : (
        <ReadingScenario scenario={scenario} />
      )
    },
    play: async ({ canvasElement }) => play(within(canvasElement), current),
  }
}

export const FailureRequiresManualRetry = scenarioStory(
  async (canvas, scenario) => {
    await waitFor(() => expect(scenario.requests).toHaveLength(1))
    scenario.requests[0]!.reject(new Error("read unavailable"))
    await expect(canvas.findByRole("alert")).resolves.toHaveTextContent(
      "Read receipt failed"
    )
    await userEvent.click(canvas.getByRole("button", { name: "Render again" }))
    await userEvent.click(
      canvas.getByRole("button", { name: "Refresh reading" })
    )
    await waitFor(() => expect(scenario.load).toHaveBeenCalledTimes(2))
    await expect(scenario.requests).toHaveLength(1)
    await userEvent.click(canvas.getByRole("button", { name: "Mark as read" }))
    await waitFor(() => expect(scenario.requests).toHaveLength(2))
    scenario.complete(1)
    await waitFor(() =>
      expect(canvas.getByLabelText("Read status")).toHaveTextContent(/^read$/)
    )
    await expect(scenario.invalidate).toHaveBeenCalledTimes(1)
  }
)

export const LateSuccessKeepsNewPublicationUnread = scenarioStory(
  async (canvas, scenario) => {
    await waitFor(() => expect(scenario.requests).toHaveLength(1))
    scenario.documents.set(firstId, {
      ...scenario.documents.get(firstId)!,
      publicationId: nextPublication,
      title: "New publication",
    })
    await userEvent.click(
      canvas.getByRole("button", { name: "Refresh reading" })
    )
    await waitFor(() => expect(scenario.requests).toHaveLength(2))
    scenario.complete(0)
    await waitFor(() => expect(scenario.invalidate).toHaveBeenCalledTimes(1))
    await expect(canvas.getByLabelText("Read status")).toHaveTextContent(
      "unread"
    )
    await expect(canvas.getByLabelText("Mark status")).toHaveTextContent(
      "pending"
    )
    scenario.complete(1)
    await waitFor(() =>
      expect(canvas.getByLabelText("Read status")).toHaveTextContent(/^read$/)
    )
  }
)

export const LateFailureReturnsToItsOriginalAdapter = scenarioStory(
  async (canvas, scenario) => {
    await waitFor(() => expect(scenario.requests).toHaveLength(1))
    await userEvent.click(
      canvas.getByRole("button", { name: "Open second reading" })
    )
    await waitFor(() => expect(scenario.requests).toHaveLength(2))
    const error = new Error("old reader denied")
    scenario.requests[0]!.reject(error)
    scenario.complete(1)
    await waitFor(() =>
      expect(canvas.getByLabelText("Read status")).toHaveTextContent(/^read$/)
    )
    await expect(scenario.onMarkError).toHaveBeenCalledTimes(1)
    await expect(scenario.onMarkError).toHaveBeenCalledWith(
      scenario.positions[0],
      error
    )
    await expect(canvas.queryByRole("alert")).toBeNull()
  }
)

export const LateSuccessRefreshesItsOriginalScope = scenarioStory(
  async (canvas, scenario) => {
    await waitFor(() => expect(scenario.requests).toHaveLength(1))
    await userEvent.click(
      canvas.getByRole("button", { name: "Open second reading" })
    )
    await waitFor(() => expect(scenario.load).toHaveBeenCalledTimes(2))
    scenario.complete(0)
    await waitFor(() => expect(scenario.invalidate).toHaveBeenCalledTimes(1))
    await expect(scenario.invalidate).toHaveBeenLastCalledWith(
      scenario.positions[0]
    )
    await expect(canvas.getByLabelText("Read status")).toHaveTextContent(
      "unread"
    )
  },
  (scenario) => {
    scenario.positions[1]!.announcement = firstId
  }
)

export const ReenteringStartsANewReadingAttempt = scenarioStory(
  async (canvas, scenario) => {
    await waitFor(() => expect(scenario.requests).toHaveLength(1))
    scenario.requests[0]!.reject(new Error("first attempt failed"))
    await waitFor(() => expect(scenario.onMarkError).toHaveBeenCalledTimes(1))
    await userEvent.click(
      canvas.getByRole("button", { name: "Open second reading" })
    )
    await waitFor(() =>
      expect(canvas.getByLabelText("Read status")).toHaveTextContent(/^read$/)
    )
    await userEvent.click(
      canvas.getByRole("button", { name: "Open first reading" })
    )
    await waitFor(() => expect(scenario.requests).toHaveLength(2))
    await expect(scenario.onMarkError).toHaveBeenCalledTimes(1)
    await expect(canvas.getByLabelText("Mark status")).toHaveTextContent(
      "pending"
    )
    scenario.complete(1)
  },
  (scenario) => {
    scenario.documents.get(secondId)!.unread = false
  }
)

export const ConfirmedReadWinsAnOlderGet = scenarioStory(
  async (canvas, scenario) => {
    await waitFor(() => expect(scenario.requests).toHaveLength(1))
    const oldReading = { ...scenario.documents.get(firstId)! }
    const response = deferred<AnnouncementReading>()
    scenario.load.mockImplementationOnce(() => response.promise)
    await userEvent.click(
      canvas.getByRole("button", { name: "Refresh reading" })
    )
    await waitFor(() => expect(scenario.load).toHaveBeenCalledTimes(2))
    scenario.complete(0)
    await waitFor(() =>
      expect(canvas.getByLabelText("Read status")).toHaveTextContent(/^read$/)
    )
    response.resolve(oldReading)
    await waitFor(() => expect(scenario.client.isFetching()).toBe(0))
    await expect(canvas.getByLabelText("Read status")).toHaveTextContent(
      /^read$/
    )
  }
)

export const ConfirmedReadWinsAnotherAttemptFailure = scenarioStory(
  async (canvas, scenario) => {
    await waitFor(() => expect(scenario.requests).toHaveLength(1))
    await userEvent.click(
      canvas.getByRole("button", { name: "Confirm reading" })
    )
    await waitFor(() => expect(scenario.requests).toHaveLength(2))
    scenario.complete(0)
    await waitFor(() =>
      expect(canvas.getByLabelText("Read status")).toHaveTextContent(/^read$/)
    )
    const error = new Error("current authorization denied")
    scenario.requests[1]!.reject(error)
    await waitFor(() => expect(scenario.onMarkError).toHaveBeenCalledTimes(1))
    await waitFor(() =>
      expect(canvas.getByLabelText("Mark status")).toHaveTextContent("idle")
    )
    await expect(canvas.queryByRole("alert")).toBeNull()
    await expect(scenario.onMarkError).toHaveBeenCalledWith(
      scenario.positions[0],
      error
    )
  }
)

export const UnmountedReaderReturnsErrorToItsAdapter = scenarioStory(
  async (canvas, scenario) => {
    await waitFor(() => expect(scenario.requests).toHaveLength(1))
    await userEvent.click(canvas.getByRole("button", { name: "Toggle reader" }))
    const error = new Error("reader already left")
    scenario.requests[0]!.reject(error)
    await waitFor(() => expect(scenario.client.isMutating()).toBe(0))
    await expect(scenario.onMarkError).toHaveBeenCalledTimes(1)
    await expect(scenario.onMarkError).toHaveBeenCalledWith(
      scenario.positions[0],
      error
    )
  }
)

export const StrictModeMarksOnce = scenarioStory(
  async (canvas, scenario) => {
    await waitFor(() => expect(scenario.effects.setup).toHaveBeenCalledTimes(2))
    await expect(scenario.effects.cleanup).toHaveBeenCalledTimes(1)
    await waitFor(() => expect(scenario.requests).toHaveLength(1))
    scenario.complete(0)
    await waitFor(() =>
      expect(canvas.getByLabelText("Read status")).toHaveTextContent(/^read$/)
    )
    await expect(scenario.requests).toHaveLength(1)
  },
  () => {},
  true
)
