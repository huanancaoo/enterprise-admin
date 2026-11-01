import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import {
  AccessCredentialIdSchema,
  AccessCredentialListQuerySchema,
  AccessCredentialListSchema,
  CreateAccessCredentialSchema,
  IssuedAccessCredentialSchema,
  OrganizationIdSchema,
  type AccessCredentialListQuery,
  type CreateAccessCredential,
} from '@tenaro/contracts';
import type { TenantContext } from '@tenaro/database/tenant';
import { fromNodeHeaders } from 'better-auth/node';
import type { IncomingHttpHeaders } from 'node:http';
import {
  CurrentTenant,
  RequireTenant,
  RequireTenantAny,
} from '../tenancy/tenant.guard';
import { AccessCredentials } from './access-credentials';
import { CookieCredentialManagementGuard } from './cookie-credential-management.guard';

@ApiTags('access-credentials')
@Controller('organizations/:organizationId/access-credentials')
@UseGuards(CookieCredentialManagementGuard)
export class AccessCredentialsController {
  constructor(private readonly credentials: AccessCredentials) {}
  @Post()
  @RequireTenant({ integration: ['manage'] })
  @ApiOperation({ operationId: 'createAccessCredential' })
  @ApiResponse({ status: 201, standardSchema: IssuedAccessCredentialSchema })
  issue(
    @Param('organizationId', { schema: OrganizationIdSchema })
    _organizationId: string,
    @Headers() headers: IncomingHttpHeaders,
    @Body({ schema: CreateAccessCredentialSchema })
    input: CreateAccessCredential,
    @CurrentTenant() context: TenantContext,
  ) {
    return this.credentials.issue(context, fromNodeHeaders(headers), input);
  }
  @Get()
  @RequireTenantAny({ integration: ['read'] }, { integration: ['manage'] })
  @ApiOperation({ operationId: 'listAccessCredentials' })
  @ApiResponse({ status: 200, standardSchema: AccessCredentialListSchema })
  list(
    @Param('organizationId', { schema: OrganizationIdSchema })
    _organizationId: string,
    @CurrentTenant() context: TenantContext,
    @Query({ schema: AccessCredentialListQuerySchema })
    query: AccessCredentialListQuery,
  ) {
    return this.credentials.list(context, query);
  }

  @Delete(':credentialId')
  @HttpCode(204)
  @RequireTenant({ integration: ['manage'] })
  @ApiOperation({ operationId: 'revokeAccessCredential' })
  @ApiResponse({ status: 204, description: 'Credential revoked' })
  revoke(
    @Param('organizationId', { schema: OrganizationIdSchema })
    _organizationId: string,
    @Param('credentialId', { schema: AccessCredentialIdSchema })
    credentialId: string,
    @Headers() headers: IncomingHttpHeaders,
    @CurrentTenant() context: TenantContext,
  ) {
    return this.credentials.revoke(
      context,
      fromNodeHeaders(headers),
      credentialId,
    );
  }
}
