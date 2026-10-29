import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import {
  type CreateFolder,
  type FileOperationResponse,
} from '@tenaro/contracts';
import type { TenantContext } from '@tenaro/database/tenant';
import { fileRepository } from '@tenaro/database/repositories/files';
import { FileWriteExecutor, type FileWriteScope } from './file-write-executor';

@Injectable()
export class FolderCreation {
  constructor(private readonly executor: FileWriteExecutor) {}

  createFolder(
    context: TenantContext,
    headers: Headers,
    input: CreateFolder,
  ): Promise<FileOperationResponse> {
    const idempotencyPayload = { parentId: input.parentId, name: input.name };
    return this.executor.execute(
      context,
      headers,
      {
        id: input.operationId,
        action: 'create-folder',
        idempotencyPayload,
        // 受理事实先持久化；名称冲突等业务失败也能以同一操作身份查询。
        operationInput: { ...idempotencyPayload, entryId: randomUUID() },
        permissions: { folder: ['create'] },
      },
      (scope) => runCreateFolder(scope, context, input),
    );
  }
}

async function runCreateFolder(
  scope: FileWriteScope,
  context: TenantContext,
  input: { operationId: string; parentId: string; name: string },
): Promise<FileOperationResponse> {
  const entry = {
    id: scope.operation.input.entryId as string,
    parentId: input.parentId,
    name: input.name,
  };
  const plan = await scope.write((tx) =>
    fileRepository.prepareFolder(tx, input.operationId, entry),
  );
  const location = {
    owner: { kind: 'organization' as const, id: context.organizationId },
    area: 'files' as const,
    segments: plan.path,
  };
  await scope.storage.ensureOwner(location.owner, scope.signal);
  await scope.storage.createDirectory(location, scope.signal);
  await scope.write((tx) =>
    fileRepository.recordPreparedObject(
      tx,
      input.operationId,
      plan.objects[0].id,
      { bytes: 0, sha256: null, transientBytes: 0 },
      scope.leaseId,
    ),
  );
  return scope.complete((tx) =>
    fileRepository.commitFolder(tx, input.operationId, entry),
  );
}
