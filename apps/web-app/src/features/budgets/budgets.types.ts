export type BudgetStatus = 'on_track' | 'warning' | 'exceeded';

export interface BudgetProgressItem {
  id: string;
  categoryId: string | null;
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
  createdAt: string;
  updatedAt: string;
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

export interface BudgetsSummaryResponse {
  month: string;
  currencies: CurrencyBudgetSummary[];
}

export interface BudgetResponse {
  budget: BudgetProgressItem;
}

export interface CreateBudgetPayload {
  categoryId?: string | null;
  month: string;
  amount: string;
  currency: string;
}

export interface UpdateBudgetPayload {
  amount: string;
}
