import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createLoan, deleteLoan, getLoansSummary, listLoans, updateLoan } from './loans.api';
import type { CreateLoanPayload, UpdateLoanPayload } from './loans.types';

export const loanKeys = {
  all: ['loans'] as const,
  list: (includeInactive: boolean) => ['loans', 'list', { includeInactive }] as const,
  summary: () => ['loans', 'summary'] as const,
};

export function useLoans(includeInactive = false) {
  return useQuery({
    queryKey: loanKeys.list(includeInactive),
    queryFn: () => listLoans(includeInactive),
  });
}

export function useLoansSummary() {
  return useQuery({
    queryKey: loanKeys.summary(),
    queryFn: getLoansSummary,
  });
}

export function useCreateLoan() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: CreateLoanPayload) => createLoan(payload),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: loanKeys.all });
    },
  });
}

export interface UpdateLoanVariables {
  id: string;
  payload: UpdateLoanPayload;
}

export function useUpdateLoan() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, payload }: UpdateLoanVariables) => updateLoan(id, payload),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: loanKeys.all });
    },
  });
}

export function useDeleteLoan() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => deleteLoan(id),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: loanKeys.all });
    },
  });
}
