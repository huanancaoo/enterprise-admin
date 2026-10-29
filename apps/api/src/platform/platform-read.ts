import type { ApiErrorCode } from '@workspace/contracts';
import type { Pool } from 'pg';
import { rethrowPlatformDatabaseError } from './platform-database-error';

const readErrorStatuses = {
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  VALIDATION_ERROR: 400,
  AUDIT_UNAVAILABLE: 503,
  AUTHORIZATION_UNAVAILABLE: 503,
} satisfies Partial<Record<ApiErrorCode, number>>;

// 审计与用户的交互读取公开同一组错误；任务导出保留持锁连接和原始错误。
export async function queryPlatformRead<T>(
  pool: Pool,
  statement: string,
  values: unknown[],
): Promise<T> {
  try {
    return (await pool.query<{ result: T }>(statement, values)).rows[0].result;
  } catch (error) {
    rethrowPlatformDatabaseError(error, readErrorStatuses);
  }
}
