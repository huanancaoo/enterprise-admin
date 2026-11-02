import { and, eq, sql, type SQL } from "drizzle-orm"
import type { TenantTx } from "../tenant.ts"
import { organization } from "../schema/auth.ts"
import { platformSettings } from "../schema/platform-settings.ts"
import { projects, projectTranslations } from "../schema/projects.ts"
import { auditEvents } from "../schema/audit.ts"

type Locale = typeof projectTranslations.$inferInsert.locale

export type ProjectListInput = {
  page: number
  pageSize: number
  status?: "draft" | "active" | "archived"
  name?: string
  sortBy: "createdAt" | "updatedAt"
  sortOrder: "asc" | "desc"
}
type LocalizedProject = Omit<
  typeof projects.$inferSelect,
  "attachmentsRevision"
> & {
  resolvedLocale: Locale
  name: string
  description: string | null
}
type SerializedLocalizedProject = Omit<
  LocalizedProject,
  "createdAt" | "updatedAt"
> & {
  createdAt: string
  updatedAt: string
  missingBase: boolean
}

function localizedProjects(tx: TenantTx, predicate: SQL = sql``) {
  return sql`
    SELECT p.id, p.organization_id AS "organizationId", p.status,
      p.content_locale AS "contentLocale", p.created_at AS "createdAt", p.updated_at AS "updatedAt",
      CASE WHEN wanted.project_id IS NOT NULL THEN wanted.locale ELSE base.locale END AS "resolvedLocale",
      CASE WHEN wanted.project_id IS NOT NULL THEN wanted.name ELSE base.name END AS name,
      CASE WHEN wanted.project_id IS NOT NULL THEN wanted.description ELSE base.description END AS description,
      base.project_id IS NULL AS "missingBase"
    FROM projects p
    LEFT JOIN project_translations base ON base.organization_id = ${tx.context.organizationId}
      AND base.project_id = p.id AND base.locale = p.content_locale
    LEFT JOIN project_translations wanted ON wanted.organization_id = ${tx.context.organizationId}
      AND wanted.project_id = p.id AND wanted.locale = ${tx.context.locale}
    WHERE p.organization_id = ${tx.context.organizationId} ${predicate}
  `
}

function toLocalizedProject(row: SerializedLocalizedProject): LocalizedProject {
  return {
    id: row.id,
    organizationId: row.organizationId,
    status: row.status,
    contentLocale: row.contentLocale,
    resolvedLocale: row.resolvedLocale,
    name: row.name,
    description: row.description,
    createdAt: new Date(row.createdAt),
    updatedAt: new Date(row.updatedAt),
  }
}

