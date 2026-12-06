import type { SessionId, UserId } from '@fin-folio/db';
import { toSessionId } from '@fin-folio/db';
import { LoggerFactory, type LoggerService } from '@fin-folio/o11y/nestjs';
import { ConflictException, Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as argon2 from 'argon2';
import type { CookieOptions } from 'express';
import { createHmac, timingSafeEqual } from 'node:crypto';
import type { DbExecutor } from '../common/db.types';
import { AuthRepository, type UserRecord } from './auth.repository';
import type { LoginInput, RegisterInput } from './auth.schemas';
import type { AuthenticatedUser, AuthResult, AuthUserDto, SessionClientMeta } from './auth.types';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SHA256_HEX_REGEX = /^[0-9a-f]{64}$/i;
const PG_UNIQUE_VIOLATION = '23505';
const INVALID_CREDENTIALS_MESSAGE = 'Invalid email or password';

function toSanitizedUser(user: UserRecord): AuthUserDto {
  return {
    id: user.id,
    email: user.email,
    isActive: user.isActive,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

function isPgUniqueViolation(err: unknown): boolean {
  if (typeof err !== 'object' || err === null) return false;
  const directCode = (err as { code?: unknown }).code;
  if (directCode === PG_UNIQUE_VIOLATION) return true;
  const cause = (err as { cause?: unknown }).cause;
  return (
    typeof cause === 'object' &&
    cause !== null &&
    (cause as { code?: unknown }).code === PG_UNIQUE_VIOLATION
  );
}

@Injectable()
export class AuthService {
  private readonly logger: LoggerService;
  private readonly sessionSecret: string;
  private readonly sessionCookieName: string;
  private readonly absoluteExpiryMinutes: number;
  private readonly inactivityTimeoutMinutes: number;
  private readonly isProduction: boolean;

  constructor(
    private readonly authRepository: AuthRepository,
    private readonly configService: ConfigService,
    loggerFactory: LoggerFactory,
  ) {
    this.logger = loggerFactory.create(AuthService.name);
    this.sessionSecret = this.configService.getOrThrow<string>('auth.sessionSecret');
    this.sessionCookieName = this.configService.getOrThrow<string>('auth.sessionCookieName');
    this.absoluteExpiryMinutes = this.configService.getOrThrow<number>(
      'auth.absoluteExpiryMinutes',
    );
    this.inactivityTimeoutMinutes = this.configService.getOrThrow<number>(
      'auth.inactivityTimeoutMinutes',
    );
    this.isProduction = this.configService.getOrThrow<string>('app.env') === 'production';
  }

  getCookieName(): string {
    return this.sessionCookieName;
  }

  getClearCookieOptions(): CookieOptions {
    return {
      httpOnly: true,
      sameSite: 'lax',
      secure: this.isProduction,
      path: '/',
    };
  }

  getCookieOptions(): CookieOptions {
    return {
      ...this.getClearCookieOptions(),
      maxAge: this.absoluteExpiryMinutes * 60 * 1000,
    };
  }

  /**
   * Format an opaque signed cookie value from a session UUID (`<sessionId>.<hmac>`).
   * Verification uses constant-time HMAC comparison so DB leaks alone don't yield valid cookies.
   */
  signSessionId(sessionId: string): string {
    const signature = createHmac('sha256', this.sessionSecret).update(sessionId).digest('hex');
    return `${sessionId}.${signature}`;
  }

  verifySessionToken(rawToken: string | undefined): SessionId | null {
    if (!rawToken) return null;

    const parts = rawToken.split('.');
    if (parts.length !== 2) return null;

    const [sessionId, signatureHex] = parts;
    if (!sessionId || !signatureHex) return null;
    if (!UUID_REGEX.test(sessionId) || !SHA256_HEX_REGEX.test(signatureHex)) return null;

    const expected = createHmac('sha256', this.sessionSecret).update(sessionId).digest();
    const actual = Buffer.from(signatureHex, 'hex');

    if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) {
      return null;
    }

    return toSessionId(sessionId);
  }

  async register(input: RegisterInput, meta: SessionClientMeta): Promise<AuthResult> {
    const passwordHash = await argon2.hash(input.password);

    try {
      const result = await this.authRepository.transaction(async tx => {
        const existingUserId = await this.authRepository.findUserIdByEmail(input.email, tx);
        if (existingUserId) {
          throw new ConflictException('An account with this email already exists');
        }

        const createdUser = await this.authRepository.createUserIdentity(input.email, tx);
        await this.authRepository.createCredentialsAuthAccount(createdUser.id, passwordHash, tx);
        const sessionId = await this.createSessionForUser(createdUser.id, meta, tx);

        return {
          user: toSanitizedUser(createdUser),
          sessionToken: this.signSessionId(sessionId),
        };
      });

      this.logger.info('User registered', { userId: result.user.id });
      return result;
    } catch (err: unknown) {
      if (isPgUniqueViolation(err)) {
        throw new ConflictException('An account with this email already exists');
      }
      throw err;
    }
  }

  async login(input: LoginInput, meta: SessionClientMeta): Promise<AuthResult> {
    const account = await this.authRepository.findCredentialsAccountByEmail(input.email);

    if (!account?.passwordHash) {
      throw new UnauthorizedException(INVALID_CREDENTIALS_MESSAGE);
    }

    const isPasswordValid = await argon2.verify(account.passwordHash, input.password);
    if (!isPasswordValid || !account.isActive) {
      throw new UnauthorizedException(INVALID_CREDENTIALS_MESSAGE);
    }

    const sessionId = await this.createSessionForUser(account.id, meta);

    this.logger.info('User logged in', { userId: account.id });

    return {
      user: toSanitizedUser(account),
      sessionToken: this.signSessionId(sessionId),
    };
  }

  async logout(rawToken: string | undefined): Promise<void> {
    const sessionId = this.verifySessionToken(rawToken);
    if (!sessionId) return;

    await this.authRepository.revokeSessionById(sessionId);
    this.logger.info('User logged out', { sessionId });
  }

  async validateSession(
    rawToken: string | undefined,
    now: Date = new Date(),
  ): Promise<AuthenticatedUser | null> {
    const sessionId = this.verifySessionToken(rawToken);
    if (!sessionId) return null;

    const record = await this.authRepository.findSessionWithUser(sessionId);
    if (!record) return null;

    if (!record.user.isActive) {
      await this.authRepository.revokeSessionById(sessionId, now);
      return null;
    }

    const nowMs = now.getTime();
    const isAbsoluteExpired = nowMs >= record.expiresAt.getTime();
    const inactivityDeadlineMs =
      record.lastActivityAt.getTime() + record.inactivityTimeoutMinutes * 60_000;
    const isInactivityExpired = nowMs >= inactivityDeadlineMs;

    if (isAbsoluteExpired || isInactivityExpired) {
      await this.authRepository.revokeSessionById(sessionId, now);
      this.logger.debug('Session expired and revoked', {
        sessionId,
        reason: isAbsoluteExpired ? 'absolute_expiry' : 'inactivity_timeout',
      });
      return null;
    }

    await this.authRepository.updateSessionLastActivity(sessionId, now);

    return {
      ...toSanitizedUser(record.user),
      sessionId: record.sessionId,
    };
  }

  private createSessionForUser(
    userId: UserId,
    meta: SessionClientMeta,
    executor?: DbExecutor,
  ): Promise<SessionId> {
    const now = new Date();
    const expiresAt = new Date(now.getTime() + this.absoluteExpiryMinutes * 60_000);

    return this.authRepository.createSession(
      {
        userIdentityId: userId,
        absoluteExpiryMinutes: this.absoluteExpiryMinutes,
        inactivityTimeoutMinutes: this.inactivityTimeoutMinutes,
        userAgent: meta.userAgent,
        ipAddress: meta.ipAddress,
        expiresAt,
        lastActivityAt: now,
      },
      executor,
    );
  }
}
