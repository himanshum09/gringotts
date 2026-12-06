import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { loginSchema, registerSchema, type LoginInput, type RegisterInput } from './auth.schemas';
import { AuthService } from './auth.service';
import type { AuthenticatedUser, AuthUserDto, SessionClientMeta } from './auth.types';
import { extractSessionCookie } from './auth.utils';
import { CurrentUser } from './decorators/current-user.decorator';
import { SessionAuthGuard } from './guards/session-auth.guard';

function extractClientMeta(req: Request): SessionClientMeta {
  return {
    userAgent: req.get('user-agent') ?? null,
    ipAddress: req.ip ?? null,
  };
}

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('register')
  async register(
    @Body(new ZodValidationPipe(registerSchema)) body: RegisterInput,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AuthUserDto> {
    const { user, sessionToken } = await this.authService.register(body, extractClientMeta(req));
    res.cookie(this.authService.getCookieName(), sessionToken, this.authService.getCookieOptions());
    return user;
  }

  @Post('login')
  @HttpCode(HttpStatus.OK)
  async login(
    @Body(new ZodValidationPipe(loginSchema)) body: LoginInput,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AuthUserDto> {
    const { user, sessionToken } = await this.authService.login(body, extractClientMeta(req));
    res.cookie(this.authService.getCookieName(), sessionToken, this.authService.getCookieOptions());
    return user;
  }

  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response): Promise<void> {
    const cookieName = this.authService.getCookieName();
    const rawToken = extractSessionCookie(req.cookies, cookieName);

    await this.authService.logout(rawToken);
    res.clearCookie(cookieName, this.authService.getClearCookieOptions());
  }

  @Get('me')
  @UseGuards(SessionAuthGuard)
  me(@CurrentUser() user: AuthenticatedUser): AuthUserDto {
    return {
      id: user.id,
      email: user.email,
      isActive: user.isActive,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
    };
  }
}
