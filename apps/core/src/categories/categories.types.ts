import type { TransactionCategoryId, UserId } from '@fin-folio/db';

export type CategoryScope = 'all' | 'system' | 'user';
export type CategoryView = 'tree' | 'flat';

export interface CategoryRecord {
  id: TransactionCategoryId;
  userIdentityId: UserId | null;
  name: string;
  icon: string | null;
  color: string | null;
  isSystem: boolean;
  parentCategoryId: TransactionCategoryId | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface CategoryResponse {
  id: TransactionCategoryId;
  name: string;
  icon: string | null;
  color: string | null;
  isSystem: boolean;
  parentCategoryId: TransactionCategoryId | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface CategoryTreeNode extends CategoryResponse {
  children: CategoryTreeNode[];
}

export type ListCategoriesResponse =
  | { view: 'flat'; categories: CategoryResponse[] }
  | { view: 'tree'; categories: CategoryTreeNode[] };
