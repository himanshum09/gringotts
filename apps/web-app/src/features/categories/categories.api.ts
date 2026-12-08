import { apiFetch } from '@/lib/api-client';
import type {
  Category,
  CategoryScope,
  CategoryTreeNode,
  CreateCategoryPayload,
  UpdateCategoryPayload,
} from './categories.types';

interface CategoriesTreeResponse {
  view: 'tree';
  categories: CategoryTreeNode[];
}

interface CategoriesFlatResponse {
  view: 'flat';
  categories: Category[];
}

interface CategorySingleResponse {
  category: Category;
}

export async function listCategoriesTree(
  scope: CategoryScope = 'all',
): Promise<CategoryTreeNode[]> {
  const params = new URLSearchParams({
    view: 'tree',
    scope,
  });
  const response = await apiFetch<CategoriesTreeResponse>(`/api/categories?${params.toString()}`);
  return response.categories;
}

export async function listCategoriesFlat(scope: CategoryScope = 'all'): Promise<Category[]> {
  const params = new URLSearchParams({
    view: 'flat',
    scope,
  });
  const response = await apiFetch<CategoriesFlatResponse>(`/api/categories?${params.toString()}`);
  return response.categories;
}

export async function createCategory(payload: CreateCategoryPayload): Promise<Category> {
  const response = await apiFetch<CategorySingleResponse>('/api/categories', {
    method: 'POST',
    body: payload,
  });
  return response.category;
}

export async function updateCategory(
  id: string,
  payload: UpdateCategoryPayload,
): Promise<Category> {
  const response = await apiFetch<CategorySingleResponse>(
    `/api/categories/${encodeURIComponent(id)}`,
    {
      method: 'PATCH',
      body: payload,
    },
  );
  return response.category;
}

export async function deleteCategory(id: string): Promise<void> {
  await apiFetch<undefined>(`/api/categories/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}
