import { ForbiddenException } from '@nestjs/common';
import { TaskAuthorizationError } from '@workspace/database/task-tenant';
import { ApiException } from '../http/api-exception';

// 通知与 Webhook 只公开组织停用，其余授权拒绝保留 Nest 的 403 响应体。
export function rethrowCapabilityAuthorizationError(error: unknown): never {
  if (!(error instanceof TaskAuthorizationError)) throw error;
  if (error.code === 'ORGANIZATION_SUSPENDED')
    throw new ApiException(403, error.code);
  throw new ForbiddenException();
}

export function rethrowTaskAuthorizationError(error: unknown): never {
  if (!(error instanceof TaskAuthorizationError)) throw error;
  if (error.code === 'ACCOUNT_SUSPENDED')
    throw new ApiException(403, error.code);
  if (error.code === 'AUTHORIZATION_UNAVAILABLE')
    throw new ApiException(503, error.code);
  throw new ApiException(
    403,
    error.code === 'ORGANIZATION_SUSPENDED' ? error.code : 'FORBIDDEN',
  );
}
