import { Injectable, StreamableFile } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { Readable } from 'node:stream';
import { create as contentDisposition } from 'content-disposition';
import type { Request, Response } from 'express';
import { type TenantContext } from '@tenaro/database/tenant';
import type { PlatformPrincipal } from '../platform/platform-access.service';
import { PlatformFiles } from '../platform-files/platform-files';
import { readAnnouncementUpload } from './announcement-upload';
import { Announcements } from './announcements';
type Actor = Pick<PlatformPrincipal, 'userId' | 'sessionId'>;
@Injectable()
export class AnnouncementMedia {
  constructor(
    private readonly files: PlatformFiles,
    private readonly announcements: Announcements,
  ) {}

  async upload(actor: Actor, request: Request, requestId: string) {
    const input = await readAnnouncementUpload(request);
    try {
      return await this.files.uploadAnnouncement(actor, input, requestId);
    } finally {
      input.source.destroy();
      await input.dispose();
    }
  }

  async media(
    actor: Actor,
    organizationId: string | null,
    id: string,
    versionId: string,
    response: Response,
    management = false,
  ) {
    const requestId = response.locals.requestId as string;
    return this.stream(response, () =>
      management
        ? this.announcements.manage(
            actor,
            'media',
            id,
            { versionId },
            requestId,
          )
        : this.announcements.inbox(
            actor,
            organizationId,
            'media',
            id,
            { versionId },
            requestId,
          ),
    );
  }

  async tenantMedia(
    context: TenantContext,
    id: string,
    versionId: string,
    response: Response,
  ) {
    return this.stream(response, () =>
      this.announcements.tenantInbox(context, 'media', id, { versionId }),
    );
  }

  private async stream(response: Response, authorize: () => Promise<unknown>) {
    const { resource, read } = await this.files.openReference(authorize);
    response.setHeader('Cache-Control', 'private, no-store');
    response.setHeader('X-Content-Type-Options', 'nosniff');
    const body = Readable.from(
      (async function* () {
        const hash = createHash('sha256');
        let bytes = 0;
        for await (const chunk of read.body) {
          const data = Buffer.from(chunk as Uint8Array);
          bytes += data.length;
          if (bytes > resource.bytes)
            throw new Error('RESOURCE_CONTENT_MISMATCH');
          hash.update(data);
          yield data;
        }
        if (bytes !== resource.bytes || hash.digest('hex') !== resource.sha256)
          throw new Error('RESOURCE_CONTENT_MISMATCH');
      })(),
    );
    const close = () => {
      body.destroy();
      read.body.destroy();
    };
    response.once('close', close);
    body.once('close', () => {
      response.removeListener('close', close);
      read.body.destroy();
    });
    return new StreamableFile(body, {
      type: resource.mimeType,
      length: resource.bytes,
      disposition: contentDisposition(resource.name, {
        type: resource.mimeType.startsWith('image/') ? 'inline' : 'attachment',
      }),
    }).setErrorHandler(() => {
      response.destroy();
      close();
    });
  }
}
