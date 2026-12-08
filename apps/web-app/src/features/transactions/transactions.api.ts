import { apiFetch } from '@/lib/api-client';
import type {
  CreateTransactionPayload,
  CreateTransferPayload,
  CreateTransferResponse,
  MonthlySummaryResponse,
  PaginatedTransactionsResponse,
  Transaction,
  TransactionEnvelope,
  TransactionFilters,
  UpdateTransactionPayload,
  UpdateTransactionResponse,
} from './transactions.types';

export async function listTransactions(
  filters: TransactionFilters = {},
): Promise<PaginatedTransactionsResponse> {
  const params = new URLSearchParams();

  if (filters.accountId) params.set('accountId', filters.accountId);
  if (filters.categoryId) params.set('categoryId', filters.categoryId);
  if (filters.type) params.set('type', filters.type);
  if (filters.status) params.set('status', filters.status);
  if (filters.fromDate) params.set('fromDate', filters.fromDate);
  if (filters.toDate) params.set('toDate', filters.toDate);
  if (filters.includeTransfers !== undefined) {
    params.set('includeTransfers', String(filters.includeTransfers));
  }
  const trimmedSearch = filters.search?.trim();
  if (trimmedSearch) params.set('search', trimmedSearch);
  if (filters.page !== undefined) params.set('page', String(filters.page));
  if (filters.limit !== undefined) params.set('limit', String(filters.limit));

  const queryString = params.toString();
  const path = queryString ? `/api/transactions?${queryString}` : '/api/transactions';

  return apiFetch<PaginatedTransactionsResponse>(path);
}

export async function getMonthlySummary(month?: string): Promise<MonthlySummaryResponse> {
  const params = new URLSearchParams();
  if (month) {
    params.set('month', month);
  }
  const queryString = params.toString();
  const path = queryString
    ? `/api/transactions/summary/monthly?${queryString}`
    : '/api/transactions/summary/monthly';

  return apiFetch<MonthlySummaryResponse>(path);
}

export async function createTransaction(payload: CreateTransactionPayload): Promise<Transaction> {
  const response = await apiFetch<TransactionEnvelope>('/api/transactions', {
    method: 'POST',
    body: payload,
  });
  return response.transaction;
}

export async function createTransfer(
  payload: CreateTransferPayload,
): Promise<CreateTransferResponse> {
  return apiFetch<CreateTransferResponse>('/api/transactions/transfers', {
    method: 'POST',
    body: payload,
  });
}

export async function updateTransaction(
  id: string,
  payload: UpdateTransactionPayload,
): Promise<UpdateTransactionResponse> {
  return apiFetch<UpdateTransactionResponse>(`/api/transactions/${id}`, {
    method: 'PATCH',
    body: payload,
  });
}

export async function deleteTransaction(id: string): Promise<void> {
  await apiFetch<undefined>(`/api/transactions/${id}`, {
    method: 'DELETE',
  });
}
