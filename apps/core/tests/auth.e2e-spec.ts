import type { Db } from '@fin-folio/db';
import { and, eq, inArray, isNull, session, userAuthAccount, userIdentity } from '@fin-folio/db';
import { DB } from '@fin-folio/db/nestjs';
import type { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import type { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { AuthService } from '../src/auth/auth.service';

interface AuthResponseBody {
  id: string;
  email: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  passwordHash?: string;
}

function getSetCookies(headers: Record<string, unknown>): string[] {
  const raw = headers['set-cookie'];
  if (Array.isArray(raw)) {
    return raw.filter((item): item is string => typeof item === 'string');
  }
  return typeof raw === 'string' ? [raw] : [];
}

function extractCookiePair(setCookies: string[], cookieName: string): string {
  const match = setCookies.find(cookie => cookie.startsWith(`${cookieName}=`));
  if (!match) {
    throw new Error(`Expected Set-Cookie header for ${cookieName}`);
  }
  const pair = match.split(';')[0];
  if (!pair) {
    throw new Error(`Malformed Set-Cookie header: ${match}`);
  }
  return pair;
}

describe('AuthController (e2e)', () => {
  let app: INestApplication<App>;
  let db: Db;
  let authService: AuthService;
  const createdUserIds: string[] = [];
  const runId = randomUUID().slice(0, 8);
  const primaryEmail = `Auth.E2E.${runId}@Example.com`;
  const normalizedEmail = primaryEmail.toLowerCase();
  const password = 'Correct-Horse-Battery-99';

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication({ bufferLogs: true });
    configureApp(app);
    await app.init();

    db = app.get<Db>(DB);
    authService = app.get(AuthService);
  });

  afterAll(async () => {
    if (createdUserIds.length > 0) {
      await db.delete(userIdentity).where(inArray(userIdentity.id, createdUserIds));
    }
    await app.close();
  });

  it('registers, authenticates /me, logs out, and logs back in with HTTP-only session cookies', async () => {
    const cookieName = authService.getCookieName();
    const agent = request.agent(app.getHttpServer());

    // 1. Validation error via ZodValidationPipe
    await agent
      .post('/api/auth/register')
      .send({ email: 'not-an-email', password: 'short' })
      .expect(400);

    // 2. Register user -> 201 + HTTP-only cookie + sanitized user
    const registerRes = await agent
      .post('/api/auth/register')
      .send({ email: `  ${primaryEmail}  `, password })
      .expect(201);

    const registeredUser = registerRes.body as AuthResponseBody;
    createdUserIds.push(registeredUser.id);

    expect(registeredUser.email).toBe(normalizedEmail);
    expect(registeredUser.isActive).toBe(true);
    expect(registeredUser.passwordHash).toBeUndefined();
    expect(registeredUser.id).toBeTruthy();

    const registerCookies = getSetCookies(registerRes.headers);
    const rawSetCookie = registerCookies.find(c => c.startsWith(`${cookieName}=`));
    expect(rawSetCookie).toBeDefined();
    expect(rawSetCookie).toContain('HttpOnly');
    expect(rawSetCookie).toContain('SameSite=Lax');
    expect(rawSetCookie).toContain('Path=/');
    expect(rawSetCookie).toContain('Max-Age=');

    const capturedCookiePair = extractCookiePair(registerCookies, cookieName);

    // Verify DB records created atomically
    const [authAccount] = await db
      .select()
      .from(userAuthAccount)
      .where(eq(userAuthAccount.userIdentityId, registeredUser.id));
    expect(authAccount).toBeDefined();
    expect(authAccount?.provider).toBe('credentials');
    expect(authAccount?.passwordHash).toMatch(/^\$argon2/);

    const [initialSession] = await db
      .select()
      .from(session)
      .where(eq(session.userIdentityId, registeredUser.id));
    expect(initialSession).toBeDefined();

    // 3. Duplicate registration -> 409 Conflict
    await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({ email: normalizedEmail, password })
      .expect(409);

    // 4. GET /api/auth/me without cookie -> 401
    await request(app.getHttpServer()).get('/api/auth/me').expect(401);

    // 5. GET /api/auth/me with tampered cookie -> 401
    await request(app.getHttpServer())
      .get('/api/auth/me')
      .set('Cookie', `${capturedCookiePair.slice(0, -1)}x`)
      .expect(401);

    // 6. GET /api/auth/me with valid cookie -> 200 & updates lastActivityAt
    await new Promise(resolve => setTimeout(resolve, 20));
    const meRes = await agent.get('/api/auth/me').expect(200);
    expect((meRes.body as AuthResponseBody).id).toBe(registeredUser.id);
    expect((meRes.body as AuthResponseBody).email).toBe(normalizedEmail);

    const [updatedSession] = await db
      .select()
      .from(session)
      .where(eq(session.id, initialSession!.id));
    expect(updatedSession).toBeDefined();
    expect(updatedSession!.lastActivityAt.getTime()).toBeGreaterThan(
      initialSession!.lastActivityAt.getTime(),
    );

    // 7. POST /api/auth/logout -> 204, clears cookie, soft-revokes session row (revokedAt set)
    const logoutRes = await agent.post('/api/auth/logout').expect(204);
    const logoutCookies = getSetCookies(logoutRes.headers);
    const clearedCookie = logoutCookies.find(c => c.startsWith(`${cookieName}=`));
    expect(clearedCookie).toBeDefined();
    expect(clearedCookie).toContain(`${cookieName}=;`);

    const [revokedSession] = await db
      .select()
      .from(session)
      .where(eq(session.id, initialSession!.id));
    expect(revokedSession).toBeDefined();
    expect(revokedSession!.revokedAt).toBeInstanceOf(Date);

    // 8. GET /api/auth/me after logout (both via agent and replaying old cookie) -> 401
    await agent.get('/api/auth/me').expect(401);
    await request(app.getHttpServer())
      .get('/api/auth/me')
      .set('Cookie', capturedCookiePair)
      .expect(401);

    // Idempotent logout without cookie -> 204
    await request(app.getHttpServer()).post('/api/auth/logout').expect(204);

    // 9. POST /api/auth/login -> generic 401 for unknown email & wrong password
    const unknownLoginRes = await agent
      .post('/api/auth/login')
      .send({ email: `unknown.${runId}@example.com`, password })
      .expect(401);
    const wrongPassRes = await agent
      .post('/api/auth/login')
      .send({ email: normalizedEmail, password: 'Wrong-Password-123' })
      .expect(401);
    expect((unknownLoginRes.body as { message: string }).message).toBe(
      (wrongPassRes.body as { message: string }).message,
    );

    // 10. POST /api/auth/login with valid credentials -> 200 + cookie -> /me 200
    const loginRes = await agent
      .post('/api/auth/login')
      .send({ email: primaryEmail, password })
      .expect(200);
    expect((loginRes.body as AuthResponseBody).id).toBe(registeredUser.id);
    expect((loginRes.body as AuthResponseBody).passwordHash).toBeUndefined();

    const meAfterLogin = await agent.get('/api/auth/me').expect(200);
    expect((meAfterLogin.body as AuthResponseBody).id).toBe(registeredUser.id);
  });

  it('rejects and revokes sessions past inactivity timeout or absolute expiration', async () => {
    const email = `expiry.${runId}@example.com`;
    const agent = request.agent(app.getHttpServer());

    const regRes = await agent.post('/api/auth/register').send({ email, password }).expect(201);
    const userId = (regRes.body as AuthResponseBody).id;
    createdUserIds.push(userId);

    // Simulate inactivity timeout in DB
    const [inactiveSession] = await db
      .select()
      .from(session)
      .where(and(eq(session.userIdentityId, userId), isNull(session.revokedAt)));
    expect(inactiveSession).toBeDefined();

    await db
      .update(session)
      .set({
        lastActivityAt: new Date(
          Date.now() - (inactiveSession!.inactivityTimeoutMinutes + 5) * 60_000,
        ),
      })
      .where(eq(session.id, inactiveSession!.id));

    await agent.get('/api/auth/me').expect(401);
    const [revokedInactive] = await db
      .select()
      .from(session)
      .where(eq(session.id, inactiveSession!.id));
    expect(revokedInactive?.revokedAt).toBeInstanceOf(Date);

    // Login again and simulate absolute expiration in DB
    await agent.post('/api/auth/login').send({ email, password }).expect(200);
    const [absoluteSession] = await db
      .select()
      .from(session)
      .where(and(eq(session.userIdentityId, userId), isNull(session.revokedAt)));
    expect(absoluteSession).toBeDefined();

    await db
      .update(session)
      .set({ expiresAt: new Date(Date.now() - 60_000) })
      .where(eq(session.id, absoluteSession!.id));

    await agent.get('/api/auth/me').expect(401);
    const [revokedAbsolute] = await db
      .select()
      .from(session)
      .where(eq(session.id, absoluteSession!.id));
    expect(revokedAbsolute?.revokedAt).toBeInstanceOf(Date);
  });
});
