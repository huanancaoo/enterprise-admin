import type { PlatformTask } from "@tenaro/contracts/platform-tasks"

export const platformTaskKeys = {
  scope: (userId: string) => ["platform", userId, "tasks"] as const,
}

export function isPlatformTaskActive(status: PlatformTask["status"]) {
  return status === "pending" || status === "queued" || status === "running"
}
