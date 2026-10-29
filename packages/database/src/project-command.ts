import { auditRepository } from "./repositories/audit.ts"
import { domainEventRepository } from "./repositories/domain-events.ts"
import { projectRepository } from "./repositories/projects.ts"
import type { TenantTx } from "./tenant.ts"

// 沿用调用方的 TenantTx，让在线附件或导入整批与创建审计、事件共同提交或回滚。
export async function createProject(
  tx: TenantTx,
  input: Parameters<typeof projectRepository.create>[1]
) {
  const project = await projectRepository.create(tx, input)
  const facts = {
    status: project.status,
    contentLocale: project.contentLocale,
  }
  await auditRepository.record(tx, {
    resourceType: "project",
    eventCode: "project.created",
    resourceId: project.id,
    fields: facts,
  })
  await domainEventRepository.record(tx, {
    type: "project.created",
    resourceId: project.id,
    payload: facts,
  })
  return project
}
