import { sql } from 'drizzle-orm';
import {
  check,
  date,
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
import { budgetPeriodTypeEnum } from './enums';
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
    }), // null = overall budget; set = category-specific budget
    periodType: budgetPeriodTypeEnum('period_type').notNull().default('monthly'),
    name: text('name'), // nullable; required non-empty for 'custom' event/multi-month budgets
    month: text('month'), // 'YYYY-MM' for 'monthly'; NULL for 'custom'
    startDate: date('start_date'), // 'YYYY-MM-DD' for 'custom'; NULL for 'monthly'
    endDate: date('end_date'), // 'YYYY-MM-DD' for 'custom'; NULL for 'monthly'
    amount: numeric('amount', { precision: 18, scale: 2 }).notNull(), // strictly positive limit
    currency: text('currency').notNull(), // 3-letter uppercase ISO currency code
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  table => [
    index('idx_budgets_user_month').on(table.userIdentityId, table.month),
    index('idx_budgets_user_period_dates').on(
      table.userIdentityId,
      table.periodType,
      table.startDate,
      table.endDate,
    ),
    // At most one overall monthly budget per user, month, and currency
    uniqueIndex('uq_budgets_user_month_currency_overall')
      .on(table.userIdentityId, table.month, table.currency)
      .where(sql`${table.periodType} = 'monthly' AND ${table.categoryId} IS NULL`),
    // At most one category monthly budget per user, month, currency, and category
    uniqueIndex('uq_budgets_user_month_currency_category')
      .on(table.userIdentityId, table.month, table.currency, table.categoryId)
      .where(sql`${table.periodType} = 'monthly' AND ${table.categoryId} IS NOT NULL`),
    check('chk_budgets_amount_positive', sql`${table.amount} > 0`),
    check(
      'chk_budgets_month_format',
      sql`${table.month} IS NULL OR ${table.month} ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'`,
    ),
    check(
      'chk_budgets_period_consistency',
      sql`(${table.periodType} = 'monthly' AND ${table.month} IS NOT NULL AND ${table.startDate} IS NULL AND ${table.endDate} IS NULL) OR (${table.periodType} = 'custom' AND ${table.month} IS NULL AND ${table.name} IS NOT NULL AND length(btrim(${table.name})) > 0 AND ${table.startDate} IS NOT NULL AND ${table.endDate} IS NOT NULL AND ${table.endDate} >= ${table.startDate})`,
    ),
  ],
);

export type Budget = typeof budget.$inferSelect;
export type NewBudget = typeof budget.$inferInsert;
