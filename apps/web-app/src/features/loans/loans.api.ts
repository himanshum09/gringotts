import { apiFetch } from '@/lib/api-client';
import type {
  CreateLoanPayload,
  ListLoansResponse,
  LoanResponse,
  LoanSummaryResponse,
  UpdateLoanPayload,
} from './loans.types';

export async function listLoans(includeInactive = false): Promise<ListLoansResponse> {
  const path = includeInactive ? '/api/loans?includeInactive=true' : '/api/loans';
  return apiFetch<ListLoansResponse>(path);
}

export async function getLoansSummary(): Promise<LoanSummaryResponse> {
  return apiFetch<LoanSummaryResponse>('/api/loans/summary');
}

export async function createLoan(payload: CreateLoanPayload): Promise<LoanResponse> {
  return apiFetch<LoanResponse>('/api/loans', {
    method: 'POST',
    body: payload,
  });
}

export async function updateLoan(id: string, payload: UpdateLoanPayload): Promise<LoanResponse> {
  return apiFetch<LoanResponse>(`/api/loans/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: payload,
  });
}

export async function deleteLoan(id: string): Promise<void> {
  await apiFetch<undefined>(`/api/loans/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}
