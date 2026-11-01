import { Controller, Get, Header, Param, Query } from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiResponse, ApiTags } from '@nestjs/swagger';
import {
  ApiErrorSchema,
  AuditEventIdSchema,
  AuditEventSchema,
  AuditEventsPageSchema,
  AuditEventsQuerySchema,
  AuditResultSchema,
  OrganizationIdSchema,
  type AuditEvent,
  type AuditEventsPage,
  type AuditEventsQuery,
} from '@tenaro/contracts';
import { CurrentTenant, RequireTenant } from '../tenancy/tenant.guard';
import type { TenantContext } from '@tenaro/database/tenant';
import { OrganizationAuditEvents } from './audit-events';
@ApiTags('organizations')
@Controller()
export class OrganizationAuditEventsController {
  constructor(private readonly auditEvents: OrganizationAuditEvents) {}

  @Get('organizations/:organizationId/audit-events')
  @RequireTenant({ audit: ['read'] })
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({ operationId: 'listOrganizationAuditEvents' })
  @ApiQuery({
    name: 'from',
    required: false,
    type: String,
    format: 'date-time',
  })
  @ApiQuery({ name: 'to', required: false, type: String, format: 'date-time' })
  @ApiQuery({ name: 'actorId', required: false, type: String })
  @ApiQuery({ name: 'eventCode', required: false, type: String })
  @ApiQuery({ name: 'resourceType', required: false, type: String })
  @ApiQuery({ name: 'resourceId', required: false, type: String })
  @ApiQuery({
    name: 'result',
    required: false,
    enum: AuditResultSchema.options,
  })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'pageSize', required: false, type: Number })
  @ApiResponse({ status: 200, standardSchema: AuditEventsPageSchema })
  @ApiResponse({ status: 400, standardSchema: ApiErrorSchema })
  @ApiResponse({ status: 401, standardSchema: ApiErrorSchema })
  @ApiResponse({ status: 403, standardSchema: ApiErrorSchema })
  @ApiResponse({ status: 500, standardSchema: ApiErrorSchema })
  async listAuditEvents(
    @Param('organizationId', { schema: OrganizationIdSchema })
    _organizationId: string,
    @Query({ schema: AuditEventsQuerySchema }) query: AuditEventsQuery,
    @CurrentTenant() context: TenantContext,
  ): Promise<AuditEventsPage> {
    return this.auditEvents.list(context, query);
  }

  @Get('organizations/:organizationId/audit-events/:eventId')
  @RequireTenant({ audit: ['read'] })
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({ operationId: 'getOrganizationAuditEvent' })
  @ApiResponse({ status: 200, standardSchema: AuditEventSchema })
  @ApiResponse({ status: 400, standardSchema: ApiErrorSchema })
  @ApiResponse({ status: 401, standardSchema: ApiErrorSchema })
  @ApiResponse({ status: 403, standardSchema: ApiErrorSchema })
  @ApiResponse({ status: 404, standardSchema: ApiErrorSchema })
  @ApiResponse({ status: 500, standardSchema: ApiErrorSchema })
  async getAuditEvent(
    @Param('organizationId', { schema: OrganizationIdSchema })
    _organizationId: string,
    @Param('eventId', { schema: AuditEventIdSchema }) eventId: string,
    @CurrentTenant() context: TenantContext,
  ): Promise<AuditEvent> {
    return this.auditEvents.get(context, eventId);
  }
}
