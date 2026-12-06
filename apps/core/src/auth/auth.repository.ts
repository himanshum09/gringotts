import type { Db, SessionId, UserId } from '@fin-folio/db';
import {
  and,
  eq,
  isNull,
  session,
  toSessionId,
  toUserId,
  userAuthAccount,
  userIdentity,
} from '@fin-folio/db';
import { DB } from '@fin-folio/db/nestjs';
import { Inject, Injectable, InternalServerErrorException } from '@nestjs/common';
import type { DbExecutor } from '../common/db.types';

export interface UserRecord {
  id: UserId;
  email: string;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface CredentialsAccountRecord extends UserRecord {
  passwordHash: string | null;
}

export interface SessionWithUserRecord {
  sessionId: SessionId;
  expiresAt: Date;
  lastActivityAt: Date;
  inactivityTimeoutMinutes: number;
  user: UserRecord;
}

export interface CreateSessionRecord {
  userIdentityId: UserId;
  absoluteExpiryMinutes: number;
  inactivityTimeoutMinutes: number;
  userAgent: string | null;
  ipAddress: string | null;
  expiresAt: Date;
  lastActivityAt: Date;
}

@Injectable()
export class AuthRepository {
  constructor(@Inject(DB) private readonly db: Db) {}

  transaction<T>(fn: (tx: DbExecutor) => Promise<T>): Promise<T> {
    return this.db.transaction(tx => fn(tx));
  }

  async findUserIdByEmail(email: string, executor: DbExecutor = this.db): Promise<UserId | null> {
    const [existing] = await executor
      .select({ id: userIdentity.id })
      .from(userIdentity)
      .where(eq(userIdentity.email, email))
      .limit(1);

    return existing ? toUserId(existing.id) : null;
  }

  async createUserIdentity(email: string, executor: DbExecutor = this.db): Promise<UserRecord> {
    const [created] = await executor.insert(userIdentity).values({ email }).returning();

    if (!created) {
      throw new InternalServerErrorException('Failed to create user identity');
    }

    return {
      id: toUserId(created.id),
      email: created.email,
      isActive: created.isActive,
      createdAt: created.createdAt,
      updatedAt: created.updatedAt,
    };
  }

  async createCredentialsAuthAccount(
    userIdentityId: UserId,
    passwordHash: string,
    executor: DbExecutor = this.db,
  ): Promise<void> {
    await executor.insert(userAuthAccount).values({
      userIdentityId,
      provider: 'credentials',
      passwordHash,
    });
  }

  async createSession(
    data: CreateSessionRecord,
    executor: DbExecutor = this.db,
  ): Promise<SessionId> {
    const [created] = await executor
      .insert(session)
      .values({
        userIdentityId: data.userIdentityId,
        absoluteExpiryMinutes: data.absoluteExpiryMinutes,
        inactivityTimeoutMinutes: data.inactivityTimeoutMinutes,
        userAgent: data.userAgent,
        ipAddress: data.ipAddress,
        expiresAt: data.expiresAt,
        lastActivityAt: data.lastActivityAt,
      })
      .returning({ id: session.id });

    if (!created) {
      throw new InternalServerErrorException('Failed to create session');
    }

    return toSessionId(created.id);
  }

  async findCredentialsAccountByEmail(
    email: string,
    executor: DbExecutor = this.db,
  ): Promise<CredentialsAccountRecord | null> {
    const [account] = await executor
      .select({
        id: userIdentity.id,
        email: userIdentity.email,
        isActive: userIdentity.isActive,
        createdAt: userIdentity.createdAt,
        updatedAt: userIdentity.updatedAt,
        passwordHash: userAuthAccount.passwordHash,
      })
      .from(userIdentity)
      .innerJoin(
        userAuthAccount,
        and(
          eq(userAuthAccount.userIdentityId, userIdentity.id),
          eq(userAuthAccount.provider, 'credentials'),
        ),
      )
      .where(eq(userIdentity.email, email))
      .limit(1);

    if (!account) return null;

    return {
      id: toUserId(account.id),
      email: account.email,
      isActive: account.isActive,
      createdAt: account.createdAt,
      updatedAt: account.updatedAt,
      passwordHash: account.passwordHash,
    };
  }

  async findSessionWithUser(
    sessionId: SessionId,
    executor: DbExecutor = this.db,
  ): Promise<SessionWithUserRecord | null> {
    const [row] = await executor
      .select({
        sessionId: session.id,
        expiresAt: session.expiresAt,
        lastActivityAt: session.lastActivityAt,
        inactivityTimeoutMinutes: session.inactivityTimeoutMinutes,
        userId: userIdentity.id,
        email: userIdentity.email,
        isActive: userIdentity.isActive,
        createdAt: userIdentity.createdAt,
        updatedAt: userIdentity.updatedAt,
      })
      .from(session)
      .innerJoin(userIdentity, eq(session.userIdentityId, userIdentity.id))
      .where(and(eq(session.id, sessionId), isNull(session.revokedAt)))
      .limit(1);

    if (!row) return null;

    return {
      sessionId: toSessionId(row.sessionId),
      expiresAt: row.expiresAt,
      lastActivityAt: row.lastActivityAt,
      inactivityTimeoutMinutes: row.inactivityTimeoutMinutes,
      user: {
        id: toUserId(row.userId),
        email: row.email,
        isActive: row.isActive,
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
      },
    };
  }

  async updateSessionLastActivity(
    sessionId: SessionId,
    lastActivityAt: Date,
    executor: DbExecutor = this.db,
  ): Promise<void> {
    await executor.update(session).set({ lastActivityAt }).where(eq(session.id, sessionId));
  }

  async revokeSessionById(
    sessionId: SessionId,
    revokedAt: Date = new Date(),
    executor: DbExecutor = this.db,
  ): Promise<void> {
    await executor
      .update(session)
      .set({ revokedAt })
      .where(and(eq(session.id, sessionId), isNull(session.revokedAt)));
  }
}
