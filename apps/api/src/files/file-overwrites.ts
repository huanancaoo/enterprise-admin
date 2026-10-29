import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { FileOperationResponse } from '@tenaro/contracts';
import type { TenantContext } from '@tenaro/database/tenant';
import { fileRepository } from '@tenaro/database/repositories/files';
import { ApiException } from '../http/api-exception';
import { FileWriteExecutor, type FileWriteScope } from './file-write-executor';
import type { OrganizationFileOverwrite } from './file-upload-stream';
import { createFileWriteObjectPlan } from './file-object-plan';
import type { StorageAddress } from './storage/storage';

@Injectable()
export class FileOverwrites {
  constructor(private readonly executor: FileWriteExecutor) {}

  overwrite(
    context: TenantContext,
    headers: Headers,
    fileId: string,
    upload: OrganizationFileOverwrite,
  ): Promise<FileOperationResponse> {
    const { operationId, ...fields } = upload.fields;
    const { idempotencyPayload, operationInput } = newOverwriteInput(
      fileId,
      fields,
      upload.contentType,
    );
    return this.executor.execute(
      context,
      headers,
      {
        id: operationId,
        action: 'overwrite',
        idempotencyPayload,
        operationInput,
        permissions: { file: ['upload', 'update'] },
      },
      (scope) =>
        runOverwrite(scope, context, fileId, operationId, fields, upload),
      {
        signal: upload.signal,
        onReuse: (_operation, signal) => upload.verifyReplay(signal),
      },
    );
  }
}

function newOverwriteInput(
  fileId: string,
  fields: Omit<OrganizationFileOverwrite['fields'], 'operationId'>,
  contentType: string,
) {
  const idempotencyPayload = { fileId, ...fields, contentType };
  return {
    idempotencyPayload,
    operationInput: {
      ...idempotencyPayload,
      versionId: randomUUID(),
      stagingObjectId: randomUUID(),
      archiveObjectId: randomUUID(),
      replacementObjectId: randomUUID(),
      entryKind: 'file' as const,
    },
  };
}

async function runOverwrite(
  scope: FileWriteScope,
  context: TenantContext,
  fileId: string,
  operationId: string,
  fields: Omit<OrganizationFileOverwrite['fields'], 'operationId'>,
  upload: OrganizationFileOverwrite,
): Promise<FileOperationResponse> {
  const operationInput = scope.operation.input;
  const versionId = operationInput.versionId as string;
  const stagingObjectId = operationInput.stagingObjectId as string;
  const archiveObjectId = operationInput.archiveObjectId as string;
  const replacementObjectId = operationInput.replacementObjectId as string;
  const plan = await scope.write(async (tx) => {
    const file = await fileRepository.findEntry(tx, fileId, 'update');
    if (
      !file ||
      file.kind !== 'file' ||
      file.state !== 'active' ||
      !file.parentId
    )
      throw new ApiException(404, 'NOT_FOUND');
    await fileRepository.reserveUpload(tx, operationId, {
      parentId: file.parentId,
      name: file.name,
      declaredBytes: fields.declaredBytes,
      overwriteId: fileId,
      expectedRevision: fields.expectedRevision,
    });
    const versions = await fileRepository.versions(tx, fileId);
    const current = versions.find(
      (version) => version.id === file.currentVersionId,
    );
    if (!current) throw new ApiException(404, 'NOT_FOUND');
    const objects = await fileRepository.addObjects(tx, operationId, [
      {
        id: stagingObjectId,
        entryId: fileId,
        versionId,
        directory: false,
        targetArea: 'staging',
        targetPath: [versionId],
        expectedBytes: fields.declaredBytes,
        expectedSha256: fields.contentSha256,
      },
      {
        id: archiveObjectId,
        entryId: fileId,
        versionId: current.id,
        directory: false,
        sourceArea: current.storageArea,
        sourcePath: current.storagePath,
        targetArea: 'history',
        targetPath: [current.id],
        expectedBytes: current.bytes,
        expectedSha256: current.sha256,
      },
    ]);
    return { file, current, objects };
  });
  const owner = { kind: 'organization' as const, id: context.organizationId };
  const staging: StorageAddress = {
    owner,
    area: 'staging',
    segments: [versionId],
  };
  const objectPlan = createFileWriteObjectPlan(context, scope, plan.objects);
  await scope.storage.ensureOwner(owner, scope.signal);
  const newFacts = await upload.writeTo(scope.storage, staging, scope.signal);
  await scope.write((tx) =>
    fileRepository.recordPreparedObject(
      tx,
      operationId,
      stagingObjectId,
      { ...newFacts, transientBytes: newFacts.bytes },
      scope.leaseId,
    ),
  );
  await objectPlan.replaceSource({
    archiveObjectId,
    stagingObjectId,
    replacementObjectId,
    content: newFacts,
  });
  // 新版本发布后再删除旧源对象；清理失败仍由同一操作继续收敛。
  await scope.publish((tx) =>
    fileRepository.commitUpload(tx, operationId, {
      fileId,
      versionId,
      objectId: replacementObjectId,
      parentId: plan.file.parentId!,
      name: plan.file.name,
      contentType: upload.contentType,
      expectedRevision: fields.expectedRevision,
    }),
  );
  await objectPlan.removeSources();
  return scope.complete();
}
