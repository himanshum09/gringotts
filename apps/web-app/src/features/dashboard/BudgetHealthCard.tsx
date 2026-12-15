import { AlertCircle, ArrowRight, CalendarRange, Layers, PiggyBank, RefreshCw } from 'lucide-react';
import { Link } from 'react-router';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { formatDateRangeLabel, getEventBudgetLifecycle } from '@/features/budgets/budget.utils';
import type { BudgetProgressItem, BudgetStatus } from '@/features/budgets/budgets.types';
import { useBudgets, useBudgetsSummary } from '@/features/budgets/useBudgets';
import { formatMonthLabel } from '@/features/transactions/transaction.utils';
import { formatCurrency } from '@/lib/format';
import { cn } from '@/lib/utils';

const STATUS_PRIORITY: Record<BudgetStatus, number> = {
  exceeded: 0,
  warning: 1,
  on_track: 2,
};

const STATUS_STYLE: Record<
  BudgetStatus,
  {
    label: string;
    barClassName: string;
    textClassName: string;
  }
> = {
  exceeded: {
    label: 'Exceeded',
    barClassName: 'bg-negative',
    textClassName: 'text-negative',
  },
  warning: {
    label: 'Warning',
    barClassName: 'bg-warning',
    textClassName: 'text-warning',
  },
  on_track: {
    label: 'On track',
    barClassName: 'bg-positive',
    textClassName: 'text-positive',
  },
};

function sortByUrgency(budgets: BudgetProgressItem[]): BudgetProgressItem[] {
  return [...budgets].sort((a, b) => {
    const priorityDiff = STATUS_PRIORITY[a.status] - STATUS_PRIORITY[b.status];
    if (priorityDiff !== 0) {
      return priorityDiff;
    }
    return b.percentUsed - a.percentUsed;
  });
}

export interface BudgetHealthCardProps {
  currentMonth: string;
  selectedCurrency: string | null;
}

