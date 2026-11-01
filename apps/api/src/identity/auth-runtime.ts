import type { OnApplicationShutdown } from '@nestjs/common';
import { Logger } from '@nestjs/common';
import { redisStorage } from '@better-auth/redis-storage';
import { createDatabase } from '@tenaro/database';
import {
  createAuth,
  getAuthRequestContext,
  type AuthEmailHooks,
} from '@tenaro/database/auth';
import { createHmac } from 'node:crypto';
import { defaultInvitationLimits } from '@tenaro/database/invitation-command';
import Redis from 'ioredis';
import { AuthConfig } from './auth-config';

function suppressable(hooks: AuthEmailHooks): AuthEmailHooks {
  return {
    sendVerificationEmail: async (data) => {
      if (getAuthRequestContext()?.suppressAuthEmail) return;
      await hooks.sendVerificationEmail(data);
    },
    sendResetPassword: async (data) => {
      if (getAuthRequestContext()?.suppressAuthEmail) return;
      await hooks.sendResetPassword(data);
    },
    sendInvitationEmail: async (data) => {
      if (getAuthRequestContext()?.suppressAuthEmail) return;
      await hooks.sendInvitationEmail(data);
    },
  };
}

export class AuthRuntime implements OnApplicationShutdown {
  private readonly logger = new Logger(AuthRuntime.name);
  readonly trustedOrigins: readonly string[];
  readonly pool: ReturnType<typeof createDatabase>['pool'];
  readonly auth: ReturnType<typeof createAuth>;
  readonly invitationLimits: NonNullable<AuthConfig['invitationLimits']>;
  readonly invitationIpHash: (ip?: string) => string;
  private readonly redis: Redis;

  constructor(
    config: AuthConfig,
    emailHooks: (pool: AuthRuntime['pool']) => AuthEmailHooks,
  ) {
    this.invitationLimits = config.invitationLimits ?? defaultInvitationLimits;
    this.invitationIpHash = (ip) =>
      createHmac('sha256', config.secret)
        .update(ip ?? 'internal')
        .digest('hex');
    this.trustedOrigins = [
      new URL(config.baseURL).origin,
      ...config.trustedOrigins,
    ];
    this.pool = createDatabase(config.databaseURL).pool;
    // pg 已移除失效空闲连接；处理事件避免进程退出及原始连接对象泄露。
    this.pool.on('error', (error) => {
      this.logger.error({
        event: 'database.pool.failed',
        errorCode: 'DATABASE_CONNECTION_ERROR',
        errorType: error.name,
      });
    });
    // 与 Pool 一样延迟建连：OpenAPI 导出不触达 Redis。
    this.redis = new Redis(config.redisURL, { lazyConnect: true });
    try {
      // HTTP 的邮件入队与身份共用连接；CLI 显式选择不投递，绝不由缺配置推导。
      this.auth = createAuth(
        this.pool,
        config.baseURL,
        config.secret,
        config.trustedOrigins,
        suppressable(emailHooks(this.pool)),
        redisStorage({ client: this.redis }),
        config.trustedProxies,
        config.github,
        config.invitationLimits,
      );
    } catch (error) {
      this.redis.disconnect();
      void this.pool.end();
      throw error;
    }
  }

  async onApplicationShutdown(): Promise<void> {
    await Promise.all([
      this.pool.end(),
      this.redis.status === 'wait'
        ? Promise.resolve(this.redis.disconnect())
        : this.redis.quit(),
    ]);
  }
}
