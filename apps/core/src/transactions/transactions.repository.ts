import type {
  Db,
  FinancialAccountId,
  Transaction,
  TransactionCategoryId,
  TransactionId,
  TransactionStatus,
  TransactionType,
  UserId,
} from '@fin-folio/db';
import {
  and,
  desc,
  eq,
  gte,
  ilike,
  isNull,
  lte,
  or,
  sql,
  toFinancialAccountId,
  toTransactionCategoryId,
  toTransactionId,
  toUserId,
  transaction,
  transactionCategory,
} from '@fin-folio/db';
import { DB } from '@fin-folio/db/nestjs';
import { Inject, Injectable, InternalServerErrorException } from '@nestjs/common';
import type { DbExecutor } from '../common/db.types';
import type { MonthlyTransactionRow, TransactionRecord } from './transactions.types';

export interface FindTransactionsFilter {
  accountId?: FinancialAccountId;
  categoryId?: TransactionCategoryId;
  type?: TransactionType;
  status?: TransactionStatus;
  fromDate?: string;
  toDate?: string;
  includeTransfers: boolean;
  search?: string;
  page: number;
  limit: number;
}

export interface CreateTransactionRecord {
  financialAccountId: FinancialAccountId;
  userIdentityId: UserId;
  categoryId: TransactionCategoryId | null;
  transferTransactionId: TransactionId | null;
  amount: string;
  currency: string;
  type: TransactionType;
  status: TransactionStatus;
  payee: string | null;
  description: string | null;
  note: string | null;
  referenceId: string | null;
  date: string;
}

export interface UpdateTransactionRecord {
  financialAccountId?: FinancialAccountId;
  categoryId?: TransactionCategoryId | null;
  transferTransactionId?: TransactionId | null;
  amount?: string;
  currency?: string;
  type?: TransactionType;
  status?: TransactionStatus;
  payee?: string | null;
  description?: string | null;
  note?: string | null;
  referenceId?: string | null;
  date?: string;
}

export interface FindMonthlySummaryFilter {
  fromDate: string;
  toDate: string;
  accountId?: FinancialAccountId;
  currency?: string;
}

