import { Injectable } from '@nestjs/common';
import {
  type PlatformExportFilters,
  type PlatformUsersQuery,
  type PlatformUsersPage,
  type PlatformUserDetail,
  type PlatformSensitiveProfile,
  type DailyCountSeries,
} from '@tenaro/contracts';
import type { PoolClient } from 'pg';
import type { Identity } from '../../identity/identity.service';
import { AuthRuntime } from '../../identity/auth-runtime';
import type { PlatformPrincipal } from '../platform-access.service';
import { queryPlatformRead } from '../platform-read';

@Injectable()
export class PlatformUsers {
  constructor(private readonly runtime: AuthRuntime) {}

  trend(
    actor: PlatformPrincipal,
    requestId: string,
  ): Promise<DailyCountSeries> {
    return queryPlatformRead(
      this.runtime.pool,
      'SELECT public.get_platform_user_trend($1,$2,$3) AS result',
      [actor.userId, actor.sessionId, requestId],
    );
  }

  list(
    actor: PlatformPrincipal,
    query: PlatformUsersQuery,
    requestId: string,
  ): Promise<PlatformUsersPage> {
    return queryPlatformRead(
      this.runtime.pool,
      'SELECT public.list_platform_users($1,$2,$3,$4,$5,$6) AS result',
      this.listParameters(actor, query, requestId),
    );
  }

  async exportPage(
    actor: Pick<Identity, 'userId' | 'sessionId'>,
    query: PlatformExportFilters & { page?: number; pageSize?: number },
    requestId: string,
    client: PoolClient,
  ): Promise<PlatformUsersPage> {
    // 导出使用独立动作且沿用任务持锁连接；错误交回任务决定重试与结算。
    return (
      await client.query<{ result: PlatformUsersPage }>(
        'SELECT public.export_platform_users_page($1,$2,$3,$4,$5,$6) AS result',
        this.listParameters(
          actor,
          { ...query, page: query.page ?? 1, pageSize: query.pageSize ?? 100 },
          requestId,
        ),
      )
    ).rows[0]?.result;
  }

  private listParameters(
    actor: Pick<Identity, 'userId' | 'sessionId'>,
    query: PlatformExportFilters & { page: number; pageSize: number },
    requestId: string,
  ): unknown[] {
    return [
      actor.userId,
      actor.sessionId,
      query.q ?? null,
      query.page,
      query.pageSize,
      requestId,
    ];
  }

  get(
    actor: PlatformPrincipal,
    userId: string,
    requestId: string,
  ): Promise<PlatformUserDetail> {
    return queryPlatformRead(
      this.runtime.pool,
      'SELECT public.get_platform_user($1,$2,$3,$4) AS result',
      [actor.userId, actor.sessionId, userId, requestId],
    );
  }

  sensitive(
    actor: PlatformPrincipal,
    userId: string,
    purpose: string,
    requestId: string,
  ): Promise<PlatformSensitiveProfile> {
    return queryPlatformRead(
      this.runtime.pool,
      'SELECT public.get_platform_sensitive_profile($1,$2,$3,$4,$5) AS result',
      [actor.userId, actor.sessionId, userId, purpose, requestId],
    );
  }
}
