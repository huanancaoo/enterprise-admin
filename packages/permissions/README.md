# @tenaro/permissions

租户与平台的代码动作目录。租户动作和内置组织角色声明位于 [src/index.ts](src/index.ts)，平台动作和可委派权限位于 [src/platform.ts](src/platform.ts)，均从包根导出。

- `projectActions`、文件与文件夹动作、`permissionStatements` 供认证配置定义租户动作集合；`delegableRolePermissions` 限定自定义组织角色可授予的动作。
- `ProjectAction` / `ProjectPermission` / `PermissionRequest` 供租户调用方约束动作类型；`platformPermissionStatements` / `PlatformPermission` / `delegablePlatformPermissions` 定义平台动作及可委派范围。
- 组织角色、动态角色及成员授予仍由 Better Auth 管理；本包不存储角色或成员关系。

本包声明权限，不执行导出或其他业务操作。项目导入导出由 API 与独立 Worker 执行，见 [Worker 指南](../../docs/guides/worker.md)。客户端引用目录不构成授权证明；租户 API 执行 `RequireTenant`，资源修改在 TenantTx 中完成查权、锁定和审计，平台 API 按当前任职与具体动作授权。
