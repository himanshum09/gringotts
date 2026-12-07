import { sql } from 'drizzle-orm';
import {
  check,
  date,
  index,
  integer,
  numeric,
  pgTable,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';
import { uuidv7 } from '../../utils/uuidv7';
import { userIdentity } from '../identity/user-identity';
import { financialAccount } from './financial-account';

export const loanDetails = pgTable(
  'loan_details',
  {
    id: uuid('id')
      .primaryKey()
      .$defaultFn(() => uuidv7()),
    financialAccountId: uuid('financial_account_id')
      .notNull()
      .unique()
      .references(() => financialAccount.id, {
        onUpdate: 'cascade',
        onDelete: 'cascade',
      }),
    userIdentityId: uuid('user_identity_id')
      .notNull()
      .references(() => userIdentity.id, {
        onUpdate: 'cascade',
        onDelete: 'cascade',
      }),
    principalAmount: numeric('principal_amount', { precision: 18, scale: 2 }).notNull(),
    interestRate: numeric('interest_rate', { precision: 5, scale: 2 }).notNull(), // annual percentage rate (0.00–100.00)
    emiAmount: numeric('emi_amount', { precision: 18, scale: 2 }).notNull(),
    tenureMonths: integer('tenure_months').notNull(),
    startDate: date('start_date', { mode: 'string' }).notNull(), // YYYY-MM-DD
    nextDueDate: date('next_due_date', { mode: 'string' }).notNull(), // YYYY-MM-DD
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  table => [
    index('idx_loan_details_user_due').on(table.userIdentityId, table.nextDueDate),
    check('chk_loan_details_principal_positive', sql`${table.principalAmount} > 0`),
    check(
      'chk_loan_details_interest_rate_range',
      sql`${table.interestRate} >= 0 AND ${table.interestRate} <= 100`,
    ),
    check('chk_loan_details_emi_positive', sql`${table.emiAmount} > 0`),
    check('chk_loan_details_tenure_positive', sql`${table.tenureMonths} > 0`),
  ],
);

export type LoanDetail = typeof loanDetails.$inferSelect;
export type NewLoanDetail = typeof loanDetails.$inferInsert;
