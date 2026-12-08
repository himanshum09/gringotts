import { apiFetch } from '@/lib/api-client';
import type {
  AccountsSummaryResponse,
  AccountType,
  CreateAccountPayload,
  FinancialAccount,
  UpdateAccountPayload,
} from './accounts.types';

interface AccountsListResponse {
  accounts: FinancialAccount[];
}

interface AccountSingleResponse {
  account: FinancialAccount;
}

export interface ListAccountsOptions {
  includeInactive?: boolean;
  type?: AccountType;
}

export async function listAccounts(options: ListAccountsOptions = {}): Promise<FinancialAccount[]> {
  const params = new URLSearchParams();
  if (options.includeInactive) {
    params.set('includeInactive', 'true');
  }
  if (options.type) {
    params.set('type', options.type);
  }

  const query = params.toString();
  const path = query ? `/api/accounts?${query}` : '/api/accounts';
  const response = await apiFetch<AccountsListResponse>(path);
  return response.accounts;
}

export function getAccountsSummary(): Promise<AccountsSummaryResponse> {
  return apiFetch<AccountsSummaryResponse>('/api/accounts/summary');
}

export async function createAccount(payload: CreateAccountPayload): Promise<FinancialAccount> {
  const response = await apiFetch<AccountSingleResponse>('/api/accounts', {
    method: 'POST',
    body: payload,
  });
  return response.account;
}

export async function updateAccount(
  id: string,
  payload: UpdateAccountPayload,
): Promise<FinancialAccount> {
  const response = await apiFetch<AccountSingleResponse>(
    `/api/accounts/${encodeURIComponent(id)}`,
    {
      method: 'PATCH',
      body: payload,
    },
  );
  return response.account;
}

export async function archiveAccount(id: string): Promise<FinancialAccount> {
  const response = await apiFetch<AccountSingleResponse>(
    `/api/accounts/${encodeURIComponent(id)}`,
    {
      method: 'DELETE',
    },
  );
  return response.account;
}
