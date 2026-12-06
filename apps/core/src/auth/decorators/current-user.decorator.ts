import type { ExecutionContext } from '@nestjs/common';
import { createParamDecorator, UnauthorizedException } from '@nestjs/common';
import { ClsServiceManager } from 'nestjs-cls';
import type { AuthClsStore, AuthenticatedRequest, AuthenticatedUser } from '../auth.types';

export const CurrentUser = createParamDecorator(
  (
    field: keyof AuthenticatedUser | undefined,
    ctx: ExecutionContext,
  ): AuthenticatedUser | AuthenticatedUser[keyof AuthenticatedUser] => {
    const cls = ClsServiceManager.getClsService<AuthClsStore>();
    const clsUser = cls.isActive() ? cls.get('user') : undefined;
    const request = ctx.switchToHttp().getRequest<AuthenticatedRequest>();
    const user = clsUser ?? request.user;

    if (!user) {
      throw new UnauthorizedException('Authentication required');
    }

    return field ? user[field] : user;
  },
);
