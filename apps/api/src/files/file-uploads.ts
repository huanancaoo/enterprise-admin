import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { FileOperationResponse } from '@tenaro/contracts';
import type { TenantContext } from '@tenaro/database/tenant';
import { fileRepository } from '@tenaro/database/repositories/files';
import { ApiException } from '../http/api-exception';
import { FileWriteExecutor, type FileWriteScope } from './file-write-executor';
import type { OrganizationFileUpload } from './file-upload-stream';

@Injectable()
export class FileUploads {
  constructor(private readonly executor: FileWriteExecutor) {}

  upload(
    context: TenantContext,
    headers: Headers,
    upload: OrganizationFileUpload,
  ): Promise<FileOperationResponse> {
    const { operationId, ...fields } = upload.fields;
    const { idempotencyPayload, operationInput } = newUploadInput(
      fields,
      upload.contentType,
    );
    return this.executor.execute(
      context,
      headers,
      {
        id: operationId,
        action: 'upload',
        idempotencyPayload,
        operationInput,
        permissions: { file: ['upload'] },
      },
      (scope) => runUpload(scope, context, operationId, fields, upload),
      {
        signal: upload.signal,
        onReuse: (_operation, signal) => upload.verifyReplay(signal),
      },
    );
  }
}

function newUploadInput(
  fields: Omit<OrganizationFileUpload['fields'], 'operationId'>,
  contentType: string,
) {
  const idempotencyPayload = { ...fields, contentType };
  return {
    idempotencyPayload: { ...idempotencyPayload, contentType },
    operationInput: {
      ...idempotencyPayload,
      contentType,
      fileId: randomUUID(),
      versionId: randomUUID(),
      objectId: randomUUID(),
      entryKind: 'file' as const,
    },
  };
}

async function runUpload(
  scope: FileWriteScope,
  context: TenantContext,
  operationId: string,
  fields: Omit<OrganizationFileUpload['fields'], 'operationId'>,
  upload: OrganizationFileUpload,
): Promise<FileOperationResponse> {
  const operationInput = scope.operation.input;
  const fileId = operationInput.fileId as string;
  const versionId = operationInput.versionId as string;
  const objectId = operationInput.objectId as string;
  const path = await scope.write(async (tx) => {
    await fileRepository.reserveUpload(tx, operationId, fields);
    const folder = await fileRepository.findEntry(tx, fields.parentId);
    if (!folder) throw new ApiException(404, 'NOT_FOUND');
    const path = [...folder.path, fields.name];
    await fileRepository.addObjects(tx, operationId, [
      {
        id: objectId,
        entryId: fileId,
        versionId,
        directory: false,
        targetArea: 'files',
        targetPath: path,
        expectedBytes: fields.declaredBytes,
        expectedSha256: fields.contentSha256,
      },
    ]);
    return path;
  });
  const address = {
    owner: { kind: 'organization' as const, id: context.organizationId },
    area: 'files' as const,
    segments: path,
  };
  await scope.storage.ensureOwner(address.owner, scope.signal);
  const facts = await upload.writeTo(scope.storage, address, scope.signal);
  await scope.write((tx) =>
    fileRepository.recordPreparedObject(
      tx,
      operationId,
      objectId,
      { ...facts, transientBytes: 0 },
      scope.leaseId,
    ),
  );
  return scope.complete((tx) =>
    fileRepository.commitUpload(tx, operationId, {
      fileId,
      versionId,
      objectId,
      parentId: fields.parentId,
      name: fields.name,
      contentType: upload.contentType,
    }),
  );
}
