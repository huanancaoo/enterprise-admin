import { Injectable, NotFoundException } from '@nestjs/common';
import {
  FileEntryImpactSchema,
  type FileEntryImpact,
  type FileOperationResponse,
  type MoveFileEntry,
  type PurgeFileEntry,
  type RenameFileEntry,
  type RestoreFileEntry,
  type TrashFileEntry,
} from '@tenaro/contracts';
import {
  createTenantRunner,
  type TenantContext,
} from '@tenaro/database/tenant';
import {
  fileRepository,
  type FileEntry,
} from '@tenaro/database/repositories/files';
import { AuthRuntime } from '../identity/auth-runtime';
import {
  AuthorizationService,
  type PermissionRequest,
} from '../authorization/authorization.service';
import { FileOrganizationSession } from './file-organization-session';
import { FileWriteExecutor, type FileWriteScope } from './file-write-executor';
import { createFileWriteObjectPlan } from './file-object-plan';

type PathAction = 'rename' | 'move' | 'trash' | 'restore' | 'purge';
type PathInput =
  | RenameFileEntry
  | MoveFileEntry
  | TrashFileEntry
  | RestoreFileEntry
  | PurgeFileEntry;

export function filePathPermissions(
  kind: FileEntry['kind'],
  action: PathAction,
): PermissionRequest {
  if (action === 'restore' || action === 'purge') return { file: [action] };
  const permission = action === 'trash' ? 'delete' : 'update';
  return kind === 'file' ? { file: [permission] } : { folder: [permission] };
}

@Injectable()
export class FilePathWrites {
  constructor(
    private readonly identity: AuthRuntime,
    private readonly authorization: AuthorizationService,
    private readonly executor: FileWriteExecutor,
    private readonly session: FileOrganizationSession,
  ) {}

  private async entry(context: TenantContext, id: string): Promise<FileEntry> {
    const entry = await createTenantRunner(this.identity.pool)(context, (tx) =>
      fileRepository.findEntry(tx, id),
    );
    if (!entry) throw new NotFoundException();
    return entry;
  }

  async impact(
    context: TenantContext,
    headers: Headers,
    id: string,
    action: 'trash' | 'purge',
  ): Promise<FileEntryImpact> {
    const entry = await this.entry(context, id);
    return this.session.open(context, headers, async (scope) => {
      await this.authorization.requirePermissionInTransaction(
        scope.client,
        headers,
        context.organizationId,
        filePathPermissions(entry.kind, action),
      );
      await scope.recheckActor();
      return FileEntryImpactSchema.parse(
        await fileRepository.entryImpact(scope.tx, id, action),
      );
    });
  }

  async perform(
    context: TenantContext,
    headers: Headers,
    entryId: string,
    action: PathAction,
    input: PathInput,
    batch?: {
      id: string;
      requestHash: string;
      selected: { entryId: string; expectedRevision: number }[];
    },
  ): Promise<FileOperationResponse> {
    const entry = await this.entry(context, entryId);
    const { operationId, ...fields } = input;
    const idempotencyPayload = {
      entryId,
      ...fields,
      ...(batch
        ? { batchId: batch.id, batchRequestHash: batch.requestHash }
        : {}),
    };
    return this.executor.execute(
      context,
      headers,
      {
        id: operationId,
        action,
        idempotencyPayload,
        operationInput: {
          ...idempotencyPayload,
          entryKind: entry.kind,
          ...(batch ? { selected: batch.selected } : {}),
        },
        permissions: filePathPermissions(entry.kind, action),
      },
      (scope) =>
        runPathOperation(
          scope,
          context,
          operationId,
          entryId,
          action,
          input,
          batch,
        ),
    );
  }
}

async function runPathOperation(
  scope: FileWriteScope,
  context: TenantContext,
  operationId: string,
  entryId: string,
  action: PathAction,
  input: PathInput,
  batch?: {
    selected: { entryId: string; expectedRevision: number }[];
  },
): Promise<FileOperationResponse> {
  const { objects } = await scope.write((tx, now) =>
    fileRepository.preparePathOperation(tx, operationId, {
      entryId,
      expectedRevision: input.expectedRevision,
      selected: batch?.selected,
      parentId: 'parentId' in input ? input.parentId : undefined,
      name: 'name' in input ? input.name : undefined,
      now,
    }),
  );
  await scope.storage.ensureOwner(
    { kind: 'organization', id: context.organizationId },
    scope.signal,
  );
  const objectPlan = createFileWriteObjectPlan(context, scope, objects);
  if (action !== 'purge') {
    await objectPlan.prepareTargets();
    await scope.publish((tx, now) =>
      fileRepository.commitPathOperation(tx, operationId, now),
    );
  }
  await objectPlan.removeSources();
  // purge 的物理删除不可撤销，只有删除事实、生命周期和同事务审计都成功后才发布完成。
  return scope.complete(
    action === 'purge'
      ? (tx, now) => fileRepository.commitPathOperation(tx, operationId, now)
      : undefined,
  );
}
