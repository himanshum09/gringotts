import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { loanKeys } from '@/features/loans/useLoans';
import {
  archiveAccount,
  createAccount,
  getAccountsSummary,
  listAccounts,
  updateAccount,
} from './accounts.api';
import type { CreateAccountPayload, UpdateAccountPayload } from './accounts.types';

export const accountKeys = {
  all: ['accounts'] as const,
  list: (includeInactive: boolean) => ['accounts', 'list', { includeInactive }] as const,
  summary: () => ['accounts', 'summary'] as const,
};

export function useAccounts(includeInactive = false) {
  return useQuery({
    queryKey: accountKeys.list(includeInactive),
    queryFn: () => listAccounts({ includeInactive }),
  });
}

export function useAccountsSummary() {
  return useQuery({
    queryKey: accountKeys.summary(),
    queryFn: getAccountsSummary,
  });
}

export function useCreateAccount() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: CreateAccountPayload) => createAccount(payload),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: accountKeys.all }),
        queryClient.invalidateQueries({ queryKey: loanKeys.all }),
      ]);
    },
  });
}

export interface UpdateAccountVariables {
  id: string;
  payload: UpdateAccountPayload;
}

export function useUpdateAccount() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, payload }: UpdateAccountVariables) => updateAccount(id, payload),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: accountKeys.all }),
        queryClient.invalidateQueries({ queryKey: loanKeys.all }),
      ]);
    },
  });
}

export function useArchiveAccount() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => archiveAccount(id),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: accountKeys.all }),
        queryClient.invalidateQueries({ queryKey: loanKeys.all }),
      ]);
    },
  });
}
