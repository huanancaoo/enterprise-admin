import type { WorkerConfig } from '@tenaro/jobs';
export type WebhooksConfig = {
  worker: WorkerConfig;
  timeoutMs: number;
  pollIntervalMs: number;
};
export const webhooksConfig = Symbol('webhooksConfig');
