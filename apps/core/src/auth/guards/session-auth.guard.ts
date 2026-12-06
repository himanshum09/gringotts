import { updateContext } from '@fin-folio/o11y/node';
import type { CanActivate, ExecutionContext } from '@nestjs/common';
import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ClsService } from 'nestjs-cls';
import { AuthService } from '../auth.service';
import type { AuthClsStore, AuthenticatedRequest } from '../auth.types';
import { extractSessionCookie } from '../auth.utils';

@Injectable()
export class SessionAuthGuard implements CanActivate {
  constructor(
    private readonly authService: AuthService,
    private readonly cls: ClsService<AuthClsStore>,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const rawToken = extractSessionCookie(request.cookies, this.authService.getCookieName());

    const user = await this.authService.validateSession(rawToken);
    if (!user) {
      throw new UnauthorizedException('Authentication required');
    }

    request.user = user;
    if (this.cls.isActive()) {
      this.cls.set('user', user);
    }
    updateContext({ userId: user.id, contextType: 'authenticated' });

    return true;
  }
}
