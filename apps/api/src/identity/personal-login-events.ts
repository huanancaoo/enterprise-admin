import { Injectable } from '@nestjs/common';
import {
  type ApiErrorCode,
  type PersonalLoginLogsQuery,
  type LoginLogsPage,
} from '@tenaro/contracts';
import { AuthRuntime } from './auth-runtime';
import type { Identity } from './identity.service';
import { rethrowDatabaseError } from '../http/database-error';
@Injectable()
export class PersonalLoginEvents {
  constructor(private readonly runtime: AuthRuntime) {}

  async list(
    actor: Identity,
    query: PersonalLoginLogsQuery,
    requestId: string,
  ): Promise<LoginLogsPage> {
    try {
      return (
        await this.runtime.pool.query<{ result: LoginLogsPage }>(
          'SELECT public.list_personal_login_logs($1,$2,$3,$4,$5,$6,$7,$8,$9) AS result',
          [
            actor.userId,
            actor.sessionId,
            query.result ?? null,
            query.method ?? null,
            query.from ?? null,
            query.to ?? null,
            query.page,
            query.pageSize,
            requestId,
          ],
        )
      ).rows[0].result;
    } catch (error) {
      const statuses: Partial<Record<ApiErrorCode, number>> = {
        FORBIDDEN: 403,
        UNAUTHENTICATED: 401,
        NOT_FOUND: 404,
        VALIDATION_ERROR: 400,
        ACCOUNT_SUSPENDED: 403,
        LAST_PLATFORM_SUPERADMIN: 409,
        BUILT_IN_ROLE_IMMUTABLE: 403,
        EMAIL_ALREADY_EXISTS: 409,
        VERSION_CONFLICT: 409,
        AUDIT_UNAVAILABLE: 503,
        AUTHORIZATION_UNAVAILABLE: 503,
      };
      rethrowDatabaseError(error, statuses);
    }
  }
}
