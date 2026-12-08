export type TransactionType = 'debit' | 'credit';

export type TransactionStatus = 'pending' | 'posted' | 'cancelled';

export interface Transaction {
  id: string;
  financialAccountId: string;
  categoryId: string | null;
  transferTransactionId: string | null;
  amount: string;
  currency: string;
  type: TransactionType;
  status: TransactionStatus;
  payee: string | null;
  description: string | null;
  note: string | null;
  referenceId: string | null;
  date: string;
  createdAt: string;
  updatedAt: string;
}

export interface TransactionFilters {
  accountId?: string;
  categoryId?: string;
  type?: TransactionType;
  status?: TransactionStatus;
  fromDate?: string;
  toDate?: string;
  includeTransfers?: boolean;
  search?: string;
  page?: number;
  limit?: number;
}

export interface TransactionPagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface PaginatedTransactionsResponse {
  transactions: Transaction[];
  pagination: TransactionPagination;
}

export interface CategoryBreakdownItem {
  categoryId: string | null;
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
  expensesByCategory: CategoryBreakdownItem[];
  incomeByCategory: CategoryBreakdownItem[];
}

export interface MonthlySummaryResponse {
  month: string;
  fromDate: string;
  toDate: string;
  currencies: CurrencyMonthlySummary[];
}

export interface CreateTransactionPayload {
  financialAccountId: string;
  categoryId?: string | null;
  amount: string;
  currency?: string;
  type: TransactionType;
  status?: TransactionStatus;
  payee?: string | null;
  description?: string | null;
  note?: string | null;
  referenceId?: string | null;
  date: string;
}

export interface UpdateTransactionPayload {
  financialAccountId?: string;
  categoryId?: string | null;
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

export interface CreateTransferPayload {
  fromAccountId: string;
  toAccountId: string;
  amount: string;
  date: string;
  status?: TransactionStatus;
  categoryId?: string | null;
  payee?: string | null;
  description?: string | null;
  note?: string | null;
}

export interface TransactionEnvelope {
  transaction: Transaction;
}

export interface CreateTransferResponse {
  debitTransaction: Transaction;
  creditTransaction: Transaction;
}

export interface UpdateTransactionResponse {
  transaction: Transaction;
  counterpartTransaction?: Transaction;
}
