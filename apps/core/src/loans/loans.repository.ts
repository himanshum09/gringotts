import type { Db, FinancialAccountId, LoanDetailId, UserId } from '@fin-folio/db';
import {
  and,
  asc,
  eq,
  financialAccount,
  loanDetails,
  toFinancialAccountId,
  toLoanDetailId,
  toUserId,
} from '@fin-folio/db';
import { DB } from '@fin-folio/db/nestjs';
import { Inject, Injectable, InternalServerErrorException } from '@nestjs/common';
import type { DbExecutor } from '../common/db.types';
import type { LoanRecord } from './loans.types';

export interface CreateLoanRecord {
  financialAccountId: FinancialAccountId;
  userIdentityId: UserId;
  principalAmount: string;
  interestRate: string;
  emiAmount: string;
  tenureMonths: number;
  startDate: string;
  nextDueDate: string;
}

export interface UpdateLoanRecord {
  principalAmount?: string;
  interestRate?: string;
  emiAmount?: string;
  tenureMonths?: number;
  startDate?: string;
  nextDueDate?: string;
}

interface JoinedLoanRow {
  id: string;
  financialAccountId: string;
  userIdentityId: string;
  accountName: string;
  institution: string | null;
  currency: string;
  accountBalance: string;
  isActive: boolean;
  principalAmount: string;
  interestRate: string;
  emiAmount: string;
  tenureMonths: number;
  startDate: string;
  nextDueDate: string;
  createdAt: Date;
  updatedAt: Date;
}

function toLoanRecord(row: JoinedLoanRow): LoanRecord {
  return {
    id: toLoanDetailId(row.id),
    financialAccountId: toFinancialAccountId(row.financialAccountId),
    userIdentityId: toUserId(row.userIdentityId),
    accountName: row.accountName,
    institution: row.institution,
    currency: row.currency,
    accountBalance: row.accountBalance,
    isActive: row.isActive,
    principalAmount: row.principalAmount,
    interestRate: row.interestRate,
    emiAmount: row.emiAmount,
    tenureMonths: row.tenureMonths,
    startDate: row.startDate,
    nextDueDate: row.nextDueDate,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

const loanSelectFields = {
  id: loanDetails.id,
  financialAccountId: loanDetails.financialAccountId,
  userIdentityId: loanDetails.userIdentityId,
  accountName: financialAccount.name,
  institution: financialAccount.institutionName,
  currency: financialAccount.currency,
  accountBalance: financialAccount.balance,
  isActive: financialAccount.isActive,
  principalAmount: loanDetails.principalAmount,
  interestRate: loanDetails.interestRate,
  emiAmount: loanDetails.emiAmount,
  tenureMonths: loanDetails.tenureMonths,
  startDate: loanDetails.startDate,
  nextDueDate: loanDetails.nextDueDate,
  createdAt: loanDetails.createdAt,
  updatedAt: loanDetails.updatedAt,
};

@Injectable()
export class LoansRepository {
  constructor(@Inject(DB) private readonly db: Db) {}

  transaction<T>(fn: (tx: DbExecutor) => Promise<T>): Promise<T> {
    return this.db.transaction(tx => fn(tx));
  }

  async findManyByUser(
    userId: UserId,
    includeInactive: boolean,
    executor: DbExecutor = this.db,
  ): Promise<LoanRecord[]> {
    const conditions = [eq(loanDetails.userIdentityId, userId)];

    if (!includeInactive) {
      conditions.push(eq(financialAccount.isActive, true));
    }

    const rows = await executor
      .select(loanSelectFields)
      .from(loanDetails)
      .innerJoin(financialAccount, eq(loanDetails.financialAccountId, financialAccount.id))
      .where(and(...conditions))
      .orderBy(asc(loanDetails.nextDueDate), asc(loanDetails.id));

    return rows.map(toLoanRecord);
  }

  async findByIdAndUser(
    id: LoanDetailId,
    userId: UserId,
    executor: DbExecutor = this.db,
  ): Promise<LoanRecord | null> {
    const [row] = await executor
      .select(loanSelectFields)
      .from(loanDetails)
      .innerJoin(financialAccount, eq(loanDetails.financialAccountId, financialAccount.id))
      .where(and(eq(loanDetails.id, id), eq(loanDetails.userIdentityId, userId)))
      .limit(1);

    return row ? toLoanRecord(row) : null;
  }

  async findByFinancialAccountId(
    financialAccountId: FinancialAccountId,
    executor: DbExecutor = this.db,
  ): Promise<{ id: LoanDetailId } | null> {
    const [row] = await executor
      .select({ id: loanDetails.id })
      .from(loanDetails)
      .where(eq(loanDetails.financialAccountId, financialAccountId))
      .limit(1);

    return row ? { id: toLoanDetailId(row.id) } : null;
  }

  async create(data: CreateLoanRecord, executor: DbExecutor = this.db): Promise<LoanRecord> {
    const [created] = await executor
      .insert(loanDetails)
      .values({
        financialAccountId: data.financialAccountId,
        userIdentityId: data.userIdentityId,
        principalAmount: data.principalAmount,
        interestRate: data.interestRate,
        emiAmount: data.emiAmount,
        tenureMonths: data.tenureMonths,
        startDate: data.startDate,
        nextDueDate: data.nextDueDate,
      })
      .returning({ id: loanDetails.id });

    if (!created) {
      throw new InternalServerErrorException('Failed to create loan detail');
    }

    const record = await this.findByIdAndUser(
      toLoanDetailId(created.id),
      data.userIdentityId,
      executor,
    );
    if (!record) {
      throw new InternalServerErrorException('Failed to load created loan detail');
    }

    return record;
  }

  async updateByIdAndUser(
    id: LoanDetailId,
    userId: UserId,
    data: UpdateLoanRecord,
    executor: DbExecutor = this.db,
  ): Promise<LoanRecord | null> {
    const [updated] = await executor
      .update(loanDetails)
      .set(data)
      .where(and(eq(loanDetails.id, id), eq(loanDetails.userIdentityId, userId)))
      .returning({ id: loanDetails.id });

    if (!updated) {
      return null;
    }

    return this.findByIdAndUser(toLoanDetailId(updated.id), userId, executor);
  }

  async deleteByIdAndUser(
    id: LoanDetailId,
    userId: UserId,
    executor: DbExecutor = this.db,
  ): Promise<{ id: LoanDetailId } | null> {
    const [deleted] = await executor
      .delete(loanDetails)
      .where(and(eq(loanDetails.id, id), eq(loanDetails.userIdentityId, userId)))
      .returning({ id: loanDetails.id });

    return deleted ? { id: toLoanDetailId(deleted.id) } : null;
  }
}
