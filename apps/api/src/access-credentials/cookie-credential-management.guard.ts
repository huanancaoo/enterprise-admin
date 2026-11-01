import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { fromNodeHeaders } from 'better-auth/node';
import type { IncomingHttpHeaders } from 'node:http';
import { IdentityService } from '../identity/identity.service';
import { AuthRuntime } from '../identity/auth-runtime';

@Injectable()
export class CookieCredentialManagementGuard implements CanActivate {
  constructor(
    private readonly identity: IdentityService,
    private readonly runtime: AuthRuntime,
  ) {}
  async canActivate(context: ExecutionContext) {
    const request = context
      .switchToHttp()
      .getRequest<{ headers: IncomingHttpHeaders; method: string }>();
    if (request.headers['x-api-key']) throw new UnauthorizedException();
    await this.identity.requireIdentity(fromNodeHeaders(request.headers));
    if (
      !['GET', 'HEAD', 'OPTIONS'].includes(request.method) &&
      (!request.headers.origin ||
        !this.runtime.trustedOrigins.includes(request.headers.origin))
    )
      throw new ForbiddenException();
    return true;
  }
}
