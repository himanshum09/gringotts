import type {
  Db,
  FinancialAccount,
  FinancialAccountId,
  FinancialAccountType,
  UserId,
} from '@fin-folio/db';
import { and, asc, eq, financialAccount, sql, toFinancialAccountId, toUserId } from '@fin-folio/db';
import { DB } from '@fin-folio/db/nestjs';
import { Inject, Injectable, InternalServerErrorException } from '@nestjs/common';
import type { DbExecutor } from '../common/db.types';
import type { AccountRecord } from './accounts.types';

export interface FindAccountsFilter {
  includeInactive: boolean;
  type?: FinancialAccountType;
}

export interface CreateAccountRecord {
  userIdentityId: UserId;
  name: string;
  type: FinancialAccountType;
  currency: string;
  balance: string;
  creditLimit: string | null;
  institutionName: string | null;
}

export interface UpdateAccountRecord {
  name?: string;
  institutionName?: string | null;
  creditLimit?: string | null;
  isActive?: boolean;
}

function toAccountRecord(row: FinancialAccount): AccountRecord {
  return {
    id: toFinancialAccountId(row.id),
    userIdentityId: toUserId(row.userIdentityId),
    name: row.name,
    type: row.type,
    currency: row.currency,
    creditLimit: row.creditLimit,
    balance: row.balance,
    institutionName: row.institutionName,
    isActive: row.isActive,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

@Injectable()
export class AccountsRepository {
  constructor(@Inject(DB) private readonly db: Db) {}

  transaction<T>(fn: (tx: DbExecutor) => Promise<T>): Promise<T> {
    return this.db.transaction(tx => fn(tx));
  }

  async findManyByUser(
    userId: UserId,
    filters: FindAccountsFilter,
    executor: DbExecutor = this.db,
  ): Promise<AccountRecord[]> {
    const conditions = [eq(financialAccount.userIdentityId, userId)];

    if (!filters.includeInactive) {
      conditions.push(eq(financialAccount.isActive, true));
    }

    if (filters.type !== undefined) {
      conditions.push(eq(financialAccount.type, filters.type));
    }

    const rows = await executor
      .select()
      .from(financialAccount)
      .where(and(...conditions))
      .orderBy(asc(financialAccount.createdAt), asc(financialAccount.id));

    return rows.map(toAccountRecord);
  }

  async findByIdAndUser(
    id: FinancialAccountId,
    userId: UserId,
    executor: DbExecutor = this.db,
  ): Promise<AccountRecord | null> {
    const [row] = await executor
      .select()
      .from(financialAccount)
      .where(and(eq(financialAccount.id, id), eq(financialAccount.userIdentityId, userId)))
      .limit(1);

    return row ? toAccountRecord(row) : null;
  }

  async create(data: CreateAccountRecord, executor: DbExecutor = this.db): Promise<AccountRecord> {
    const [created] = await executor
      .insert(financialAccount)
      .values({
        userIdentityId: data.userIdentityId,
        name: data.name,
        type: data.type,
        currency: data.currency,
        balance: data.balance,
        creditLimit: data.creditLimit,
        institutionName: data.institutionName,
      })
      .returning();

    if (!created) {
      throw new InternalServerErrorException('Failed to create financial account');
    }

    return toAccountRecord(created);
  }

  async updateByIdAndUser(
    id: FinancialAccountId,
    userId: UserId,
    data: UpdateAccountRecord,
    executor: DbExecutor = this.db,
  ): Promise<AccountRecord | null> {
    const [updated] = await executor
      .update(financialAccount)
      .set(data)
      .where(and(eq(financialAccount.id, id), eq(financialAccount.userIdentityId, userId)))
      .returning();

    return updated ? toAccountRecord(updated) : null;
  }

  async archiveByIdAndUser(
    id: FinancialAccountId,
    userId: UserId,
    executor: DbExecutor = this.db,
  ): Promise<AccountRecord | null> {
    const [archived] = await executor
      .update(financialAccount)
      .set({ isActive: false })
      .where(and(eq(financialAccount.id, id), eq(financialAccount.userIdentityId, userId)))
      .returning();

    return archived ? toAccountRecord(archived) : null;
  }

  async adjustBalanceByIdAndUser(
    id: FinancialAccountId,
    userId: UserId,
    delta: string,
    executor: DbExecutor = this.db,
  ): Promise<AccountRecord | null> {
    const [updated] = await executor
      .update(financialAccount)
      .set({
        balance: sql`${financialAccount.balance} + ${delta}::numeric`,
      })
      .where(and(eq(financialAccount.id, id), eq(financialAccount.userIdentityId, userId)))
      .returning();

    return updated ? toAccountRecord(updated) : null;
  }
}
