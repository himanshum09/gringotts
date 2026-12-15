import type { BudgetId, BudgetPeriodType, Db, TransactionCategoryId, UserId } from '@fin-folio/db';
import {
  and,
  asc,
  budget,
  desc,
  eq,
  toBudgetId,
  toTransactionCategoryId,
  toUserId,
  transactionCategory,
} from '@fin-folio/db';
import { DB } from '@fin-folio/db/nestjs';
import { Inject, Injectable, InternalServerErrorException } from '@nestjs/common';
import type { DbExecutor } from '../common/db.types';
import type { BudgetRecord } from './budgets.types';

export interface CreateBudgetRecord {
  userIdentityId: UserId;
  categoryId: TransactionCategoryId | null;
  periodType: BudgetPeriodType;
  name: string | null;
  month: string | null;
  startDate: string | null;
  endDate: string | null;
  amount: string;
  currency: string;
}

export interface UpdateBudgetRecord {
  amount?: string;
  name?: string;
  startDate?: string;
  endDate?: string;
}

interface JoinedBudgetRow {
  id: string;
  userIdentityId: string;
  categoryId: string | null;
  categoryName: string | null;
  categoryIcon: string | null;
  categoryColor: string | null;
  periodType: BudgetPeriodType;
  name: string | null;
  month: string | null;
  startDate: string | null;
  endDate: string | null;
  amount: string;
  currency: string;
  createdAt: Date;
  updatedAt: Date;
}

function toBudgetRecord(row: JoinedBudgetRow): BudgetRecord {
  return {
    id: toBudgetId(row.id),
    userIdentityId: toUserId(row.userIdentityId),
    categoryId: row.categoryId ? toTransactionCategoryId(row.categoryId) : null,
    categoryName: row.categoryName,
    categoryIcon: row.categoryIcon,
    categoryColor: row.categoryColor,
    periodType: row.periodType,
    name: row.name,
    month: row.month,
    startDate: row.startDate,
    endDate: row.endDate,
    amount: row.amount,
    currency: row.currency,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

const budgetSelectFields = {
  id: budget.id,
  userIdentityId: budget.userIdentityId,
  categoryId: budget.categoryId,
  categoryName: transactionCategory.name,
  categoryIcon: transactionCategory.icon,
  categoryColor: transactionCategory.color,
  periodType: budget.periodType,
  name: budget.name,
  month: budget.month,
  startDate: budget.startDate,
  endDate: budget.endDate,
  amount: budget.amount,
  currency: budget.currency,
  createdAt: budget.createdAt,
  updatedAt: budget.updatedAt,
};

@Injectable()
export class BudgetsRepository {
  constructor(@Inject(DB) private readonly db: Db) {}

  transaction<T>(fn: (tx: DbExecutor) => Promise<T>): Promise<T> {
    return this.db.transaction(tx => fn(tx));
  }

  async findByUserAndMonth(
    userId: UserId,
    month: string,
    currency?: string,
    executor: DbExecutor = this.db,
  ): Promise<BudgetRecord[]> {
    const conditions = [
      eq(budget.userIdentityId, userId),
      eq(budget.periodType, 'monthly'),
      eq(budget.month, month),
    ];

    if (currency !== undefined) {
      conditions.push(eq(budget.currency, currency));
    }

    const rows = await executor
      .select(budgetSelectFields)
      .from(budget)
      .leftJoin(transactionCategory, eq(budget.categoryId, transactionCategory.id))
      .where(and(...conditions))
      .orderBy(asc(budget.currency), asc(transactionCategory.name), asc(budget.id));

    return rows.map(toBudgetRecord);
  }

  async findCustomByUser(
    userId: UserId,
    currency?: string,
    executor: DbExecutor = this.db,
  ): Promise<BudgetRecord[]> {
    const conditions = [eq(budget.userIdentityId, userId), eq(budget.periodType, 'custom')];

    if (currency !== undefined) {
      conditions.push(eq(budget.currency, currency));
    }

    const rows = await executor
      .select(budgetSelectFields)
      .from(budget)
      .leftJoin(transactionCategory, eq(budget.categoryId, transactionCategory.id))
      .where(and(...conditions))
      .orderBy(desc(budget.endDate), desc(budget.startDate), asc(budget.id));

    return rows.map(toBudgetRecord);
  }

  async findByIdAndUser(
    id: BudgetId,
    userId: UserId,
    executor: DbExecutor = this.db,
  ): Promise<BudgetRecord | null> {
    const [row] = await executor
      .select(budgetSelectFields)
      .from(budget)
      .leftJoin(transactionCategory, eq(budget.categoryId, transactionCategory.id))
      .where(and(eq(budget.id, id), eq(budget.userIdentityId, userId)))
      .limit(1);

    return row ? toBudgetRecord(row) : null;
  }

  async create(data: CreateBudgetRecord, executor: DbExecutor = this.db): Promise<BudgetRecord> {
    const [created] = await executor
      .insert(budget)
      .values({
        userIdentityId: data.userIdentityId,
        categoryId: data.categoryId,
        periodType: data.periodType,
        name: data.name,
        month: data.month,
        startDate: data.startDate,
        endDate: data.endDate,
        amount: data.amount,
        currency: data.currency,
      })
      .returning();

    if (!created) {
      throw new InternalServerErrorException('Failed to create budget');
    }

    const record = await this.findByIdAndUser(
      toBudgetId(created.id),
      data.userIdentityId,
      executor,
    );
    if (!record) {
      throw new InternalServerErrorException('Failed to load created budget');
    }

    return record;
  }

  async updateByIdAndUser(
    id: BudgetId,
    userId: UserId,
    data: UpdateBudgetRecord,
    executor: DbExecutor = this.db,
  ): Promise<BudgetRecord | null> {
    const updateValues: Partial<typeof budget.$inferInsert> = {};
    if (data.amount !== undefined) updateValues.amount = data.amount;
    if (data.name !== undefined) updateValues.name = data.name;
    if (data.startDate !== undefined) updateValues.startDate = data.startDate;
    if (data.endDate !== undefined) updateValues.endDate = data.endDate;

    const [updated] = await executor
      .update(budget)
      .set(updateValues)
      .where(and(eq(budget.id, id), eq(budget.userIdentityId, userId)))
      .returning();

    if (!updated) {
      return null;
    }

    return this.findByIdAndUser(toBudgetId(updated.id), userId, executor);
  }

  async deleteByIdAndUser(
    id: BudgetId,
    userId: UserId,
    executor: DbExecutor = this.db,
  ): Promise<BudgetRecord | null> {
    const [deleted] = await executor
      .delete(budget)
      .where(and(eq(budget.id, id), eq(budget.userIdentityId, userId)))
      .returning();

    if (!deleted) {
      return null;
    }

    return toBudgetRecord({
      ...deleted,
      categoryName: null,
      categoryIcon: null,
      categoryColor: null,
    });
  }
}
