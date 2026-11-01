import { Controller, Get, Header, Headers, Param, Res } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import {
  ApiErrorSchema,
  OrganizationAccessSchema,
  OrganizationIdSchema,
  OrganizationListSchema,
  OrganizationRoleAccessSchema,
  type OrganizationAccess,
  type OrganizationList,
  type OrganizationRoleAccess,
} from '@tenaro/contracts';
import { fromNodeHeaders } from 'better-auth/node';
import type { Response } from 'express';
import type { IncomingHttpHeaders } from 'node:http';
import { getRequestLanguage } from '../http/request-language';
import { IdentityService } from '../identity/identity.service';
import { OrganizationMembershipAccess } from '../tenancy/organization-membership-access';

@ApiTags('organizations')
@Controller()
export class OrganizationsController {
  constructor(
    private readonly identity: IdentityService,
    private readonly membershipAccess: OrganizationMembershipAccess,
  ) {}

  @Get('me/organizations')
  @ApiOperation({ operationId: 'listMyOrganizations' })
  @ApiResponse({ status: 200, standardSchema: OrganizationListSchema })
  @ApiResponse({ status: 401, standardSchema: ApiErrorSchema })
  @ApiResponse({ status: 503, standardSchema: ApiErrorSchema })
  @ApiResponse({ status: 500, standardSchema: ApiErrorSchema })
  async listMine(
    @Headers() headers: IncomingHttpHeaders,
    @Res({ passthrough: true }) response: Response,
  ): Promise<OrganizationList> {
    const actor = await this.identity.requireIdentity(fromNodeHeaders(headers));
    getRequestLanguage(response).useUserPreference(actor.preferredLocale);
    return this.identity.listMembershipOrganizations(
      actor,
      response.locals.requestId as string,
    );
  }

  @Get('organizations/:organizationId/access')
  @ApiOperation({ operationId: 'getOrganizationAccess' })
  @ApiResponse({ status: 200, standardSchema: OrganizationAccessSchema })
  @ApiResponse({ status: 400, standardSchema: ApiErrorSchema })
  @ApiResponse({ status: 401, standardSchema: ApiErrorSchema })
  @ApiResponse({ status: 403, standardSchema: ApiErrorSchema })
  @ApiResponse({ status: 503, standardSchema: ApiErrorSchema })
  @ApiResponse({ status: 500, standardSchema: ApiErrorSchema })
  async access(
    @Param('organizationId', { schema: OrganizationIdSchema })
    organizationId: string,
    @Headers() headers: IncomingHttpHeaders,
    @Res({ passthrough: true }) response: Response,
  ): Promise<OrganizationAccess> {
    const language = getRequestLanguage(response);
    const actor = await this.identity.requireIdentity(fromNodeHeaders(headers));
    language.useUserPreference(actor.preferredLocale);
    const membership = await this.membershipAccess.resolve(
      actor,
      organizationId,
      response.locals.requestId as string,
      language,
    );
    // 目标组织的偏好解析结果与 HTTP 内容协商分别返回，供界面按语言保留策略使用。
    const effective = language.preferenceResolution;
    return {
      organizationId,
      status: 'ACTIVE',
      authorizationVersion: membership.authorizationVersion,
      effectiveLocale: effective.locale,
      effectiveLocaleSource: effective.source,
    };
  }

  @Get('organizations/:organizationId/role-access')
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({ operationId: 'getOrganizationRoleAccess' })
  @ApiResponse({ status: 200, standardSchema: OrganizationRoleAccessSchema })
  @ApiResponse({ status: 400, standardSchema: ApiErrorSchema })
  @ApiResponse({ status: 401, standardSchema: ApiErrorSchema })
  @ApiResponse({ status: 403, standardSchema: ApiErrorSchema })
  @ApiResponse({ status: 503, standardSchema: ApiErrorSchema })
  @ApiResponse({ status: 500, standardSchema: ApiErrorSchema })
  async roleAccess(
    @Param('organizationId', { schema: OrganizationIdSchema })
    organizationId: string,
    @Headers() headers: IncomingHttpHeaders,
    @Res({ passthrough: true }) response: Response,
  ): Promise<OrganizationRoleAccess> {
    const authHeaders = fromNodeHeaders(headers);
    const actor = await this.identity.requireIdentity(authHeaders);
    // 角色读取只有成员验证成功后才使用用户偏好，保持原有拒绝响应的语言阶段。
    await this.membershipAccess.resolve(
      actor,
      organizationId,
      response.locals.requestId as string,
      getRequestLanguage(response),
    );
    return this.identity.readOrganizationRoleAccess(
      authHeaders,
      organizationId,
    );
  }
}
