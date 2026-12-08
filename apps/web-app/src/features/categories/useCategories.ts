import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  createCategory,
  deleteCategory,
  listCategoriesFlat,
  listCategoriesTree,
  updateCategory,
} from './categories.api';
import type {
  CategoryScope,
  CreateCategoryPayload,
  UpdateCategoryPayload,
} from './categories.types';

export const categoryKeys = {
  all: ['categories'] as const,
  tree: (scope: CategoryScope = 'all') => ['categories', 'tree', { scope }] as const,
  flat: (scope: CategoryScope = 'all') => ['categories', 'flat', { scope }] as const,
};

export function useCategoriesTree(scope: CategoryScope = 'all') {
  return useQuery({
    queryKey: categoryKeys.tree(scope),
    queryFn: () => listCategoriesTree(scope),
  });
}

export function useCategoriesFlat(scope: CategoryScope = 'all') {
  return useQuery({
    queryKey: categoryKeys.flat(scope),
    queryFn: () => listCategoriesFlat(scope),
  });
}

export function useCreateCategory() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: CreateCategoryPayload) => createCategory(payload),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: categoryKeys.all });
    },
  });
}

export interface UpdateCategoryVariables {
  id: string;
  payload: UpdateCategoryPayload;
}

export function useUpdateCategory() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, payload }: UpdateCategoryVariables) => updateCategory(id, payload),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: categoryKeys.all });
    },
  });
}

export function useDeleteCategory() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => deleteCategory(id),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: categoryKeys.all });
    },
  });
}