function toTransactionRecord(row: Transaction): TransactionRecord {
  return {
    id: toTransactionId(row.id),
    financialAccountId: toFinancialAccountId(row.financialAccountId),
    userIdentityId: toUserId(row.userIdentityId),
    categoryId: row.categoryId ? toTransactionCategoryId(row.categoryId) : null,
    transferTransactionId: row.transferTransactionId
      ? toTransactionId(row.transferTransactionId)
      : null,
    amount: row.amount,
    currency: row.currency,
    type: row.type,
    status: row.status,
    payee: row.payee,
    description: row.description,
    note: row.note,
    referenceId: row.referenceId,
    date: row.date,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function escapeIlikePattern(value: string): string {
  return value.replaceAll('\\', '\\\\').replaceAll('%', '\\%').replaceAll('_', '\\_');
}

@Injectable()
export class TransactionsRepository {
  constructor(@Inject(DB) private readonly db: Db) {}

  transaction<T>(fn: (tx: DbExecutor) => Promise<T>): Promise<T> {
    return this.db.transaction(tx => fn(tx));
  }

  async findPaginatedByUser(
    userId: UserId,
    filters: FindTransactionsFilter,
    executor: DbExecutor = this.db,
  ): Promise<{ items: TransactionRecord[]; total: number }> {
    const conditions = [eq(transaction.userIdentityId, userId)];

    if (filters.accountId !== undefined) {
      conditions.push(eq(transaction.financialAccountId, filters.accountId));
    }

    if (filters.categoryId !== undefined) {
      conditions.push(eq(transaction.categoryId, filters.categoryId));
    }

    if (filters.type !== undefined) {
      conditions.push(eq(transaction.type, filters.type));
    }

    if (filters.status !== undefined) {
      conditions.push(eq(transaction.status, filters.status));
    }

    if (filters.fromDate !== undefined) {
      conditions.push(gte(transaction.date, filters.fromDate));
    }

    if (filters.toDate !== undefined) {
      conditions.push(lte(transaction.date, filters.toDate));
    }

    if (!filters.includeTransfers) {
      conditions.push(isNull(transaction.transferTransactionId));
    }

    if (filters.search !== undefined) {
      const pattern = `%${escapeIlikePattern(filters.search)}%`;
      const searchCondition = or(
        ilike(transaction.payee, pattern),
        ilike(transaction.description, pattern),
        ilike(transaction.note, pattern),
      );
      if (searchCondition) {
        conditions.push(searchCondition);
      }
    }

    const whereClause = and(...conditions);
    const offset = (filters.page - 1) * filters.limit;

    const [countResult, rows] = await Promise.all([
      executor
        .select({ count: sql<number>`count(*)::int` })
        .from(transaction)
        .where(whereClause),
      executor
        .select()
        .from(transaction)
        .where(whereClause)
        .orderBy(desc(transaction.date), desc(transaction.createdAt), desc(transaction.id))
        .limit(filters.limit)
        .offset(offset),
    ]);

    return {
      items: rows.map(toTransactionRecord),
      total: countResult[0]?.count ?? 0,
    };
  }

  async findByIdAndUser(
    id: TransactionId,
    userId: UserId,
    executor: DbExecutor = this.db,
  ): Promise<TransactionRecord | null> {
    const [row] = await executor
      .select()
      .from(transaction)
      .where(and(eq(transaction.id, id), eq(transaction.userIdentityId, userId)))
      .limit(1);

    return row ? toTransactionRecord(row) : null;
  }

  async create(
    data: CreateTransactionRecord,
    executor: DbExecutor = this.db,
  ): Promise<TransactionRecord> {
    const [created] = await executor
      .insert(transaction)
      .values({
        financialAccountId: data.financialAccountId,
        userIdentityId: data.userIdentityId,
        categoryId: data.categoryId,
        transferTransactionId: data.transferTransactionId,
        amount: data.amount,
        currency: data.currency,
        type: data.type,
        status: data.status,
        payee: data.payee,
        description: data.description,
        note: data.note,
        referenceId: data.referenceId,
        date: data.date,
      })
      .returning();

    if (!created) {
      throw new InternalServerErrorException('Failed to create transaction');
    }

    return toTransactionRecord(created);
  }

  async updateByIdAndUser(
    id: TransactionId,
    userId: UserId,
    data: UpdateTransactionRecord,
    executor: DbExecutor = this.db,
  ): Promise<TransactionRecord | null> {
    const [updated] = await executor
      .update(transaction)
      .set(data)
      .where(and(eq(transaction.id, id), eq(transaction.userIdentityId, userId)))
      .returning();

    return updated ? toTransactionRecord(updated) : null;
  }

  async deleteByIdAndUser(
    id: TransactionId,
    userId: UserId,
    executor: DbExecutor = this.db,
  ): Promise<TransactionRecord | null> {
    const [deleted] = await executor
      .delete(transaction)
      .where(and(eq(transaction.id, id), eq(transaction.userIdentityId, userId)))
      .returning();

    return deleted ? toTransactionRecord(deleted) : null;
  }

  async findPostedNonTransferByMonth(
    userId: UserId,
    filters: FindMonthlySummaryFilter,
    executor: DbExecutor = this.db,
  ): Promise<MonthlyTransactionRow[]> {
    const conditions = [
      eq(transaction.userIdentityId, userId),
      eq(transaction.status, 'posted'),
      isNull(transaction.transferTransactionId),
      gte(transaction.date, filters.fromDate),
      lte(transaction.date, filters.toDate),
    ];

    if (filters.accountId !== undefined) {
      conditions.push(eq(transaction.financialAccountId, filters.accountId));
    }

    if (filters.currency !== undefined) {
      conditions.push(eq(transaction.currency, filters.currency));
    }

    const rows = await executor
      .select({
        amount: transaction.amount,
        currency: transaction.currency,
        type: transaction.type,
        date: transaction.date,
        categoryId: transaction.categoryId,
        categoryName: transactionCategory.name,
        categoryIcon: transactionCategory.icon,
        categoryColor: transactionCategory.color,
      })
      .from(transaction)
      .leftJoin(transactionCategory, eq(transaction.categoryId, transactionCategory.id))
      .where(and(...conditions));

    return rows.map(row => ({
      amount: row.amount,
      currency: row.currency,
      type: row.type,
      date: row.date,
      categoryId: row.categoryId ? toTransactionCategoryId(row.categoryId) : null,
      categoryName: row.categoryName,
      categoryIcon: row.categoryIcon,
      categoryColor: row.categoryColor,
    }));
  }
}
