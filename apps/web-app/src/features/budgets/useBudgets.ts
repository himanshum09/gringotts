import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  createBudget,
  deleteBudget,
  getBudgetsSummary,
  listBudgets,
  listEventBudgets,
  updateBudget,
} from './budgets.api';
import type { CreateBudgetPayload, UpdateBudgetPayload } from './budgets.types';

export const budgetKeys = {
  all: ['budgets'] as const,
  list: (month: string, currency?: string) =>
    ['budgets', 'list', { month, currency: currency ?? null }] as const,
  events: (currency?: string) => ['budgets', 'events', { currency: currency ?? null }] as const,
  summary: (month: string, currency?: string) =>
    ['budgets', 'summary', { month, currency: currency ?? null }] as const,
};

export function useBudgets(month: string, currency?: string) {
  return useQuery({
    queryKey: budgetKeys.list(month, currency),
    queryFn: () => listBudgets(month, currency),
  });
}

export function useEventBudgets(currency?: string) {
  return useQuery({
    queryKey: budgetKeys.events(currency),
    queryFn: () => listEventBudgets(currency),
  });
}

export function useBudgetsSummary(month: string, currency?: string) {
  return useQuery({
    queryKey: budgetKeys.summary(month, currency),
    queryFn: () => getBudgetsSummary(month, currency),
  });
}

export function useCreateBudget() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: CreateBudgetPayload) => createBudget(payload),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: budgetKeys.all });
    },
  });
}

export interface UpdateBudgetVariables {
  id: string;
  payload: UpdateBudgetPayload;
}

export function useUpdateBudget() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, payload }: UpdateBudgetVariables) => updateBudget(id, payload),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: budgetKeys.all });
    },
  });
}

export function useDeleteBudget() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => deleteBudget(id),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: budgetKeys.all });
    },
  });
}
