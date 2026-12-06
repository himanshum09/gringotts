import { toSessionId, toUserId } from '@fin-folio/db';
import { LoggerFactory } from '@fin-folio/o11y/nestjs';
import { ConflictException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import * as argon2 from 'argon2';
import type { DbExecutor } from '../../common/db.types';
import { AuthRepository } from '../auth.repository';
import { AuthService } from '../auth.service';
import type { SessionClientMeta } from '../auth.types';

const TEST_USER_ID = toUserId('01950000-0000-7000-8000-000000000001');
const TEST_SESSION_ID = toSessionId('01950000-0000-7000-8000-000000000002');
const TEST_EMAIL = 'alice@example.com';
const TEST_CLIENT_META: SessionClientMeta = {
  userAgent: 'jest-test-agent',
  ipAddress: '127.0.0.1',
};

const BASE_CONFIG: Record<string, unknown> = {
  'auth.sessionSecret': 'unit-test-session-secret-32-chars-min',
  'auth.sessionCookieName': 'fin_folio_sid',
  'auth.absoluteExpiryMinutes': 10080,
  'auth.inactivityTimeoutMinutes': 60,
  'app.env': 'test',
};

function createConfigMock(overrides: Record<string, unknown> = {}): ConfigService {
  const values = { ...BASE_CONFIG, ...overrides };
  return {
    getOrThrow: jest.fn((key: string) => {
      if (!(key in values)) {
        throw new Error(`Missing test config key: ${key}`);
      }
      return values[key];
    }),
  } as unknown as ConfigService;
}

function createLoggerFactoryMock(): LoggerFactory {
  return {
    create: jest.fn(() => ({
      debug: jest.fn(),
      info: jest.fn(),
      warn: jest.fn(),
      error: jest.fn(),
    })),
  } as unknown as LoggerFactory;
}

function createAuthRepositoryMock() {
  const fakeTx = {} as DbExecutor;

  return {
    fakeTx,
    transaction: jest.fn(async <T>(fn: (tx: DbExecutor) => Promise<T>): Promise<T> => fn(fakeTx)),
    findUserIdByEmail: jest.fn(),
    createUserIdentity: jest.fn(),
    createCredentialsAuthAccount: jest.fn(),
    createSession: jest.fn(),
    findCredentialsAccountByEmail: jest.fn(),
    findSessionWithUser: jest.fn(),
    updateSessionLastActivity: jest.fn(),
    revokeSessionById: jest.fn(),
  };
}

async function buildAuthService(configOverrides: Record<string, unknown> = {}) {
  const repoMock = createAuthRepositoryMock();
  const moduleRef = await Test.createTestingModule({
    providers: [
      AuthService,
      { provide: AuthRepository, useValue: repoMock },
      { provide: ConfigService, useValue: createConfigMock(configOverrides) },
      { provide: LoggerFactory, useValue: createLoggerFactoryMock() },
    ],
  }).compile();

  return {
    service: moduleRef.get(AuthService),
    repoMock,
  };
}

describe('AuthService', () => {
  const now = new Date('2026-12-06T10:00:00.000Z');
  const baseUser = {
    id: TEST_USER_ID,
    email: TEST_EMAIL,
    isActive: true,
    createdAt: now,
    updatedAt: now,
  };

  describe('register', () => {
    it('atomically creates user, credentials account, and session with hashed password', async () => {
      const { service, repoMock } = await buildAuthService();
      repoMock.findUserIdByEmail.mockResolvedValue(null);
      repoMock.createUserIdentity.mockResolvedValue(baseUser);
      repoMock.createCredentialsAuthAccount.mockResolvedValue(undefined);
      repoMock.createSession.mockResolvedValue(TEST_SESSION_ID);

      const result = await service.register(
        { email: TEST_EMAIL, password: 'correct-horse-battery' },
        TEST_CLIENT_META,
      );

      expect(repoMock.transaction).toHaveBeenCalledTimes(1);
      expect(repoMock.findUserIdByEmail).toHaveBeenCalledWith(TEST_EMAIL, repoMock.fakeTx);
      expect(repoMock.createUserIdentity).toHaveBeenCalledWith(TEST_EMAIL, repoMock.fakeTx);

      const [createdUserId, passwordHash, txArg] = repoMock.createCredentialsAuthAccount.mock
        .calls[0]! as [string, string, DbExecutor];
      expect(createdUserId).toBe(TEST_USER_ID);
      expect(txArg).toBe(repoMock.fakeTx);
      expect(passwordHash).toMatch(/^\$argon2/);
      expect(await argon2.verify(passwordHash, 'correct-horse-battery')).toBe(true);

      expect(repoMock.createSession).toHaveBeenCalledWith(
        expect.objectContaining({
          userIdentityId: TEST_USER_ID,
          userAgent: TEST_CLIENT_META.userAgent,
          ipAddress: TEST_CLIENT_META.ipAddress,
        }),
        repoMock.fakeTx,
      );

      expect(result.user).toEqual(baseUser);
      expect('passwordHash' in result.user).toBe(false);
      expect(service.verifySessionToken(result.sessionToken)).toBe(TEST_SESSION_ID);
    });

    it('throws ConflictException when email already exists', async () => {
      const { service, repoMock } = await buildAuthService();
      repoMock.findUserIdByEmail.mockResolvedValue(TEST_USER_ID);

      await expect(
        service.register({ email: TEST_EMAIL, password: 'password123' }, TEST_CLIENT_META),
      ).rejects.toThrow(ConflictException);
      expect(repoMock.createUserIdentity).not.toHaveBeenCalled();
    });

    it('maps Postgres unique violation (23505) to ConflictException on concurrent registration', async () => {
      const { service, repoMock } = await buildAuthService();
      repoMock.transaction.mockRejectedValueOnce({ cause: { code: '23505' } });

      await expect(
        service.register({ email: TEST_EMAIL, password: 'password123' }, TEST_CLIENT_META),
      ).rejects.toThrow(ConflictException);
    });
  });

  describe('login', () => {
    it('verifies password, creates a session, and returns sanitized user + signed token', async () => {
      const { service, repoMock } = await buildAuthService();
      const passwordHash = await argon2.hash('super-secret-pass');

      repoMock.findCredentialsAccountByEmail.mockResolvedValue({ ...baseUser, passwordHash });
      repoMock.createSession.mockResolvedValue(TEST_SESSION_ID);

      const result = await service.login(
        { email: TEST_EMAIL, password: 'super-secret-pass' },
        TEST_CLIENT_META,
      );

      expect(result.user).toEqual(baseUser);
      expect('passwordHash' in result.user).toBe(false);
      expect(service.verifySessionToken(result.sessionToken)).toBe(TEST_SESSION_ID);
      expect(repoMock.createSession).toHaveBeenCalledTimes(1);
    });

    it('throws identical UnauthorizedException for unknown email, wrong password, and inactive user', async () => {
      const { service, repoMock } = await buildAuthService();
      const passwordHash = await argon2.hash('super-secret-pass');

      // 1. Unknown email
      repoMock.findCredentialsAccountByEmail.mockResolvedValueOnce(null);
      await expect(
        service.login({ email: 'missing@example.com', password: 'any' }, TEST_CLIENT_META),
      ).rejects.toThrow(new UnauthorizedException('Invalid email or password'));

      // 2. Wrong password
      repoMock.findCredentialsAccountByEmail.mockResolvedValueOnce({ ...baseUser, passwordHash });
      await expect(
        service.login({ email: TEST_EMAIL, password: 'wrong-password' }, TEST_CLIENT_META),
      ).rejects.toThrow(new UnauthorizedException('Invalid email or password'));

      // 3. Inactive account with correct password
      repoMock.findCredentialsAccountByEmail.mockResolvedValueOnce({
        ...baseUser,
        isActive: false,
        passwordHash,
      });
      await expect(
        service.login({ email: TEST_EMAIL, password: 'super-secret-pass' }, TEST_CLIENT_META),
      ).rejects.toThrow(new UnauthorizedException('Invalid email or password'));
    });
  });

  describe('validateSession', () => {
    it('returns authenticated user and updates lastActivityAt for a valid session', async () => {
      const { service, repoMock } = await buildAuthService();
      const token = service.signSessionId(TEST_SESSION_ID);
      const checkTime = new Date(now.getTime() + 10 * 60_000);

      repoMock.findSessionWithUser.mockResolvedValue({
        sessionId: TEST_SESSION_ID,
        expiresAt: new Date(now.getTime() + 60 * 60_000),
        lastActivityAt: now,
        inactivityTimeoutMinutes: 30,
        user: baseUser,
      });

      const user = await service.validateSession(token, checkTime);

      expect(user).toEqual({ ...baseUser, sessionId: TEST_SESSION_ID });
      expect(repoMock.updateSessionLastActivity).toHaveBeenCalledWith(TEST_SESSION_ID, checkTime);
      expect(repoMock.revokeSessionById).not.toHaveBeenCalled();
    });

    it('returns null without querying repository when token is missing, malformed, or tampered', async () => {
      const { service, repoMock } = await buildAuthService();
      const validToken = service.signSessionId(TEST_SESSION_ID);
      const tampered = `${validToken.slice(0, -1)}${validToken.endsWith('a') ? 'b' : 'a'}`;

      expect(await service.validateSession(undefined)).toBeNull();
      expect(await service.validateSession('not-a-valid-token')).toBeNull();
      expect(await service.validateSession(`not-a-uuid.${'0'.repeat(64)}`)).toBeNull();
      expect(await service.validateSession(tampered)).toBeNull();
      expect(repoMock.findSessionWithUser).not.toHaveBeenCalled();
    });

    it('revokes session and returns null when absolute expiration has passed', async () => {
      const { service, repoMock } = await buildAuthService();
      const token = service.signSessionId(TEST_SESSION_ID);
      const expiresAt = new Date(now.getTime() + 60 * 60_000);

      repoMock.findSessionWithUser.mockResolvedValue({
        sessionId: TEST_SESSION_ID,
        expiresAt,
        lastActivityAt: new Date(expiresAt.getTime() - 5 * 60_000),
        inactivityTimeoutMinutes: 60,
        user: baseUser,
      });

      const result = await service.validateSession(token, expiresAt);

      expect(result).toBeNull();
      expect(repoMock.revokeSessionById).toHaveBeenCalledWith(TEST_SESSION_ID, expiresAt);
      expect(repoMock.updateSessionLastActivity).not.toHaveBeenCalled();
    });

    it('revokes session and returns null when inactivity timeout has elapsed', async () => {
      const { service, repoMock } = await buildAuthService();
      const token = service.signSessionId(TEST_SESSION_ID);
      const afterInactivity = new Date(now.getTime() + 30 * 60_000);

      repoMock.findSessionWithUser.mockResolvedValue({
        sessionId: TEST_SESSION_ID,
        expiresAt: new Date(now.getTime() + 120 * 60_000),
        lastActivityAt: now,
        inactivityTimeoutMinutes: 30,
        user: baseUser,
      });

      const result = await service.validateSession(token, afterInactivity);

      expect(result).toBeNull();
      expect(repoMock.revokeSessionById).toHaveBeenCalledWith(TEST_SESSION_ID, afterInactivity);
      expect(repoMock.updateSessionLastActivity).not.toHaveBeenCalled();
    });

    it('accepts session just before inactivity deadline and returns null when row is missing', async () => {
      const { service, repoMock } = await buildAuthService();
      const token = service.signSessionId(TEST_SESSION_ID);

      // Missing row in DB
      repoMock.findSessionWithUser.mockResolvedValueOnce(null);
      expect(await service.validateSession(token, now)).toBeNull();

      // 1ms before 30-minute inactivity timeout
      const justBeforeDeadline = new Date(now.getTime() + 30 * 60_000 - 1);
      repoMock.findSessionWithUser.mockResolvedValueOnce({
        sessionId: TEST_SESSION_ID,
        expiresAt: new Date(now.getTime() + 120 * 60_000),
        lastActivityAt: now,
        inactivityTimeoutMinutes: 30,
        user: baseUser,
      });

      const user = await service.validateSession(token, justBeforeDeadline);
      expect(user?.id).toBe(TEST_USER_ID);
      expect(repoMock.updateSessionLastActivity).toHaveBeenCalledWith(
        TEST_SESSION_ID,
        justBeforeDeadline,
      );
    });

    it('revokes session and returns null when user is inactive', async () => {
      const { service, repoMock } = await buildAuthService();
      const token = service.signSessionId(TEST_SESSION_ID);

      repoMock.findSessionWithUser.mockResolvedValue({
        sessionId: TEST_SESSION_ID,
        expiresAt: new Date(now.getTime() + 120 * 60_000),
        lastActivityAt: now,
        inactivityTimeoutMinutes: 30,
        user: { ...baseUser, isActive: false },
      });

      const result = await service.validateSession(token, now);

      expect(result).toBeNull();
      expect(repoMock.revokeSessionById).toHaveBeenCalledWith(TEST_SESSION_ID, now);
    });
  });

  describe('logout & cookie options', () => {
    it('revokes session for a valid token and ignores invalid or missing tokens', async () => {
      const { service, repoMock } = await buildAuthService();
      const token = service.signSessionId(TEST_SESSION_ID);

      await service.logout(undefined);
      await service.logout('invalid.token');
      expect(repoMock.revokeSessionById).not.toHaveBeenCalled();

      await service.logout(token);
      expect(repoMock.revokeSessionById).toHaveBeenCalledWith(TEST_SESSION_ID);
    });

    it('configures httpOnly, sameSite lax, secure by env, and maxAge matching TTL', async () => {
      const { service: testService } = await buildAuthService({
        'app.env': 'test',
        'auth.absoluteExpiryMinutes': 120,
      });
      expect(testService.getCookieOptions()).toEqual({
        httpOnly: true,
        sameSite: 'lax',
        secure: false,
        path: '/',
        maxAge: 120 * 60 * 1000,
      });

      const { service: prodService } = await buildAuthService({
        'app.env': 'production',
        'auth.absoluteExpiryMinutes': 120,
      });
      expect(prodService.getCookieOptions()).toEqual({
        httpOnly: true,
        sameSite: 'lax',
        secure: true,
        path: '/',
        maxAge: 120 * 60 * 1000,
      });
    });
  });
});
