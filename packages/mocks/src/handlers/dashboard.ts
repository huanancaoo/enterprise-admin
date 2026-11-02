import { delay, http, HttpResponse } from "msw"
import type { SupportedLocale } from "@tenaro/contracts"
import type { PlatformTask } from "@tenaro/contracts/platform-tasks"
import { organizations, projectFixtures } from "../fixtures/projects"
import { platformOrganizationActor } from "./platform-organizations"
import { taskCenterUser } from "../task-center"
import { createPlatformAccessFixture } from "./platform-access"

function page<T>(items: T[], request: Request) {
  const search = new URL(request.url).searchParams
  const page = Number(search.get("page") ?? 1)
  const pageSize = Number(search.get("pageSize") ?? 20)
  return {
    items: items.slice((page - 1) * pageSize, page * pageSize),
    page,
    pageSize,
    total: items.length,
  }
}
const failure = (status: number, code: string, message: string) =>
  HttpResponse.json(
    { code, message, requestId: "dashboard-story", locale: "en-US" },
    { status }
  )
const occurredAt = (index: number) =>
  new Date(Date.UTC(2026, 9, 31, 10) - index * 86_400_000).toISOString()

function dailySeries(countForDate: (date: string, index: number) => number) {
  const points = Array.from({ length: 28 }, (_, index) => {
    const date = new Date(Date.UTC(2026, 10, 1) - (27 - index) * 86_400_000)
      .toISOString()
      .slice(0, 10)
    return { date, count: countForDate(date, index) }
  })
  return {
    from: points[0]!.date,
    to: points[27]!.date,
    timeZone: "UTC",
    points,
  }
}

export function createPlatformDashboardScenario(
  scenario: "success" | "empty" | "unavailable" | "loading" = "success",
  locale: SupportedLocale = "en-US"
) {
  const reads: {
    resource: string
    pageSize: string | null
    status: string | null
  }[] = []
  const names = [
    "Northstar Studio",
    "Acme Technology",
    "Vertex Design",
    "Atlas Collective",
    "Meridian Labs",
  ]
  const teams = Array.from({ length: 42 }, (_, index) => ({
    id: `b1000000-0000-4000-8000-${String(index + 1).padStart(12, "0")}`,
    name: index < names.length ? names[index]! : `Workspace ${index + 1}`,
    slug: `workspace-${index + 1}`,
    status: index % 6 === 0 ? "SUSPENDED" : "ACTIVE",
    createdAt: occurredAt(Math.floor(index * 0.55)),
    memberCount: 12 + index * 3,
    version: 1,
  }))
  const people = Array.from({ length: 71 }, (_, index) => ({
    userId: `b2000000-0000-4000-8000-${String(index + 1).padStart(12, "0")}`,
    name: ["Alex Morgan", "Sam Chen", "Taylor Wilson"][index % 3]!,
    maskedEmail: `u***${index + 1}@example.test`,
    emailVerified: true,
    lockedUntil: null,
    createdAt: occurredAt(Math.floor(index * 0.36)),
    organizationCount: 1,
    status: "active",
    version: 1,
  }))
  const taskStatuses = [
    "running",
    "completed",
    "completed",
    "queued",
    "failed",
    "completed",
    "completed",
    "completed",
  ] as const
  const tasks: PlatformTask[] = taskStatuses.map((status, index) => ({
    id: `b3000000-0000-4000-8000-${String(index + 1).padStart(12, "0")}`,
    actorId: platformOrganizationActor.id,
    kind: index === 2 ? "employee-import" : "export",
    resource: ["users", "organizations", "employees", "audit-events"][
      index % 4
    ]!,
    status,
    createdAt: occurredAt(index),
    updatedAt: occurredAt(index),
    errorCode: status === "failed" ? "EXECUTION_FAILED" : null,
    result: null,
    resultAvailable: false,
  }))
  return {
    reads,
    reset: () => {
      reads.length = 0
    },
    handlers: [
      ...["organizations", "users"].map((resource) =>
        http.get(`*/api/v1/platform/${resource}/trend`, async () => {
          reads.push({ resource, pageSize: null, status: null })
          if (resource === "organizations") {
            if (scenario === "loading") await delay("infinite")
            if (scenario === "unavailable")
              return failure(
                503,
                "AUTHORIZATION_UNAVAILABLE",
                "Statistics unavailable"
              )
          }
          const items = resource === "organizations" ? teams : people
          return HttpResponse.json(
            dailySeries((date) =>
              scenario === "empty"
                ? 0
                : items.filter((item) => item.createdAt.startsWith(date)).length
            )
          )
        })
      ),
      http.get("*/api/v1/me/preferences", () =>
        HttpResponse.json({
          preferredLocale: null,
          version: 1,
          effectiveLocale: locale,
          effectiveLocaleSource: "request",
        })
      ),
      http.get("*/api/v1/me/platform", () =>
        HttpResponse.json({
          ...createPlatformAccessFixture(platformOrganizationActor.id),
          permissions: [
            "platform.organization:read",
            "platform.user:read",
            "platform.task:read",
            "platform.file:read",
          ],
        })
      ),
      ...["organizations", "users", "tasks"].map((resource) =>
        http.get(`*/api/v1/platform/${resource}`, async ({ request }) => {
          const search = new URL(request.url).searchParams
          reads.push({
            resource,
            pageSize: search.get("pageSize"),
            status: search.get("status"),
          })
          if (resource === "organizations") {
            if (scenario === "loading") await delay("infinite")
            if (scenario === "unavailable")
              return failure(
                503,
                "AUTHORIZATION_UNAVAILABLE",
                "Statistics unavailable"
              )
            const filtered = search.has("status")
              ? teams.filter((team) => team.status === search.get("status"))
              : teams
            return HttpResponse.json(
              page(scenario === "empty" ? [] : filtered, request)
            )
          }
          return HttpResponse.json(
            resource === "users"
              ? page(scenario === "empty" ? [] : people, request)
              : page(scenario === "empty" ? [] : tasks, request)
          )
        })
      ),
    ],
  }
}

