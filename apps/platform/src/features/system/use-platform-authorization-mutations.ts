import { useMemo } from "react"
import { useQueryClient, type QueryKey } from "@tanstack/react-query"
import { useRouter } from "@tanstack/react-router"
import { useAuthenticatedSession } from "@tenaro/admin/auth"
import {
  assignPlatformRoleEmployees,
  batchRemovePlatformEmployees,
  createPlatformEmployee,
  createPlatformRole,
  deletePlatformEmployee,
  deletePlatformRole,
  revokePlatformRoleEmployees,
  setPlatformEmployeeRoles,
  setPlatformEmployeeStatus,
  setPlatformRolePermissions,
  setPlatformRoleStatus,
  updatePlatformRole,
} from "@tenaro/api-client"
import { PlatformEmployeeSchema } from "@tenaro/contracts/platform-system"

export function usePlatformAuthorizationMutations() {
  const queryClient = useQueryClient()
  const router = useRouter()
  const userId = useAuthenticatedSession()!.user.id

  return useMemo(() => {
    const scope = (...parts: string[]): QueryKey => [
      "platform",
      userId,
      ...parts,
    ]
    const assignments = [
      scope("employees"),
      scope("employee"),
      scope("role-employees"),
      scope("directory-picker", "employee-candidates"),
    ]
    const roles = [
      scope("roles"),
      scope("role"),
      scope("directory-picker", "employee-form-active:role"),
      scope("directory-selected", "employee-form-active:role"),
      scope("directory-picker", "employee-filter-all:role"),
      scope("directory-selected", "employee-filter-all:role"),
      ...assignments,
    ]

    async function commit<T>(
      write: () => Promise<T>,
      reads: QueryKey[],
      changesCurrentAssignment: boolean
    ): Promise<T> {
      const result = await write()
      // 写入已经提交：先取消旧读取并使所有投影失效，迟到响应不能重建旧任职。
      await Promise.all(
        reads.map(async (queryKey) => {
          await queryClient.cancelQueries({ queryKey })
          await queryClient.invalidateQueries({ queryKey, refetchType: "none" })
        })
      )
      // 允许自我降权；根路由按当前任职决定去向，页面不推算剩余权限。
      if (changesCurrentAssignment) await router.invalidate()
      await Promise.all(
        reads.map((queryKey) => queryClient.invalidateQueries({ queryKey }))
      )
      return result
    }

    return {
      createEmployee: async (
        input: Parameters<typeof createPlatformEmployee>[0]
      ) => {
        const response = await commit(
          () => createPlatformEmployee(input),
          assignments,
          true
        )
        return PlatformEmployeeSchema.parse(response.data)
      },
      removeEmployees: (employeeIds: string[]) =>
        commit(
          async () => {
            if (employeeIds.length === 1)
              await deletePlatformEmployee(employeeIds[0]!)
            else await batchRemovePlatformEmployees({ userIds: employeeIds })
          },
          assignments,
          true
        ),
      setEmployeeRoles: (
        employeeId: string,
        input: Parameters<typeof setPlatformEmployeeRoles>[1]
      ) =>
        commit(
          () => setPlatformEmployeeRoles(employeeId, input),
          assignments,
          true
        ),
      setEmployeeStatus: (
        employeeId: string,
        input: Parameters<typeof setPlatformEmployeeStatus>[1]
      ) =>
        commit(
          () => setPlatformEmployeeStatus(employeeId, input),
          assignments,
          true
        ),
      createRole: (input: Parameters<typeof createPlatformRole>[0]) =>
        commit(() => createPlatformRole(input), roles, false),
      updateRole: (
        roleId: string,
        input: Parameters<typeof updatePlatformRole>[1]
      ) => commit(() => updatePlatformRole(roleId, input), roles, true),
      setRoleStatus: (
        roleId: string,
        input: Parameters<typeof setPlatformRoleStatus>[1]
      ) => commit(() => setPlatformRoleStatus(roleId, input), roles, true),
      removeRole: (roleId: string) =>
        commit(() => deletePlatformRole(roleId), roles, true),
      setRolePermissions: (
        roleId: string,
        input: Parameters<typeof setPlatformRolePermissions>[1]
      ) => commit(() => setPlatformRolePermissions(roleId, input), roles, true),
      assignRoleEmployees: (
        roleId: string,
        input: Parameters<typeof assignPlatformRoleEmployees>[1]
      ) =>
        commit(
          () => assignPlatformRoleEmployees(roleId, input),
          assignments,
          true
        ),
      revokeRoleEmployees: (
        roleId: string,
        input: Parameters<typeof revokePlatformRoleEmployees>[1]
      ) =>
        commit(
          () => revokePlatformRoleEmployees(roleId, input),
          assignments,
          true
        ),
    }
  }, [queryClient, router, userId])
}
