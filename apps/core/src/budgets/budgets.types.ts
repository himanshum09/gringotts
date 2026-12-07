import type { BudgetId, TransactionCategoryId, UserId } from '@fin-folio/db';

export type BudgetStatus = 'on_track' | 'warning' | 'exceeded';

export interface BudgetRecord {
  id: BudgetId;
  userIdentityId: UserId;
  categoryId: TransactionCategoryId | null;
  categoryName: string | null;
  categoryIcon: string | null;
  categoryColor: string | null;
  month: string;
  amount: string;
  currency: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface BudgetProgressItem {
  id: BudgetId;
  categoryId: TransactionCategoryId | null;
  categoryName: string | null;
  categoryIcon: string | null;
  categoryColor: string | null;
  month: string;
  currency: string;
  limit: string;
  spent: string;
  remaining: string;
  percentUsed: number;
  status: BudgetStatus;
  createdAt: Date;
  updatedAt: Date;
}

export interface ListBudgetsResponse {
  month: string;
  budgets: BudgetProgressItem[];
}

export interface CurrencyBudgetSummary {
  currency: string;
  overallBudget: BudgetProgressItem | null;
  totalCategoryBudgeted: string;
  totalSpent: string;
  onTrackCount: number;
  warningCount: number;
  exceededCount: number;
  budgets: BudgetProgressItem[];
}

export interface BudgetSummaryResponse {
  month: string;
  currencies: CurrencyBudgetSummary[];
}
