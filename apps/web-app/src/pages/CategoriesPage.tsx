import {
  AlertCircle,
  ChevronsDownUp,
  ChevronsUpDown,
  FolderTree,
  Lock,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Tags,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { CategoryFormDialog } from '@/features/categories/CategoryFormDialog';
import { CategoryTreeItem } from '@/features/categories/CategoryTreeItem';
import { DeleteCategoryDialog } from '@/features/categories/DeleteCategoryDialog';
import type { CategoryScope, CategoryTreeNode } from '@/features/categories/categories.types';
import {
  collectExpandableIds,
  countCategories,
  filterCategoryTree,
} from '@/features/categories/category.utils';
import { useCategoriesTree } from '@/features/categories/useCategories';
import { ApiError } from '@/lib/api-client';
import { cn } from '@/lib/utils';

const SCOPE_OPTIONS: readonly { value: CategoryScope; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'system', label: 'System' },
  { value: 'user', label: 'Custom' },
];

function CategoriesTreeSkeleton() {
  return (
    <Card className="border-border bg-card/75 py-4">
      <CardContent className="flex flex-col gap-3 px-4 sm:px-5">
        {[0, 1, 2, 3, 4, 5].map(index => (
          <div key={index} className="flex items-center justify-between gap-3 py-1.5">
            <div className="flex min-w-0 flex-1 items-center gap-2.5">
              <div className="size-7 shrink-0 animate-pulse rounded-lg bg-secondary" />
              <div className="h-4 w-36 animate-pulse rounded bg-secondary sm:w-48" />
              <div className="h-5 w-14 animate-pulse rounded-full bg-secondary/70" />
            </div>
            <div className="h-8 w-8 shrink-0 animate-pulse rounded-lg bg-secondary/70" />
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

export function CategoriesPage() {
  const [scope, setScope] = useState<CategoryScope>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set());

  const [formOpen, setFormOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<CategoryTreeNode | null>(null);
  const [defaultParentId, setDefaultParentId] = useState<string | null>(null);
  const [deletingCategory, setDeletingCategory] = useState<CategoryTreeNode | null>(null);

  const allCategoriesQuery = useCategoriesTree('all');
  const scopedCategoriesQuery = useCategoriesTree(scope);

  const allCategories = useMemo(() => allCategoriesQuery.data ?? [], [allCategoriesQuery.data]);
  const counts = useMemo(() => countCategories(allCategories), [allCategories]);

  const filteredTree = useMemo(
    () => filterCategoryTree(scopedCategoriesQuery.data ?? [], searchQuery),
    [scopedCategoriesQuery.data, searchQuery],
  );

  const allExpandableIds = useMemo(() => collectExpandableIds(filteredTree), [filteredTree]);

  const hasSearchQuery = searchQuery.trim().length > 0;

  const isAllExpanded = useMemo(() => {
    if (allExpandableIds.size === 0) {
      return false;
    }
    for (const id of allExpandableIds) {
      if (!expandedIds.has(id)) {
        return false;
      }
    }
    return true;
  }, [allExpandableIds, expandedIds]);

  function handleToggleExpand(id: string) {
    setExpandedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }

  function handleToggleExpandAll() {
    if (isAllExpanded) {
      setExpandedIds(new Set());
    } else {
      setExpandedIds(new Set(allExpandableIds));
    }
  }

  function handleOpenCreate(parentId: string | null = null) {
    setEditingCategory(null);
    setDefaultParentId(parentId);
    setFormOpen(true);
  }

  function handleAddSubcategory(parent: CategoryTreeNode) {
    handleOpenCreate(parent.id);
  }

  function handleOpenEdit(category: CategoryTreeNode) {
    setDefaultParentId(null);
    setEditingCategory(category);
    setFormOpen(true);
  }

  return (
    <div className="flex min-w-0 flex-col gap-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
            Categories
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Organize your spending and income with built-in system categories and custom
            subcategories.
          </p>
        </div>

        <Button
          type="button"
          onClick={() => {
            handleOpenCreate(null);
          }}
          className="min-h-10 w-full sm:w-auto sm:shrink-0"
        >
          <Plus className="size-4" />
          <span>Add category</span>
        </Button>
      </header>

      <section aria-label="Category summary" className="grid grid-cols-3 gap-2.5 sm:gap-4">
        <Card className="border-border bg-card/75 py-4">
          <CardContent className="flex flex-col gap-1 px-3.5 sm:px-5">
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <FolderTree className="size-3.5 shrink-0 text-primary" />
              <span className="truncate">Total</span>
            </div>
            {allCategoriesQuery.isPending ? (
              <div className="h-7 w-10 animate-pulse rounded bg-secondary" />
            ) : (
              <p className="text-xl font-semibold tracking-tight text-foreground tabular-nums sm:text-2xl">
                {counts.total}
              </p>
            )}
          </CardContent>
        </Card>

        <Card className="border-border bg-card/75 py-4">
          <CardContent className="flex flex-col gap-1 px-3.5 sm:px-5">
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <Lock className="size-3.5 shrink-0 text-muted-foreground" />
              <span className="truncate">System</span>
            </div>
            {allCategoriesQuery.isPending ? (
              <div className="h-7 w-10 animate-pulse rounded bg-secondary" />
            ) : (
              <p className="text-xl font-semibold tracking-tight text-foreground tabular-nums sm:text-2xl">
                {counts.system}
              </p>
            )}
          </CardContent>
        </Card>

        <Card className="border-border bg-card/75 py-4">
          <CardContent className="flex flex-col gap-1 px-3.5 sm:px-5">
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <Sparkles className="size-3.5 shrink-0 text-primary" />
              <span className="truncate">Custom</span>
            </div>
            {allCategoriesQuery.isPending ? (
              <div className="h-7 w-10 animate-pulse rounded bg-secondary" />
            ) : (
              <p className="text-xl font-semibold tracking-tight text-foreground tabular-nums sm:text-2xl">
                {counts.custom}
              </p>
            )}
          </CardContent>
        </Card>
      </section>

      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div
          role="group"
          aria-label="Filter categories by scope"
          className="inline-flex w-full rounded-xl border border-border bg-card/75 p-1 md:w-auto md:shrink-0"
        >
          {SCOPE_OPTIONS.map(option => {
            const isActive = scope === option.value;
            return (
              <button
                key={option.value}
                type="button"
                aria-pressed={isActive}
                onClick={() => {
                  setScope(option.value);
                }}
                className={cn(
                  'min-h-9 flex-1 rounded-lg px-3.5 text-xs font-medium transition-colors md:flex-none',
                  isActive
                    ? 'bg-primary/15 text-foreground ring-1 ring-primary/30'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {option.label}
              </button>
            );
          })}
        </div>

        <div className="flex min-w-0 flex-1 flex-col gap-2 sm:flex-row sm:items-center md:max-w-lg">
          <div className="relative min-w-0 flex-1">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-text-muted"
            />
            <Input
              type="search"
              value={searchQuery}
              onChange={event => {
                setSearchQuery(event.target.value);
              }}
              placeholder="Search categories…"
              aria-label="Search categories"
              className="pr-9 pl-9"
            />
            {hasSearchQuery && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                }}
                aria-label="Clear search"
                className="absolute top-1/2 right-2.5 flex size-6 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground"
              >
                <X className="size-3.5" />
              </button>
            )}
          </div>

          <Button
            type="button"
            variant="outline"
            onClick={handleToggleExpandAll}
            disabled={allExpandableIds.size === 0 || hasSearchQuery}
            className="min-h-10 shrink-0"
          >
            {isAllExpanded ? (
              <>
                <ChevronsDownUp className="size-4" />
                <span>Collapse all</span>
              </>
            ) : (
              <>
                <ChevronsUpDown className="size-4" />
                <span>Expand all</span>
              </>
            )}
          </Button>
        </div>
      </div>

      {scopedCategoriesQuery.isPending ? (
        <CategoriesTreeSkeleton />
      ) : scopedCategoriesQuery.isError ? (
        <Card className="border-destructive/40 bg-destructive/5 py-6">
          <CardContent className="flex flex-col items-start justify-between gap-4 px-5 sm:flex-row sm:items-center">
            <div className="flex items-start gap-3">
              <AlertCircle className="mt-0.5 size-5 shrink-0 text-destructive" />
              <div className="min-w-0">
                <p className="text-sm font-medium text-foreground">Unable to load categories</p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {scopedCategoriesQuery.error instanceof ApiError
                    ? scopedCategoriesQuery.error.message
                    : 'Please check your connection and try again.'}
                </p>
              </div>
            </div>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                void scopedCategoriesQuery.refetch();
              }}
            >
              <RefreshCw className="size-4" />
              <span>Retry</span>
            </Button>
          </CardContent>
        </Card>
      ) : filteredTree.length === 0 ? (
        <Card className="border-dashed border-border-strong bg-card/60 py-10">
          <CardContent className="flex flex-col items-center justify-center px-5 text-center">
            <div className="mb-4 flex size-12 items-center justify-center rounded-2xl bg-primary/15 text-primary">
              <Tags className="size-6" />
            </div>
            {hasSearchQuery ? (
              <>
                <h2 className="text-lg font-semibold text-foreground">No matching categories</h2>
                <p className="mt-1.5 max-w-md text-sm text-muted-foreground">
                  No categories matched &ldquo;{searchQuery.trim()}&rdquo;. Try a different search
                  term or clear the filter.
                </p>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setSearchQuery('');
                  }}
                  className="mt-5 min-h-10"
                >
                  Clear search
                </Button>
              </>
            ) : scope === 'user' ? (
              <>
                <h2 className="text-lg font-semibold text-foreground">No custom categories yet</h2>
                <p className="mt-1.5 max-w-md text-sm text-muted-foreground">
                  Create custom top-level categories or nest subcategories under any built-in system
                  category.
                </p>
                <Button
                  type="button"
                  onClick={() => {
                    handleOpenCreate(null);
                  }}
                  size="lg"
                  className="mt-5 min-h-11"
                >
                  <Plus className="size-4" />
                  <span>Create your first category</span>
                </Button>
              </>
            ) : (
              <>
                <h2 className="text-lg font-semibold text-foreground">No categories available</h2>
                <p className="mt-1.5 max-w-md text-sm text-muted-foreground">
                  Add a custom category to start organizing your transactions and budgets.
                </p>
                <Button
                  type="button"
                  onClick={() => {
                    handleOpenCreate(null);
                  }}
                  size="lg"
                  className="mt-5 min-h-11"
                >
                  <Plus className="size-4" />
                  <span>Add category</span>
                </Button>
              </>
            )}
          </CardContent>
        </Card>
      ) : (
        <Card className="border-border bg-card/75 py-3">
          <CardContent className="px-2 sm:px-3">
            <div role="tree" aria-label="Transaction categories" className="flex flex-col gap-0.5">
              {filteredTree.map(node => (
                <CategoryTreeItem
                  key={node.id}
                  node={node}
                  expandedIds={expandedIds}
                  forceExpand={hasSearchQuery}
                  onToggleExpand={handleToggleExpand}
                  onAddSubcategory={handleAddSubcategory}
                  onEdit={handleOpenEdit}
                  onDelete={setDeletingCategory}
                />
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      <CategoryFormDialog
        open={formOpen}
        onOpenChange={nextOpen => {
          setFormOpen(nextOpen);
          if (!nextOpen) {
            setEditingCategory(null);
            setDefaultParentId(null);
          }
        }}
        category={editingCategory}
        defaultParentId={defaultParentId}
        categories={allCategories}
      />

      <DeleteCategoryDialog
        category={deletingCategory}
        open={deletingCategory !== null}
        onOpenChange={nextOpen => {
          if (!nextOpen) {
            setDeletingCategory(null);
          }
        }}
      />
    </div>
  );
}
