export type BudgetStatus = 'on_track' | 'warning' | 'exceeded';
export type BudgetPeriodType = 'monthly' | 'custom';

export interface BudgetProgressItem {
  id: string;
  categoryId: string | null;
  categoryName: string | null;
  categoryIcon: string | null;
  categoryColor: string | null;
  periodType: BudgetPeriodType;
  name: string | null;
  month: string | null;
  startDate: string | null;
  endDate: string | null;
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
  month: string | null;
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
  eventBudgets: BudgetProgressItem[];
}

export interface BudgetResponse {
  budget: BudgetProgressItem;
}

export type CreateBudgetPayload =
  | {
      periodType?: 'monthly';
      categoryId?: string | null;
      month: string;
      amount: string;
      currency: string;
    }
  | {
      periodType: 'custom';
      name: string;
      categoryId?: string | null;
      startDate: string;
      endDate: string;
      amount: string;
      currency: string;
    };

export interface UpdateBudgetPayload {
  amount?: string;
  name?: string;
  startDate?: string;
  endDate?: string;
}
