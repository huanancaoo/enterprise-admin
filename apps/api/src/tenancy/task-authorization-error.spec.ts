import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TaskAuthorizationError } from '@workspace/database/task-tenant';
import type { TenantContext } from '@workspace/database/tenant';
import type { AuthRuntime } from '../identity/auth-runtime';
import { Notifications } from '../notifications/notifications';
import { Webhooks } from '../webhooks/webhooks';
import { rethrowTaskAuthorizationError } from './task-authorization-error';

const { run } = vi.hoisted(() => ({ run: vi.fn() }));
vi.mock('@workspace/database/task-tenant', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@workspace/database/task-tenant')>()),
  createMembershipTenantRunner: () => run,
  createTaskTenantRunner: () => run,
}));

beforeEach(() => {
  run.mockReset();
});

const context: TenantContext = {
  organizationId: 'organization',
  userId: 'user',
  membershipId: 'membership',
  locale: 'en-US',
  requestId: 'request',
};
const runtime = { pool: {} } as AuthRuntime;
const codes = [
  'ACCOUNT_SUSPENDED',
  'AUTHORIZATION_UNAVAILABLE',
  'ORGANIZATION_SUSPENDED',
  'MEMBERSHIP_REQUIRED',
  'PERMISSION_DENIED',
] as const;

describe.each([
  ['notifications', () => new Notifications(runtime).preferences(context)],
  ['webhooks', () => new Webhooks(runtime).list(context)],
] as const)('%s 的授权响应契约', (_name, call) => {
  it.each(codes)('保留 %s 的状态码及响应体', async (code) => {
    run.mockRejectedValue(new TaskAuthorizationError(code));
    await expect(call()).rejects.toMatchObject({
      status: 403,
      response:
        code === 'ORGANIZATION_SUSPENDED'
          ? { code: 'ORGANIZATION_SUSPENDED' }
          : { statusCode: 403, message: 'Forbidden' },
    });
  });

  it('透传非授权异常的原对象', async () => {
    const failure = new Error('database unavailable');
    run.mockRejectedValue(failure);
    await expect(call()).rejects.toBe(failure);
  });
});

describe('任务提交的授权响应契约', () => {
  it.each([
    ['ACCOUNT_SUSPENDED', 403, 'ACCOUNT_SUSPENDED'],
    ['AUTHORIZATION_UNAVAILABLE', 503, 'AUTHORIZATION_UNAVAILABLE'],
    ['ORGANIZATION_SUSPENDED', 403, 'ORGANIZATION_SUSPENDED'],
    ['MEMBERSHIP_REQUIRED', 403, 'FORBIDDEN'],
    ['PERMISSION_DENIED', 403, 'FORBIDDEN'],
  ] as const)('保留 %s 的状态码及错误码', (code, status, responseCode) => {
    expect.assertions(1);
    try {
      rethrowTaskAuthorizationError(new TaskAuthorizationError(code));
    } catch (error) {
      expect(error).toMatchObject({ status, response: { code: responseCode } });
    }
  });

  it('透传非授权异常的原对象', () => {
    expect.assertions(1);
    const failure = new Error('database unavailable');
    try {
      rethrowTaskAuthorizationError(failure);
    } catch (error) {
      expect(error).toBe(failure);
    }
  });
});
