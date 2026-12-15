import type {
  FinancialAccountId,
  TransactionCategoryId,
  TransactionId,
  TransactionStatus,
  TransactionType,
  UserId,
} from '@fin-folio/db';

export interface TransactionRecord {
  id: TransactionId;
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
  createdAt: Date;
  updatedAt: Date;
}

export interface TransactionResponse {
  id: TransactionId;
  financialAccountId: FinancialAccountId;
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
  createdAt: Date;
  updatedAt: Date;
}

export interface PaginatedTransactionsResponse {
  transactions: TransactionResponse[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface CreateTransferResponse {
  debitTransaction: TransactionResponse;
  creditTransaction: TransactionResponse;
}

export interface UpdateTransactionResponse {
  transaction: TransactionResponse;
  counterpartTransaction?: TransactionResponse;
}

export interface MonthlyTransactionRow {
  amount: string;
  currency: string;
  type: TransactionType;
  date: string;
  categoryId: TransactionCategoryId | null;
  categoryName: string | null;
  categoryIcon: string | null;
  categoryColor: string | null;
}

export interface CategorySummaryItem {
  categoryId: TransactionCategoryId | null;
  categoryName: string;
  categoryIcon: string | null;
  categoryColor: string | null;
  total: string;
  count: number;
}

export interface CurrencyMonthlySummary {
  currency: string;
  totalIncome: string;
  totalExpenses: string;
  netSavings: string;
  savingsRate: number | null;
  transactionCount: number;
  expensesByCategory: CategorySummaryItem[];
  incomeByCategory: CategorySummaryItem[];
}

export interface MonthlySummaryResponse {
  month: string;
  fromDate: string;
  toDate: string;
  currencies: CurrencyMonthlySummary[];
}
