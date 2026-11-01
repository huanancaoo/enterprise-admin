import { Body, Controller, Get, Param, Post, Query, Res } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import type { Response } from 'express';
import {
  AnnouncementInboxPageSchema,
  AnnouncementInboxQuerySchema,
  AnnouncementMediaQuerySchema,
  AnnouncementReadingSchema,
  AnnouncementReadResultSchema,
  ReadAnnouncementSchema,
  type AnnouncementInboxQuery,
} from '@tenaro/contracts';
import { CurrentPlatform, RequirePlatform } from '../platform/platform.guard';
import type { PlatformPrincipal } from '../platform/platform-access.service';
import { binary, requestId, uuid } from './announcement-http';
import { AnnouncementMedia } from './announcement-media';
import { Announcements } from './announcements';

@ApiTags('platform-announcement-inbox')
@Controller('platform/announcement-inbox')
@RequirePlatform()
export class PlatformAnnouncementInboxController {
  constructor(
    private readonly announcements: Announcements,
    private readonly mediaService: AnnouncementMedia,
  ) {}

  @Get()
  @ApiOperation({ operationId: 'listPlatformAnnouncementInbox' })
  @ApiResponse({ status: 200, standardSchema: AnnouncementInboxPageSchema })
  list(
    @CurrentPlatform() actor: PlatformPrincipal,
    @Query({ schema: AnnouncementInboxQuerySchema })
    query: AnnouncementInboxQuery,
    @Res({ passthrough: true }) response: Response,
  ) {
    return this.announcements.inbox(
      actor,
      null,
      'list',
      null,
      query,
      requestId(response),
    );
  }

  @Get('media/:mediaId')
  @ApiOperation({ operationId: 'getPlatformAnnouncementInboxMedia' })
  @ApiResponse({ status: 200, ...binary })
  media(
    @CurrentPlatform() actor: PlatformPrincipal,
    @Param('mediaId', { schema: uuid }) id: string,
    @Query({ schema: AnnouncementMediaQuerySchema })
    query: { versionId: string },
    @Res({ passthrough: true }) response: Response,
  ) {
    return this.mediaService.media(actor, null, id, query.versionId, response);
  }

  @Get(':announcementId')
  @ApiOperation({ operationId: 'getPlatformAnnouncementReading' })
  @ApiResponse({ status: 200, standardSchema: AnnouncementReadingSchema })
  get(
    @CurrentPlatform() actor: PlatformPrincipal,
    @Param('announcementId', { schema: uuid }) id: string,
    @Res({ passthrough: true }) response: Response,
  ) {
    return this.announcements.inbox(
      actor,
      null,
      'get',
      id,
      {},
      requestId(response),
    );
  }

  @Post(':announcementId/read')
  @ApiOperation({ operationId: 'readPlatformAnnouncement' })
  @ApiResponse({ status: 201, standardSchema: AnnouncementReadResultSchema })
  read(
    @CurrentPlatform() actor: PlatformPrincipal,
    @Param('announcementId', { schema: uuid }) id: string,
    @Body({ schema: ReadAnnouncementSchema })
    input: z.infer<typeof ReadAnnouncementSchema>,
    @Res({ passthrough: true }) response: Response,
  ) {
    return this.announcements.inbox(
      actor,
      null,
      'read',
      id,
      input,
      requestId(response),
    );
  }
}
