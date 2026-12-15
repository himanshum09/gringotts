import {
  AlertCircle,
  Calendar,
  CalendarRange,
  ChevronLeft,
  ChevronRight,
  PieChart,
  Plus,
  RefreshCw,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { useAccounts } from '@/features/accounts/useAccounts';
import { BudgetCard } from '@/features/budgets/BudgetCard';
import { BudgetFormDialog } from '@/features/budgets/BudgetFormDialog';
import { BudgetSummaryCards } from '@/features/budgets/BudgetSummaryCards';
import type { BudgetPeriodType, BudgetProgressItem } from '@/features/budgets/budgets.types';
import { DeleteBudgetDialog } from '@/features/budgets/DeleteBudgetDialog';
import { useBudgets, useBudgetsSummary, useEventBudgets } from '@/features/budgets/useBudgets';
import type { CategoryTreeNode } from '@/features/categories/categories.types';
import { useCategoriesTree } from '@/features/categories/useCategories';
import {
  formatMonthLabel,
  getCurrentMonthKey,
  shiftMonthKey,
} from '@/features/transactions/transaction.utils';

function collectParentCategoryIds(nodes: CategoryTreeNode[]): Set<string> {
  const parents = new Set<string>();
  const stack = [...nodes];

  while (stack.length > 0) {
    const node = stack.pop();
    if (!node) continue;
    if (node.children.length > 0) {
      parents.add(node.id);
      for (const child of node.children) {
        stack.push(child);
      }
    }
  }

  return parents;
}

export function BudgetingPage() {
  const currentMonth = getCurrentMonthKey();
  const [month, setMonth] = useState<string>(currentMonth);
  const [formOpen, setFormOpen] = useState(false);
  const [defaultPeriodType, setDefaultPeriodType] = useState<BudgetPeriodType>('monthly');
  const [editingBudget, setEditingBudget] = useState<BudgetProgressItem | null>(null);
  const [deletingBudget, setDeletingBudget] = useState<BudgetProgressItem | null>(null);

  const budgetsQuery = useBudgets(month);
  const eventBudgetsQuery = useEventBudgets();
  const summaryQuery = useBudgetsSummary(month);
  const categoriesQuery = useCategoriesTree();
  const accountsQuery = useAccounts(false);

  const categories = useMemo(() => categoriesQuery.data ?? [], [categoriesQuery.data]);

  const parentCategoryIds = useMemo(() => collectParentCategoryIds(categories), [categories]);

  const defaultCurrency = useMemo(() => {
    const firstAccount = accountsQuery.data?.[0];
    return firstAccount?.currency ?? 'USD';
  }, [accountsQuery.data]);

  const allBudgets = useMemo(() => budgetsQuery.data?.budgets ?? [], [budgetsQuery.data?.budgets]);

  const eventBudgets = useMemo(
    () => eventBudgetsQuery.data?.budgets ?? [],
    [eventBudgetsQuery.data?.budgets],
  );

  const overallBudgets = useMemo(
    () => allBudgets.filter(item => item.categoryId === null),
    [allBudgets],
  );

  const categoryBudgets = useMemo(
    () => allBudgets.filter(item => item.categoryId !== null),
    [allBudgets],
  );

  const isCurrentMonth = month === currentMonth;

  function openCreateDialog(periodType: BudgetPeriodType = 'monthly') {
    setEditingBudget(null);
    setDefaultPeriodType(periodType);
    setFormOpen(true);
  }

  function openEditDialog(budget: BudgetProgressItem) {
    setEditingBudget(budget);
    setFormOpen(true);
  }

  function handleFormOpenChange(nextOpen: boolean) {
    setFormOpen(nextOpen);
    if (!nextOpen) {
      setEditingBudget(null);
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-6xl min-w-0 flex-col gap-6">
      {/* Page Header */}
      <header className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
            Budgeting
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Track overall monthly caps and category targets with real-time spending progress.
          </p>
        </div>

        <Button
          type="button"
          onClick={() => {
            openCreateDialog('monthly');
          }}
          className="min-h-10 w-full shrink-0 sm:w-auto"
        >
          <Plus className="size-4" />
          <span>Create budget</span>
        </Button>
      </header>

      {/* Month Navigator */}
      <section
        aria-label="Budget month selector"
        className="flex flex-col gap-3 rounded-2xl border border-border bg-card/80 p-3 sm:flex-row sm:items-center sm:justify-between sm:px-4"
      >
        <div className="flex min-w-0 items-center justify-between gap-2 sm:justify-start">
          <Button
            type="button"
            variant="outline"
            size="icon"
            onClick={() => {
              setMonth(prev => shiftMonthKey(prev, -1));
            }}
            aria-label="Previous month"
            className="size-9 shrink-0"
          >
            <ChevronLeft className="size-4" />
          </Button>

          <div className="flex min-w-0 items-center gap-2 px-1">
            <Calendar className="size-4 shrink-0 text-primary" />
            <span className="truncate text-sm font-semibold text-foreground sm:text-base">
              {formatMonthLabel(month)}
            </span>
          </div>

          <Button
            type="button"
            variant="outline"
            size="icon"
            onClick={() => {
              setMonth(prev => shiftMonthKey(prev, 1));
            }}
            aria-label="Next month"
            className="size-9 shrink-0"
          >
            <ChevronRight className="size-4" />
          </Button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 sm:justify-end">
          {!isCurrentMonth && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                setMonth(currentMonth);
              }}
              className="min-h-9 text-xs text-primary hover:text-primary"
            >
              This month
            </Button>
          )}
          <Badge variant="secondary" className="tabular-nums">
            {allBudgets.length} {allBudgets.length === 1 ? 'budget' : 'budgets'}
          </Badge>
        </div>
      </section>

      {/* KPI Summary Strip */}
      <BudgetSummaryCards
        summary={summaryQuery.data}
        isLoading={summaryQuery.isPending}
        isError={summaryQuery.isError}
        onRetry={() => {
          void summaryQuery.refetch();
        }}
      />

      {/* Budgets List / Loading / Error / Empty */}
      {budgetsQuery.isPending ? (
        <section
          aria-label="Loading budgets"
          className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3"
        >
          {[0, 1, 2].map(index => (
            <Card key={index} className="gap-4 border-border bg-card/70 py-5">
              <CardContent className="flex flex-col gap-4 px-5">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <div className="size-9 animate-pulse rounded-xl bg-secondary" />
                    <div className="flex flex-col gap-1.5">
                      <div className="h-4 w-32 animate-pulse rounded bg-secondary" />
                      <div className="h-3 w-24 animate-pulse rounded bg-secondary/70" />
                    </div>
                  </div>
                  <div className="h-5 w-16 animate-pulse rounded-full bg-secondary" />
                </div>
                <div className="h-2.5 w-full animate-pulse rounded-full bg-secondary" />
                <div className="h-14 w-full animate-pulse rounded-xl bg-secondary/60" />
              </CardContent>
            </Card>
          ))}
        </section>
      ) : budgetsQuery.isError ? (
        <Card className="border-destructive/40 bg-destructive/5 py-5">
          <CardContent className="flex flex-col items-start justify-between gap-3 px-4 sm:flex-row sm:items-center sm:px-5">
            <div className="flex items-start gap-2.5 text-sm text-destructive">
              <AlertCircle className="mt-0.5 size-4 shrink-0" />
              <span>Could not load budgets for {formatMonthLabel(month)}.</span>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                void budgetsQuery.refetch();
              }}
              className="min-h-9"
            >
              <RefreshCw className="size-3.5" />
              <span>Retry</span>
            </Button>
          </CardContent>
        </Card>
      ) : allBudgets.length === 0 ? (
        <Card className="border-dashed border-border-strong bg-card/60 py-10">
          <CardContent className="flex flex-col items-center justify-center gap-3 px-4 text-center sm:px-6">
            <div className="flex size-12 items-center justify-center rounded-2xl bg-primary/15 text-primary">
              <PieChart className="size-6" />
            </div>
            <div className="max-w-md space-y-1">
              <h2 className="text-base font-semibold text-foreground">
                No budgets set for {formatMonthLabel(month)}
              </h2>
              <p className="text-sm text-muted-foreground">
                Create an overall monthly spending cap or set targets for individual categories to
                monitor your spending in real time.
              </p>
            </div>
            <Button
              type="button"
              onClick={() => {
                openCreateDialog('monthly');
              }}
              className="mt-2 min-h-10"
            >
              <Plus className="size-4" />
              <span>Create your first budget for this month</span>
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="flex flex-col gap-6">
          {/* Overall Monthly Budgets */}
          {overallBudgets.length > 0 && (
            <section aria-label="Overall monthly budgets" className="flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold tracking-wide text-muted-foreground uppercase">
                  Overall Monthly Budgets
                </h2>
                <Badge variant="secondary" className="tabular-nums">
                  {overallBudgets.length}
                </Badge>
              </div>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {overallBudgets.map(budget => (
                  <BudgetCard
                    key={budget.id}
                    budget={budget}
                    onEdit={openEditDialog}
                    onDelete={setDeletingBudget}
                  />
                ))}
              </div>
            </section>
          )}

          {/* Category Budgets */}
          {categoryBudgets.length > 0 && (
            <section aria-label="Category budgets" className="flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold tracking-wide text-muted-foreground uppercase">
                  Category Budgets
                </h2>
                <Badge variant="secondary" className="tabular-nums">
                  {categoryBudgets.length}
                </Badge>
              </div>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                {categoryBudgets.map(budget => (
                  <BudgetCard
                    key={budget.id}
                    budget={budget}
                    hasSubcategories={
                      budget.categoryId !== null && parentCategoryIds.has(budget.categoryId)
                    }
                    onEdit={openEditDialog}
                    onDelete={setDeletingBudget}
                  />
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {/* Event & Multi-Month Budgets Section */}
      <section aria-label="Event and multi-month budgets" className="flex flex-col gap-4 pt-2">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-center gap-2">
            <CalendarRange className="size-4 shrink-0 text-primary" />
            <h2 className="truncate text-base font-semibold text-foreground sm:text-lg">
              Event &amp; Multi-Month Budgets
            </h2>
            <Badge variant="secondary" className="tabular-nums">
              {eventBudgets.length}
            </Badge>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              openCreateDialog('custom');
            }}
            className="min-h-9 w-full shrink-0 sm:w-auto"
          >
            <Plus className="size-4" />
            <span>New event budget</span>
          </Button>
        </div>

        {eventBudgetsQuery.isPending ? (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {[0, 1].map(index => (
              <Card key={index} className="gap-4 border-border bg-card/70 py-5">
                <CardContent className="flex flex-col gap-4 px-5">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <div className="size-9 animate-pulse rounded-xl bg-secondary" />
                      <div className="flex flex-col gap-1.5">
                        <div className="h-4 w-32 animate-pulse rounded bg-secondary" />
                        <div className="h-3 w-28 animate-pulse rounded bg-secondary/70" />
                      </div>
                    </div>
                    <div className="h-5 w-16 animate-pulse rounded-full bg-secondary" />
                  </div>
                  <div className="h-2.5 w-full animate-pulse rounded-full bg-secondary" />
                  <div className="h-14 w-full animate-pulse rounded-xl bg-secondary/60" />
                </CardContent>
              </Card>
            ))}
          </div>
        ) : eventBudgetsQuery.isError ? (
          <Card className="border-destructive/40 bg-destructive/5 py-5">
            <CardContent className="flex flex-col items-start justify-between gap-3 px-4 sm:flex-row sm:items-center sm:px-5">
              <div className="flex items-start gap-2.5 text-sm text-destructive">
                <AlertCircle className="mt-0.5 size-4 shrink-0" />
                <span>Could not load event budgets right now.</span>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  void eventBudgetsQuery.refetch();
                }}
                className="min-h-9"
              >
                <RefreshCw className="size-3.5" />
                <span>Retry</span>
              </Button>
            </CardContent>
          </Card>
        ) : eventBudgets.length === 0 ? (
          <Card className="border-dashed border-border-strong bg-card/60 py-8">
            <CardContent className="flex flex-col items-center justify-center gap-3 px-4 text-center sm:px-6">
              <div className="flex size-11 items-center justify-center rounded-2xl bg-primary/15 text-primary">
                <CalendarRange className="size-5" />
              </div>
              <div className="max-w-md space-y-1">
                <h3 className="text-sm font-semibold text-foreground sm:text-base">
                  Plan multi-month events &amp; milestones
                </h3>
                <p className="text-xs text-muted-foreground sm:text-sm">
                  Create a custom date-range budget for a Wedding, vacation, or home renovation and
                  track spending across multiple months in one place.
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  openCreateDialog('custom');
                }}
                className="mt-1 min-h-10"
              >
                <Plus className="size-4" />
                <span>Create event budget</span>
              </Button>
            </CardContent>
          </Card>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {eventBudgets.map(budget => (
              <BudgetCard
                key={budget.id}
                budget={budget}
                hasSubcategories={
                  budget.categoryId !== null && parentCategoryIds.has(budget.categoryId)
                }
                onEdit={openEditDialog}
                onDelete={setDeletingBudget}
              />
            ))}
          </div>
        )}
      </section>

      {/* Dialogs */}
      <BudgetFormDialog
        open={formOpen}
        onOpenChange={handleFormOpenChange}
        budget={editingBudget}
        activeMonth={month}
        defaultCurrency={defaultCurrency}
        defaultPeriodType={defaultPeriodType}
        categories={categories}
      />

      <DeleteBudgetDialog
        budget={deletingBudget}
        open={deletingBudget !== null}
        onOpenChange={nextOpen => {
          if (!nextOpen) {
            setDeletingBudget(null);
          }
        }}
      />
    </div>
  );
}
