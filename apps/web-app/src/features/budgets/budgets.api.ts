import { apiFetch } from '@/lib/api-client';
import type {
  BudgetResponse,
  BudgetsSummaryResponse,
  CreateBudgetPayload,
  ListBudgetsResponse,
  UpdateBudgetPayload,
} from './budgets.types';

function buildBudgetQueryString(month: string, currency?: string): string {
  const params = new URLSearchParams();
  params.set('month', month);
  if (currency && currency.trim().length > 0) {
    params.set('currency', currency.trim().toUpperCase());
  }
  return params.toString();
}

export async function listBudgets(month: string, currency?: string): Promise<ListBudgetsResponse> {
  const query = buildBudgetQueryString(month, currency);
  return apiFetch<ListBudgetsResponse>(`/api/budgets?${query}`);
}

export async function listEventBudgets(currency?: string): Promise<ListBudgetsResponse> {
  const params = new URLSearchParams();
  params.set('periodType', 'custom');
  if (currency && currency.trim().length > 0) {
    params.set('currency', currency.trim().toUpperCase());
  }
  return apiFetch<ListBudgetsResponse>(`/api/budgets?${params.toString()}`);
}

export async function getBudgetsSummary(
  month: string,
  currency?: string,
): Promise<BudgetsSummaryResponse> {
  const query = buildBudgetQueryString(month, currency);
  return apiFetch<BudgetsSummaryResponse>(`/api/budgets/summary?${query}`);
}

export async function createBudget(payload: CreateBudgetPayload): Promise<BudgetResponse> {
  return apiFetch<BudgetResponse>('/api/budgets', {
    method: 'POST',
    body: payload,
  });
}

export async function updateBudget(
  id: string,
  payload: UpdateBudgetPayload,
): Promise<BudgetResponse> {
  return apiFetch<BudgetResponse>(`/api/budgets/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: payload,
  });
}

export async function deleteBudget(id: string): Promise<void> {
  await apiFetch<undefined>(`/api/budgets/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}
