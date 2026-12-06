import type { Db, TransactionCategory, TransactionCategoryId, UserId } from '@fin-folio/db';
import {
  and,
  asc,
  eq,
  or,
  toTransactionCategoryId,
  toUserId,
  transactionCategory,
} from '@fin-folio/db';
import { DB } from '@fin-folio/db/nestjs';
import { Inject, Injectable, InternalServerErrorException } from '@nestjs/common';
import type { DbExecutor } from '../common/db.types';
import type { CategoryRecord, CategoryScope } from './categories.types';

export interface CreateCategoryRecord {
  userIdentityId: UserId;
  name: string;
  icon: string | null;
  color: string | null;
  parentCategoryId: TransactionCategoryId | null;
}

export interface UpdateCategoryRecord {
  name?: string;
  icon?: string | null;
  color?: string | null;
  parentCategoryId?: TransactionCategoryId | null;
}

function toCategoryRecord(row: TransactionCategory): CategoryRecord {
  return {
    id: toTransactionCategoryId(row.id),
    userIdentityId: row.userIdentityId ? toUserId(row.userIdentityId) : null,
    name: row.name,
    icon: row.icon,
    color: row.color,
    isSystem: row.isSystem,
    parentCategoryId: row.parentCategoryId ? toTransactionCategoryId(row.parentCategoryId) : null,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

@Injectable()
export class CategoriesRepository {
  constructor(@Inject(DB) private readonly db: Db) {}

  transaction<T>(fn: (tx: DbExecutor) => Promise<T>): Promise<T> {
    return this.db.transaction(tx => fn(tx));
  }

  async findVisibleByUser(
    userId: UserId,
    scope: CategoryScope,
    executor: DbExecutor = this.db,
  ): Promise<CategoryRecord[]> {
    const condition =
      scope === 'system'
        ? eq(transactionCategory.isSystem, true)
        : scope === 'user'
          ? and(
              eq(transactionCategory.userIdentityId, userId),
              eq(transactionCategory.isSystem, false),
            )
          : or(
              eq(transactionCategory.isSystem, true),
              eq(transactionCategory.userIdentityId, userId),
            );

    const rows = await executor
      .select()
      .from(transactionCategory)
      .where(condition)
      .orderBy(asc(transactionCategory.name), asc(transactionCategory.id));

    return rows.map(toCategoryRecord);
  }

  async findById(
    id: TransactionCategoryId,
    executor: DbExecutor = this.db,
  ): Promise<CategoryRecord | null> {
    const [row] = await executor
      .select()
      .from(transactionCategory)
      .where(eq(transactionCategory.id, id))
      .limit(1);

    return row ? toCategoryRecord(row) : null;
  }

  async findByUserAndName(
    userId: UserId,
    name: string,
    executor: DbExecutor = this.db,
  ): Promise<CategoryRecord | null> {
    const [row] = await executor
      .select()
      .from(transactionCategory)
      .where(
        and(
          eq(transactionCategory.userIdentityId, userId),
          eq(transactionCategory.name, name),
          eq(transactionCategory.isSystem, false),
        ),
      )
      .limit(1);

    return row ? toCategoryRecord(row) : null;
  }

  async create(
    data: CreateCategoryRecord,
    executor: DbExecutor = this.db,
  ): Promise<CategoryRecord> {
    const [created] = await executor
      .insert(transactionCategory)
      .values({
        userIdentityId: data.userIdentityId,
        name: data.name,
        icon: data.icon,
        color: data.color,
        isSystem: false,
        parentCategoryId: data.parentCategoryId,
      })
      .returning();

    if (!created) {
      throw new InternalServerErrorException('Failed to create transaction category');
    }

    return toCategoryRecord(created);
  }

  async updateByIdAndUser(
    id: TransactionCategoryId,
    userId: UserId,
    data: UpdateCategoryRecord,
    executor: DbExecutor = this.db,
  ): Promise<CategoryRecord | null> {
    const [updated] = await executor
      .update(transactionCategory)
      .set(data)
      .where(
        and(
          eq(transactionCategory.id, id),
          eq(transactionCategory.userIdentityId, userId),
          eq(transactionCategory.isSystem, false),
        ),
      )
      .returning();

    return updated ? toCategoryRecord(updated) : null;
  }

  async deleteByIdAndUser(
    id: TransactionCategoryId,
    userId: UserId,
    executor: DbExecutor = this.db,
  ): Promise<CategoryRecord | null> {
    const [deleted] = await executor
      .delete(transactionCategory)
      .where(
        and(
          eq(transactionCategory.id, id),
          eq(transactionCategory.userIdentityId, userId),
          eq(transactionCategory.isSystem, false),
        ),
      )
      .returning();

    return deleted ? toCategoryRecord(deleted) : null;
  }
}
