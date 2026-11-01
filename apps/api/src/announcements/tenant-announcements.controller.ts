import { Body, Controller, Get, Param, Post, Query, Res } from '@nestjs/common';
import { ApiOperation, ApiParam, ApiResponse, ApiTags } from '@nestjs/swagger';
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
import type { TenantContext } from '@tenaro/database/tenant';
import {
  CurrentTenant,
  RequireOrganizationMembership,
} from '../tenancy/tenant.guard';
import { binary, uuid } from './announcement-http';
import { AnnouncementMedia } from './announcement-media';
import { Announcements } from './announcements';

@ApiTags('tenant-announcements')
@Controller('organizations/:organizationId/announcements')
@ApiParam({
  name: 'organizationId',
  schema: { type: 'string', format: 'uuid' },
})
@RequireOrganizationMembership()
export class TenantAnnouncementsController {
  constructor(
    private readonly announcements: Announcements,
    private readonly mediaService: AnnouncementMedia,
  ) {}

  @Get()
  @ApiOperation({ operationId: 'listTenantAnnouncements' })
  @ApiResponse({ status: 200, standardSchema: AnnouncementInboxPageSchema })
  list(
    @CurrentTenant() context: TenantContext,
    @Query({ schema: AnnouncementInboxQuerySchema })
    query: AnnouncementInboxQuery,
  ) {
    return this.announcements.tenantInbox(context, 'list', null, query);
  }

  @Get('media/:mediaId')
  @ApiOperation({ operationId: 'getTenantAnnouncementMedia' })
  @ApiResponse({ status: 200, ...binary })
  media(
    @CurrentTenant() context: TenantContext,
    @Param('mediaId', { schema: uuid }) id: string,
    @Query({ schema: AnnouncementMediaQuerySchema })
    query: { versionId: string },
    @Res({ passthrough: true }) response: Response,
  ) {
    return this.mediaService.tenantMedia(
      context,
      id,
      query.versionId,
      response,
    );
  }

  @Get(':announcementId')
  @ApiOperation({ operationId: 'getTenantAnnouncement' })
  @ApiResponse({ status: 200, standardSchema: AnnouncementReadingSchema })
  get(
    @CurrentTenant() context: TenantContext,
    @Param('announcementId', { schema: uuid }) id: string,
  ) {
    return this.announcements.tenantInbox(context, 'get', id, {});
  }

  @Post(':announcementId/read')
  @ApiOperation({ operationId: 'readTenantAnnouncement' })
  @ApiResponse({ status: 201, standardSchema: AnnouncementReadResultSchema })
  read(
    @CurrentTenant() context: TenantContext,
    @Param('announcementId', { schema: uuid }) id: string,
    @Body({ schema: ReadAnnouncementSchema })
    input: z.infer<typeof ReadAnnouncementSchema>,
  ) {
    return this.announcements.tenantInbox(context, 'read', id, input);
  }
}
