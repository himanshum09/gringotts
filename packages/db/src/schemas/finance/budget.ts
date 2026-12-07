import { sql } from 'drizzle-orm';
import {
  check,
  index,
  numeric,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { uuidv7 } from '../../utils/uuidv7';
import { userIdentity } from '../identity/user-identity';
import { transactionCategory } from './transaction-category';

export const budget = pgTable(
  'budgets',
  {
    id: uuid('id')
      .primaryKey()
      .$defaultFn(() => uuidv7()),
    userIdentityId: uuid('user_identity_id')
      .references(() => userIdentity.id, {
        onUpdate: 'cascade',
        onDelete: 'cascade',
      })
      .notNull(),
    categoryId: uuid('category_id').references(() => transactionCategory.id, {
      onUpdate: 'cascade',
      onDelete: 'cascade',
    }), // null = overall monthly budget; set = category-specific monthly budget
    month: text('month').notNull(), // 'YYYY-MM'
    amount: numeric('amount', { precision: 18, scale: 2 }).notNull(), // strictly positive monthly limit
    currency: text('currency').notNull(), // 3-letter uppercase ISO currency code
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  table => [
    index('idx_budgets_user_month').on(table.userIdentityId, table.month),
    // At most one overall budget per user, month, and currency
    uniqueIndex('uq_budgets_user_month_currency_overall')
      .on(table.userIdentityId, table.month, table.currency)
      .where(sql`${table.categoryId} IS NULL`),
    // At most one budget per user, month, currency, and category
    uniqueIndex('uq_budgets_user_month_currency_category')
      .on(table.userIdentityId, table.month, table.currency, table.categoryId)
      .where(sql`${table.categoryId} IS NOT NULL`),
    check('chk_budgets_amount_positive', sql`${table.amount} > 0`),
    check('chk_budgets_month_format', sql`${table.month} ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'`),
  ],
);

export type Budget = typeof budget.$inferSelect;
export type NewBudget = typeof budget.$inferInsert;