export function BudgetHealthCard({ currentMonth, selectedCurrency }: BudgetHealthCardProps) {
  const currencyFilter = selectedCurrency ?? undefined;
  const budgetsQuery = useBudgets(currentMonth, currencyFilter);
  const summaryQuery = useBudgetsSummary(currentMonth, currencyFilter);

  const isLoading = budgetsQuery.isPending || summaryQuery.isPending;
  const isError = budgetsQuery.isError || summaryQuery.isError;
  const monthLabel = formatMonthLabel(currentMonth);

  const budgets = budgetsQuery.data?.budgets ?? [];
  const topBudgets = sortByUrgency(budgets).slice(0, 4);
  const remainingCount = Math.max(0, budgets.length - topBudgets.length);

  const activeEventBudgets = sortByUrgency(
    (summaryQuery.data?.eventBudgets ?? []).filter(
      item => getEventBudgetLifecycle(item.startDate, item.endDate) !== 'ended',
    ),
  );
  const topEventBudgets = activeEventBudgets.slice(0, 2);
  const hasAnyBudgets = budgets.length > 0 || topEventBudgets.length > 0;

  const currencySummary =
    summaryQuery.data?.currencies.find(item => item.currency === selectedCurrency) ??
    summaryQuery.data?.currencies[0];

  const onTrackCount = currencySummary?.onTrackCount ?? 0;
  const warningCount = currencySummary?.warningCount ?? 0;
  const exceededCount = currencySummary?.exceededCount ?? 0;

  return (
    <Card className="h-full gap-4 border-border bg-card/95 py-4 shadow-sm sm:py-5">
      <CardHeader className="px-4 pb-0 sm:px-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/15 text-primary">
              <PiggyBank className="size-4" />
            </div>
            <div className="min-w-0">
              <CardTitle className="truncate text-sm font-semibold text-foreground sm:text-base">
                Budget Health
              </CardTitle>
              <p className="truncate text-xs text-muted-foreground">
                {monthLabel}
                {selectedCurrency ? ` · ${selectedCurrency}` : ''}
              </p>
            </div>
          </div>

          <Button asChild variant="ghost" size="sm" className="h-8 px-2.5 text-xs text-primary">
            <Link to="/budgeting">
              <span>Manage budgets</span>
              <ArrowRight className="size-3.5" />
            </Link>
          </Button>
        </div>
      </CardHeader>

      <CardContent className="flex min-w-0 flex-col gap-4 px-4 sm:px-5">
        {isLoading ? (
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap gap-2">
              {[0, 1, 2].map(index => (
                <div key={index} className="h-6 w-20 animate-pulse rounded-full bg-secondary" />
              ))}
            </div>
            {[0, 1, 2].map(index => (
              <div
                key={index}
                className="flex flex-col gap-2 rounded-xl border border-border/60 bg-secondary/35 p-3"
              >
                <div className="flex items-center justify-between">
                  <div className="h-3.5 w-28 animate-pulse rounded bg-secondary" />
                  <div className="h-3.5 w-14 animate-pulse rounded bg-secondary" />
                </div>
                <div className="h-2 w-full animate-pulse rounded-full bg-secondary" />
              </div>
            ))}
          </div>
        ) : isError ? (
          <div className="flex flex-col items-start justify-between gap-3 rounded-xl border border-destructive/40 bg-destructive/5 p-4 sm:flex-row sm:items-center">
            <div className="flex items-start gap-2.5 text-sm text-destructive">
              <AlertCircle className="mt-0.5 size-4 shrink-0" />
              <span>Could not load budget health right now.</span>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                void budgetsQuery.refetch();
                void summaryQuery.refetch();
              }}
            >
              <RefreshCw className="size-3.5" />
              <span>Retry</span>
            </Button>
          </div>
        ) : !hasAnyBudgets ? (
          <div className="flex flex-col items-center justify-center gap-2.5 rounded-xl border border-dashed border-border bg-secondary/25 px-4 py-9 text-center">
            <div className="flex size-10 items-center justify-center rounded-xl bg-primary/12 text-primary">
              <PiggyBank className="size-5" />
            </div>
            <p className="text-sm font-medium text-foreground">No budgets set for {monthLabel}</p>
            <p className="max-w-xs text-xs text-muted-foreground">
              Set an overall or category spending cap to monitor your monthly pace automatically.
            </p>
            <Button asChild variant="outline" size="sm" className="mt-1">
              <Link to="/budgeting">Set up budgets</Link>
            </Button>
          </div>
        ) : (
          <>
            {budgets.length > 0 && (
              <>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="positive" className="tabular-nums">
                    {onTrackCount} On track
                  </Badge>
                  <Badge variant="warning" className="tabular-nums">
                    {warningCount} Warning
                  </Badge>
                  <Badge variant="destructive" className="tabular-nums">
                    {exceededCount} Exceeded
                  </Badge>
                </div>

                <div className="flex flex-col gap-2.5">
                  {topBudgets.map(budget => {
                    const isOverall = budget.categoryId === null;
                    const title = isOverall
                      ? 'Overall Monthly Budget'
                      : (budget.categoryName ?? 'Category');
                    const style = STATUS_STYLE[budget.status];
                    const clampedPercent = Math.min(Math.max(budget.percentUsed, 0), 100);
                    const formattedPercent = `${budget.percentUsed.toFixed(0)}%`;

                    return (
                      <div
                        key={budget.id}
                        className="flex min-w-0 flex-col gap-1.5 rounded-xl border border-border/75 bg-secondary/35 px-3 py-2.5"
                      >
                        <div className="flex min-w-0 items-center justify-between gap-2">
                          <div className="flex min-w-0 items-center gap-2">
                            {isOverall ? (
                              <Layers className="size-3.5 shrink-0 text-primary" />
                            ) : (
                              <span
                                aria-hidden="true"
                                className="size-2.5 shrink-0 rounded-full ring-1 ring-white/15"
                                style={{ backgroundColor: budget.categoryColor ?? '#6366f1' }}
                              />
                            )}
                            <span className="truncate text-sm font-medium text-foreground">
                              {title}
                            </span>
                          </div>
                          <span
                            className={cn(
                              'shrink-0 text-xs font-semibold tabular-nums',
                              style.textClassName,
                            )}
                          >
                            {formattedPercent}
                          </span>
                        </div>

                        <div
                          role="progressbar"
                          aria-label={`${title} budget progress`}
                          aria-valuemin={0}
                          aria-valuemax={100}
                          aria-valuenow={Math.round(clampedPercent)}
                          aria-valuetext={`${budget.percentUsed.toFixed(1)}% used (${style.label})`}
                          className="h-2 w-full overflow-hidden rounded-full bg-secondary"
                        >
                          <div
                            className={cn(
                              'h-full rounded-full transition-[width] duration-300 ease-out',
                              style.barClassName,
                            )}
                            style={{ width: `${String(clampedPercent)}%` }}
                          />
                        </div>

                        <div className="flex min-w-0 items-center justify-between gap-2 text-xs text-muted-foreground tabular-nums">
                          <span className="truncate">
                            <span className="font-medium text-foreground">
                              {formatCurrency(budget.spent, budget.currency)}
                            </span>{' '}
                            / {formatCurrency(budget.limit, budget.currency)}
                          </span>
                          <span className="shrink-0">{style.label}</span>
                        </div>
                      </div>
                    );
                  })}

                  {remainingCount > 0 && (
                    <p className="text-right text-xs text-muted-foreground">
                      +{remainingCount} more {remainingCount === 1 ? 'budget' : 'budgets'} on
                      Budgeting
                    </p>
                  )}
                </div>
              </>
            )}

            {topEventBudgets.length > 0 && (
              <div className="flex flex-col gap-2 pt-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                    <CalendarRange className="size-3.5 text-primary" />
                    <span>Event Budgets</span>
                  </span>
                  {activeEventBudgets.length > topEventBudgets.length && (
                    <span className="text-[11px] text-muted-foreground">
                      +{activeEventBudgets.length - topEventBudgets.length} more
                    </span>
                  )}
                </div>

                {topEventBudgets.map(budget => {
                  const title = budget.name ?? 'Event Budget';
                  const style = STATUS_STYLE[budget.status];
                  const clampedPercent = Math.min(Math.max(budget.percentUsed, 0), 100);
                  const formattedPercent = `${budget.percentUsed.toFixed(0)}%`;
                  const rangeLabel = formatDateRangeLabel(budget.startDate, budget.endDate);

                  return (
                    <div
                      key={budget.id}
                      className="flex min-w-0 flex-col gap-1.5 rounded-xl border border-primary/20 bg-secondary/35 px-3 py-2.5"
                    >
                      <div className="flex min-w-0 items-center justify-between gap-2">
                        <div className="min-w-0">
                          <span className="block truncate text-sm font-medium text-foreground">
                            {title}
                          </span>
                          {rangeLabel && (
                            <span className="block truncate text-[11px] text-muted-foreground">
                              {rangeLabel}
                            </span>
                          )}
                        </div>
                        <span
                          className={cn(
                            'shrink-0 text-xs font-semibold tabular-nums',
                            style.textClassName,
                          )}
                        >
                          {formattedPercent}
                        </span>
                      </div>

                      <div
                        role="progressbar"
                        aria-label={`${title} event budget progress`}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-valuenow={Math.round(clampedPercent)}
                        aria-valuetext={`${budget.percentUsed.toFixed(1)}% used (${style.label})`}
                        className="h-2 w-full overflow-hidden rounded-full bg-secondary"
                      >
                        <div
                          className={cn(
                            'h-full rounded-full transition-[width] duration-300 ease-out',
                            style.barClassName,
                          )}
                          style={{ width: `${String(clampedPercent)}%` }}
                        />
                      </div>

                      <div className="flex min-w-0 items-center justify-between gap-2 text-xs text-muted-foreground tabular-nums">
                        <span className="truncate">
                          <span className="font-medium text-foreground">
                            {formatCurrency(budget.spent, budget.currency)}
                          </span>{' '}
                          / {formatCurrency(budget.limit, budget.currency)}
                        </span>
                        <span className="shrink-0">{style.label}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}
