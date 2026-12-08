import { AlertCircle, HeartPulse, RefreshCw, Target, TrendingDown, Wallet } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { formatCurrency } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { BudgetsSummaryResponse, CurrencyBudgetSummary } from './budgets.types';

export interface BudgetSummaryCardsProps {
  summary?: BudgetsSummaryResponse;
  isLoading: boolean;
  isError: boolean;
  onRetry: () => void;
}

function CurrencyBudgetSummaryRow({
  item,
  showCurrencyHeading,
}: {
  item: CurrencyBudgetSummary;
  showCurrencyHeading: boolean;
}) {
  const hasOverall = item.overallBudget !== null;
  const categoryBudgetCount = item.budgets.filter(b => b.categoryId !== null).length;

  const totalBudgetedStr = item.overallBudget
    ? item.overallBudget.limit
    : item.totalCategoryBudgeted;
  const totalBudgetedNum = Number(totalBudgetedStr);
  const totalSpentNum = Number(item.totalSpent);

  const remainingNum = item.overallBudget
    ? Number(item.overallBudget.remaining)
    : totalBudgetedNum - totalSpentNum;
  const isOverBudget = remainingNum < 0;

  const overallPercentUsed =
    totalBudgetedNum > 0 ? ((totalSpentNum / totalBudgetedNum) * 100).toFixed(1) : null;

  const budgetedSubtitle = hasOverall
    ? Number(item.totalCategoryBudgeted) > 0
      ? `Overall cap · ${formatCurrency(item.totalCategoryBudgeted, item.currency)} in categories`
      : 'Overall monthly cap'
    : `Across ${String(categoryBudgetCount)} category ${categoryBudgetCount === 1 ? 'budget' : 'budgets'}`;

  return (
    <div className="flex flex-col gap-3">
      {showCurrencyHeading && (
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="default">{item.currency}</Badge>
          <span className="text-xs text-muted-foreground">
            {item.budgets.length} {item.budgets.length === 1 ? 'budget' : 'budgets'}
          </span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-4">
        <Card className="gap-3 border-primary/25 bg-card/95 py-4 shadow-sm sm:py-5">
          <CardContent className="flex min-w-0 flex-col gap-2 px-4 sm:px-5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                Total Budgeted
              </span>
              <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/15 text-primary">
                <Target className="size-4" />
              </div>
            </div>
            <p
              className="truncate text-2xl font-semibold tracking-tight text-foreground tabular-nums"
              title={formatCurrency(totalBudgetedStr, item.currency)}
            >
              {formatCurrency(totalBudgetedStr, item.currency)}
            </p>
            <p className="truncate text-xs text-text-muted" title={budgetedSubtitle}>
              {budgetedSubtitle}
            </p>
          </CardContent>
        </Card>

        <Card className="gap-3 border-border bg-card/95 py-4 shadow-sm sm:py-5">
          <CardContent className="flex min-w-0 flex-col gap-2 px-4 sm:px-5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                Total Spent
              </span>
              <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-secondary text-foreground">
                <TrendingDown className="size-4" />
              </div>
            </div>
            <p
              className="truncate text-2xl font-semibold tracking-tight text-foreground tabular-nums"
              title={formatCurrency(item.totalSpent, item.currency)}
            >
              {formatCurrency(item.totalSpent, item.currency)}
            </p>
            <p className="truncate text-xs text-text-muted">
              {overallPercentUsed !== null
                ? `${overallPercentUsed}% of monthly target`
                : 'Posted expenses this month'}
            </p>
          </CardContent>
        </Card>

        <Card className="gap-3 border-border bg-card/95 py-4 shadow-sm sm:py-5">
          <CardContent className="flex min-w-0 flex-col gap-2 px-4 sm:px-5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                {isOverBudget ? 'Over Budget' : 'Remaining'}
              </span>
              <div
                className={cn(
                  'flex size-8 shrink-0 items-center justify-center rounded-lg',
                  isOverBudget ? 'bg-negative/12 text-negative' : 'bg-positive/12 text-positive',
                )}
              >
                <Wallet className="size-4" />
              </div>
            </div>
            <p
              className={cn(
                'truncate text-2xl font-semibold tracking-tight tabular-nums',
                isOverBudget
                  ? 'text-negative'
                  : remainingNum > 0
                    ? 'text-positive'
                    : 'text-foreground',
              )}
              title={formatCurrency(Math.abs(remainingNum), item.currency)}
            >
              {formatCurrency(Math.abs(remainingNum), item.currency)}
            </p>
            <p className="truncate text-xs text-text-muted">
              {isOverBudget ? 'Exceeded monthly target' : 'Left to spend this month'}
            </p>
          </CardContent>
        </Card>

        <Card className="gap-3 border-border bg-card/95 py-4 shadow-sm sm:py-5">
          <CardContent className="flex min-w-0 flex-col gap-2 px-4 sm:px-5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                Health Breakdown
              </span>
              <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-secondary text-muted-foreground">
                <HeartPulse className="size-4" />
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
              <Badge variant="positive" className="tabular-nums">
                {item.onTrackCount} On track
              </Badge>
              <Badge variant="warning" className="tabular-nums">
                {item.warningCount} Warning
              </Badge>
              <Badge variant="destructive" className="tabular-nums">
                {item.exceededCount} Exceeded
              </Badge>
            </div>
            <p className="truncate text-xs text-text-muted">
              {item.budgets.length} {item.budgets.length === 1 ? 'budget' : 'budgets'} tracked in{' '}
              {item.currency}
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export function BudgetSummaryCards({
  summary,
  isLoading,
  isError,
  onRetry,
}: BudgetSummaryCardsProps) {
  if (isLoading) {
    return (
      <section
        aria-label="Budget summary loading"
        className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-4"
      >
        {[0, 1, 2, 3].map(index => (
          <Card key={index} className="gap-3 border-border bg-card/70 py-4 sm:py-5">
            <CardContent className="flex flex-col gap-3 px-4 sm:px-5">
              <div className="flex items-center justify-between">
                <div className="h-3.5 w-24 animate-pulse rounded bg-secondary" />
                <div className="size-8 animate-pulse rounded-lg bg-secondary" />
              </div>
              <div className="h-7 w-32 animate-pulse rounded bg-secondary" />
              <div className="h-3 w-28 animate-pulse rounded bg-secondary/70" />
            </CardContent>
          </Card>
        ))}
      </section>
    );
  }

  if (isError) {
    return (
      <Card className="border-destructive/40 bg-destructive/5 py-4">
        <CardContent className="flex flex-col items-start justify-between gap-3 px-4 sm:flex-row sm:items-center sm:px-5">
          <div className="flex items-start gap-2.5 text-sm text-destructive">
            <AlertCircle className="mt-0.5 size-4 shrink-0" />
            <span>Could not load your monthly budget summary right now.</span>
          </div>
          <Button type="button" variant="outline" size="sm" onClick={onRetry} className="min-h-9">
            <RefreshCw className="size-3.5" />
            <span>Retry</span>
          </Button>
        </CardContent>
      </Card>
    );
  }

  if (!summary || summary.currencies.length === 0) {
    return null;
  }

  const hasMultipleCurrencies = summary.currencies.length > 1;

  return (
    <section aria-label="Monthly budget summary" className="flex flex-col gap-5">
      {hasMultipleCurrencies && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
            Multi-Currency Budget Summary
          </p>
          <Badge variant="secondary">{summary.currencies.length} currencies tracked</Badge>
        </div>
      )}

      {summary.currencies.map(item => (
        <CurrencyBudgetSummaryRow
          key={item.currency}
          item={item}
          showCurrencyHeading={hasMultipleCurrencies}
        />
      ))}
    </section>
  );
}