export function createTenantDashboardScenario(
  scenario: "success" | "empty" | "forbidden" | "loading" = "success",
  locale: SupportedLocale = "en-US"
) {
  let downgraded = false
  const people = [
    {
      id: "member-1",
      userId: taskCenterUser.id,
      role: "owner",
      createdAt: occurredAt(0),
      user: { name: "Alex Morgan", email: "alex@example.test" },
    },
    {
      id: "member-2",
      userId: "a412b4c5-8111-4111-a111-555555555555",
      role: "admin",
      createdAt: occurredAt(1),
      user: { name: "Sam Chen", email: "sam@example.test" },
    },
    {
      id: "member-3",
      userId: "a412b4c5-8111-4111-a111-666666666666",
      role: "member",
      createdAt: occurredAt(2),
      user: { name: "Taylor Wilson", email: "taylor@example.test" },
    },
  ]
  const tasks = Array.from({ length: 9 }, (_, index) => ({
    id: `b4000000-0000-4000-8000-${String(index + 1).padStart(12, "0")}`,
    source: ["business", "file-upload", "business", "file-path"][index % 4],
    type: ["projects.export", "upload", "projects.import", "move"][index % 4],
    actorId: index === 0 ? taskCenterUser.id : people[1]!.userId,
    status: ["completed", "running", "failed", "completed"][index % 4],
    states: null,
    createdAt: occurredAt(index),
    updatedAt: occurredAt(index),
    resultAvailable: false,
    errorCode: null,
  }))
  return {
    reset: () => {
      downgraded = false
    },
    downgrade: () => {
      downgraded = true
    },
    handlers: [
      http.get(
        "*/api/v1/organizations/:organizationId/projects/activity",
        async ({ params }) => {
          if (scenario === "loading") await delay("infinite")
          if (scenario === "forbidden")
            return failure(403, "FORBIDDEN", "Forbidden")
          return HttpResponse.json(
            dailySeries((_, index) =>
              scenario === "empty" ||
              params.organizationId !== organizations[0].id
                ? 0
                : [2, 4, 1, 7, 5, 0, 0][index % 7]! + Math.floor(index / 7)
            )
          )
        }
      ),
      http.get("*/api/v1/organizations/:organizationId/access", ({ params }) =>
        HttpResponse.json({
          organizationId: params.organizationId,
          status: "ACTIVE",
          authorizationVersion: downgraded ? 2 : 1,
          effectiveLocale: locale,
        })
      ),
      http.get(
        "*/api/v1/organizations/:organizationId/projects",
        async ({ params, request }) => {
          if (scenario === "loading") await delay("infinite")
          if (scenario === "forbidden")
            return failure(403, "FORBIDDEN", "Forbidden")
          const search = new URL(request.url).searchParams
          const locale = request.headers.get(
            "accept-language"
          ) as SupportedLocale
          let projects =
            scenario === "empty" ||
            params.organizationId !== organizations[0].id
              ? []
              : projectFixtures(organizations[0].id, locale)
          if (search.has("status"))
            projects = projects.filter(
              (project) => project.status === search.get("status")
            )
          projects.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
          return HttpResponse.json(page(projects, request))
        }
      ),
      http.get("*/api/auth/organization/list-members", ({ request }) => {
        const search = new URL(request.url).searchParams
        return HttpResponse.json({
          members:
            scenario === "empty"
              ? []
              : people.slice(0, Number(search.get("limit") ?? 20)),
          total: scenario === "empty" ? 0 : people.length,
        })
      }),
      http.get(
        "*/api/v1/organizations/:organizationId/task-center",
        ({ request }) =>
          HttpResponse.json({
            ...page(
              scenario === "empty"
                ? []
                : downgraded
                  ? tasks.filter((task) => task.actorId === taskCenterUser.id)
                  : tasks,
              request
            ),
            visibility: downgraded ? "own" : "organization",
          })
      ),
    ],
  }
}
