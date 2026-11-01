import { type ReactNode } from "react"

// 只控制展示；服务端仍须对每个操作验证组织权限和资源范围。
export function PermissionGate({
  allowed,
  children,
  denied = null,
}: {
  allowed: boolean
  children: ReactNode
  denied?: ReactNode
}) {
  return allowed ? children : denied
}