export const projectRepository = {
  async activity(tx: TenantTx) {
    // 从已提交的成功变更事实聚合，删除的项目仍保留历史；不把最后更新时间误当成变更历史。
    const result = await tx.execute<{ date: string; count: number }>(sql`
      WITH bounds AS (
        SELECT (CURRENT_TIMESTAMP AT TIME ZONE 'UTC')::date AS today
      ), counts AS (
        SELECT (${auditEvents.occurredAt} AT TIME ZONE 'UTC')::date AS day,
          count(*)::integer AS count
        FROM ${auditEvents}, bounds w
        WHERE ${auditEvents.organizationId} = ${tx.context.organizationId}
          AND ${auditEvents.scope} = 'tenant'
          AND ${auditEvents.tenantVisible} = true
          AND ${auditEvents.resourceType} = 'project'
          AND ${auditEvents.result} = 'succeeded'
          AND ${auditEvents.occurredAt} >= (w.today - 27)::timestamp AT TIME ZONE 'UTC'
          AND ${auditEvents.occurredAt} < (w.today + 1)::timestamp AT TIME ZONE 'UTC'
        GROUP BY 1
      )
      SELECT to_char(w.today - 27 + day.day_offset, 'YYYY-MM-DD') AS date,
        coalesce(c.count, 0)::integer AS count
      FROM bounds w CROSS JOIN generate_series(0, 27) AS day(day_offset)
      LEFT JOIN counts c ON c.day = w.today - 27 + day.day_offset
      ORDER BY day.day_offset
    `)
    return {
      from: result.rows[0]!.date,
      to: result.rows[27]!.date,
      timeZone: "UTC" as const,
      points: result.rows,
    }
  },
  async defaultLocale(tx: TenantTx) {
    const [row] = await tx
      .select({ locale: organization.defaultLocale })
      .from(organization)
      .where(eq(organization.id, tx.context.organizationId))
    if (!row) throw new Error("Authorized organization is missing")
    if (row.locale) return row.locale
    const [platform] = await tx
      .select({ locale: platformSettings.defaultLocale })
      .from(platformSettings)
      .where(eq(platformSettings.singleton, true))
    if (!platform) throw new Error("Platform locale setting is missing")
    return platform.locale
  },
  async listPage(tx: TenantTx, input: ProjectListInput) {
    const name = input.name?.trim()
    const pattern = name ? `%${name.replace(/[\\%_]/g, "\\$&")}%` : undefined
    const orderColumn =
      input.sortBy === "updatedAt" ? sql`"updatedAt"` : sql`"createdAt"`
    const orderDirection = input.sortOrder === "asc" ? sql`ASC` : sql`DESC`
    // 译文按整条记录选择，不能用 COALESCE(description) 混入基础语言描述。
    // 同一 SQL 同时取得 total 和当前页，越界页仍保留 total。
    const result = await tx.execute<
      SerializedLocalizedProject & { total: number; missing: number }
    >(sql`
      WITH localized AS (
        ${localizedProjects(
          tx,
          input.status ? sql`AND p.status = ${input.status}` : sql``
        )}
      ), filtered AS (
        SELECT * FROM localized ${pattern ? sql`WHERE name ILIKE ${pattern}` : sql``}
      )
      SELECT totals.total, integrity.missing, page.*
      FROM (SELECT count(*)::int AS total FROM filtered) totals
      CROSS JOIN (SELECT count(*)::int AS missing FROM localized WHERE "missingBase") integrity
      LEFT JOIN (
        SELECT * FROM filtered ORDER BY ${orderColumn} ${orderDirection}, id ASC
        LIMIT ${input.pageSize} OFFSET ${(input.page - 1) * input.pageSize}
      ) page ON true
      ORDER BY page.${orderColumn} ${orderDirection}, page.id ASC
    `)
    const first = result.rows[0]!
    // 基础译文是数据不变量；缺失时不能悄悄丢弃项目或显示空名称。
    if (first.missing > 0)
      throw new Error("Project base translation is missing")
    const items: LocalizedProject[] = result.rows
      .filter((row) => row.id !== null)
      .map(toLocalizedProject)
    return {
      items,
      total: first.total,
      page: input.page,
      pageSize: input.pageSize,
    }
  },
  async findLocalized(tx: TenantTx, projectId: string) {
    const result = await tx.execute<SerializedLocalizedProject>(
      localizedProjects(tx, sql`AND p.id = ${projectId}`)
    )
    const row = result.rows[0]
    if (!row) return undefined
    // 详情与列表遵守同一个完整性不变量，不能用缺失内容伪装成 404。
    if (row.missingBase) throw new Error("Project base translation is missing")
    return toLocalizedProject(row)
  },
  async exportMatching(
    tx: TenantTx,
    input: Omit<ProjectListInput, "page" | "pageSize">
  ) {
    const name = input.name?.trim()
    const pattern = name ? `%${name.replace(/[\\%_]/g, "\\$&")}%` : undefined
    const order =
      input.sortBy === "updatedAt" ? sql`"updatedAt"` : sql`"createdAt"`
    const direction = input.sortOrder === "asc" ? sql`ASC` : sql`DESC`
    // 一个数据库快照返回全部匹配结果；跨页循环会在并发编辑时重复或遗漏项目。
    const result = await tx.execute<SerializedLocalizedProject>(sql`
      WITH localized AS (${localizedProjects(tx, input.status ? sql`AND p.status = ${input.status}` : sql``)})
      SELECT * FROM localized ${pattern ? sql`WHERE name ILIKE ${pattern}` : sql``}
      ORDER BY ${order} ${direction}, id ASC
    `)
    if (result.rows.some((row) => row.missingBase))
      throw new Error("Project base translation is missing")
    return result.rows.map(toLocalizedProject)
  },
  async findForUpdate(tx: TenantTx, projectId: string) {
    const [project] = await tx
      .select()
      .from(projects)
      .where(
        and(
          eq(projects.organizationId, tx.context.organizationId),
          eq(projects.id, projectId)
        )
      )
      .for("update")
    return project
  },
  async find(tx: TenantTx, projectId: string) {
    const [project] = await tx
      .select()
      .from(projects)
      .where(
        and(
          eq(projects.organizationId, tx.context.organizationId),
          eq(projects.id, projectId)
        )
      )
    return project
  },
  list(tx: TenantTx) {
    return tx
      .select()
      .from(projects)
      .where(eq(projects.organizationId, tx.context.organizationId))
  },
  translations(tx: TenantTx, projectId: string) {
    return tx
      .select()
      .from(projectTranslations)
      .where(
        and(
          eq(projectTranslations.organizationId, tx.context.organizationId),
          eq(projectTranslations.projectId, projectId)
        )
      )
  },
  async findTranslation(tx: TenantTx, projectId: string, locale: Locale) {
    const [translation] = await tx
      .select()
      .from(projectTranslations)
      .where(
        and(
          eq(projectTranslations.organizationId, tx.context.organizationId),
          eq(projectTranslations.projectId, projectId),
          eq(projectTranslations.locale, locale)
        )
      )
    return translation
  },
  updateStatus(
    tx: TenantTx,
    projectId: string,
    status: typeof projects.$inferInsert.status
  ) {
    return tx
      .update(projects)
      .set({ status, updatedAt: new Date() })
      .where(
        and(
          eq(projects.organizationId, tx.context.organizationId),
          eq(projects.id, projectId)
        )
      )
  },
  advanceAttachmentsRevision(tx: TenantTx, projectId: string) {
    // 仅递增独立附件修订，不回写调用者之前读取的状态或译文。
    return tx
      .update(projects)
      .set({ attachmentsRevision: sql`${projects.attachmentsRevision} + 1` })
      .where(
        and(
          eq(projects.organizationId, tx.context.organizationId),
          eq(projects.id, projectId)
        )
      )
  },
  touch(tx: TenantTx, projectId: string) {
    return tx
      .update(projects)
      .set({ updatedAt: new Date() })
      .where(
        and(
          eq(projects.organizationId, tx.context.organizationId),
          eq(projects.id, projectId)
        )
      )
  },
  upsertTranslation(
    tx: TenantTx,
    input: {
      projectId: string
      locale: Locale
      name: string
      description: string | null
    }
  ) {
    return tx
      .insert(projectTranslations)
      .values({
        ...input,
        name: input.name.trim(),
        organizationId: tx.context.organizationId,
      })
      .onConflictDoUpdate({
        target: [
          projectTranslations.organizationId,
          projectTranslations.projectId,
          projectTranslations.locale,
        ],
        set: { name: input.name.trim(), description: input.description },
      })
  },
  async create(
    tx: TenantTx,
    input: { contentLocale: Locale; name: string; description: string | null }
  ) {
    const [project] = await tx
      .insert(projects)
      .values({
        organizationId: tx.context.organizationId,
        contentLocale: input.contentLocale,
      })
      .returning()
    await tx.insert(projectTranslations).values({
      organizationId: tx.context.organizationId,
      projectId: project!.id,
      locale: input.contentLocale,
      name: input.name.trim(),
      description: input.description,
    })
    return project!
  },
  delete(tx: TenantTx, projectId: string) {
    return tx
      .delete(projects)
      .where(
        and(
          eq(projects.organizationId, tx.context.organizationId),
          eq(projects.id, projectId)
        )
      )
      .returning()
  },
}
