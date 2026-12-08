export type CategoryScope = 'all' | 'system' | 'user';
export type CategoryView = 'tree' | 'flat';

export interface Category {
  id: string;
  name: string;
  icon: string | null;
  color: string | null;
  isSystem: boolean;
  parentCategoryId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CategoryTreeNode extends Category {
  children: CategoryTreeNode[];
}

export interface CreateCategoryPayload {
  name: string;
  icon?: string | null;
  color?: string | null;
  parentCategoryId?: string | null;
}

export interface UpdateCategoryPayload {
  name?: string;
  icon?: string | null;
  color?: string | null;
  parentCategoryId?: string | null;
}
