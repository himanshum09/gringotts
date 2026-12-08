import {
  AlertCircle,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Percent,
  PieChart as PieChartIcon,
  RefreshCw,
  TrendingDown,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { formatCurrency } from '@/lib/format';
import { cn } from '@/lib/utils';
import type {
  CategoryBreakdownItem,
  CurrencyMonthlySummary,
  MonthlySummaryResponse,
} from './transactions.types';
import { formatMonthLabel, getCurrentMonthKey, shiftMonthKey } from './transaction.utils';

const FALLBACK_CHART_COLORS = [
  '#6366f1',
  '#8b5cf6',
  '#ec4899',
  '#f43f5e',
  '#f59e0b',
  '#10b981',
  '#06b6d4',
  '#3b82f6',
] as const;

interface ChartSlice {
  name: string;
  value: number;
  total: string;
  count: number;
  sharePct: number;
  fill: string;
  currency: string;
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: readonly { payload?: ChartSlice }[];
}

function ExpenseChartTooltip({ active, payload }: CustomTooltipProps) {
  if (!active || !payload || payload.length === 0) {
    return null;
  }

  const slice = payload[0]?.payload;
  if (!slice) {
    return null;
  }

  return (
    <div className="rounded-xl border border-border-strong bg-popover/95 px-3 py-2 text-xs shadow-xl backdrop-blur">
      <div className="flex items-center gap-2 font-medium text-foreground">
        <span
          aria-hidden="true"
          className="size-2.5 shrink-0 rounded-full"
          style={{ backgroundColor: slice.fill }}
        />
        <span>{slice.name}</span>
      </div>
      <div className="mt-1 flex items-baseline justify-between gap-4 tabular-nums">
        <span className="font-semibold text-foreground">
          {formatCurrency(slice.total, slice.currency)}
        </span>
        <span className="text-muted-foreground">{slice.sharePct.toFixed(1)}%</span>
      </div>
      <p className="mt-0.5 text-[11px] text-text-muted">
        {slice.count} {slice.count === 1 ? 'transaction' : 'transactions'}
      </p>
    </div>
  );
}

function buildChartSlices(
  items: CategoryBreakdownItem[],
  totalExpenses: string,
  currency: string,
): ChartSlice[] {
  const totalNum = Number(totalExpenses);

  return items
    .map((item, index) => {
      const value = Number(item.total);
      const sharePct = totalNum > 0 ? (value / totalNum) * 100 : 0;
      const fallbackColor =
        FALLBACK_CHART_COLORS[index % FALLBACK_CHART_COLORS.length] ?? '#6366f1';

      return {
        name: item.categoryName,
        value: Number.isFinite(value) ? value : 0,
        total: item.total,
        count: item.count,
        sharePct,
        fill: item.categoryColor ?? fallbackColor,
        currency,
      };
    })
    .filter(slice => slice.value > 0);
}

function CurrencyMonthlyOverview({
  item,
  showCurrencyHeading,
}: {
  item: CurrencyMonthlySummary;
  showCurrencyHeading: boolean;
}) {
  const netSavingsNum = Number(item.netSavings);
  const slices = buildChartSlices(item.expensesByCategory, item.totalExpenses, item.currency);

  const savingsRateDisplay = item.savingsRate === null ? '—' : `${item.savingsRate.toFixed(1)}%`;

  return (
    <div className="flex flex-col gap-4">
      {showCurrencyHeading && (
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="default">{item.currency}</Badge>
          <span className="text-xs text-muted-foreground">
            {item.transactionCount} posted{' '}
            {item.transactionCount === 1 ? 'transaction' : 'transactions'}
          </span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-4">
        <Card className="gap-3 border-border bg-card/95 py-4 shadow-sm sm:py-5">
          <CardContent className="flex flex-col gap-2 px-4 sm:px-5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                Income
              </span>
              <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-positive/12 text-positive">
                <TrendingUp className="size-4" />
              </div>
            </div>
            <p
              className="truncate text-2xl font-semibold tracking-tight text-positive tabular-nums"
              title={formatCurrency(item.totalIncome, item.currency)}
            >
              {formatCurrency(item.totalIncome, item.currency)}
            </p>
            <p className="text-xs text-text-muted">Posted credits · excl. transfers</p>
          </CardContent>
        </Card>

        <Card className="gap-3 border-border bg-card/95 py-4 shadow-sm sm:py-5">
          <CardContent className="flex flex-col gap-2 px-4 sm:px-5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                Expenses
              </span>
              <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-negative/12 text-negative">
                <TrendingDown className="size-4" />
              </div>
            </div>
            <p
              className="truncate text-2xl font-semibold tracking-tight text-negative tabular-nums"
              title={formatCurrency(item.totalExpenses, item.currency)}
            >
              {formatCurrency(item.totalExpenses, item.currency)}
            </p>
            <p className="text-xs text-text-muted">Posted debits · excl. transfers</p>
          </CardContent>
        </Card>

        <Card className="gap-3 border-primary/25 bg-card/95 py-4 shadow-sm sm:py-5">
          <CardContent className="flex flex-col gap-2 px-4 sm:px-5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                Net Savings
              </span>
              <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/15 text-primary">
                <Wallet className="size-4" />
              </div>
            </div>
            <p
              className={cn(
                'truncate text-2xl font-semibold tracking-tight tabular-nums',
                netSavingsNum < 0
                  ? 'text-negative'
                  : netSavingsNum > 0
                    ? 'text-positive'
                    : 'text-foreground',
              )}
              title={formatCurrency(item.netSavings, item.currency)}
            >
              {formatCurrency(item.netSavings, item.currency)}
            </p>
            <p className="text-xs text-text-muted">Income minus expenses</p>
          </CardContent>
        </Card>

        <Card className="gap-3 border-border bg-card/95 py-4 shadow-sm sm:py-5">
          <CardContent className="flex flex-col gap-2 px-4 sm:px-5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                Savings Rate
              </span>
              <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-secondary text-muted-foreground">
                <Percent className="size-4" />
              </div>
            </div>
            <p
              className={cn(
                'truncate text-2xl font-semibold tracking-tight tabular-nums',
                item.savingsRate === null
                  ? 'text-muted-foreground'
                  : item.savingsRate >= 0
                    ? 'text-foreground'
                    : 'text-negative',
              )}
            >
              {savingsRateDisplay}
            </p>
            <p className="text-xs text-text-muted">
              {item.savingsRate === null ? 'No posted income this month' : 'Share of income saved'}
            </p>
          </CardContent>
        </Card>
      </div>

      <Card className="gap-4 border-border bg-card/95 py-4 shadow-sm sm:py-5">
        <CardHeader className="px-4 pb-0 sm:px-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2 text-sm font-semibold text-foreground">
              <PieChartIcon className="size-4 text-primary" />
              <span>
                Category-Wise Expenses
                {showCurrencyHeading ? ` (${item.currency})` : ''}
              </span>
            </CardTitle>
            {slices.length > 0 && (
              <span className="text-xs text-muted-foreground">
                {slices.length} {slices.length === 1 ? 'category' : 'categories'}
              </span>
            )}
          </div>
        </CardHeader>

        <CardContent className="px-4 sm:px-5">
          {slices.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-border bg-secondary/25 px-4 py-8 text-center">
              <p className="text-sm font-medium text-foreground">No posted expenses this month</p>
              <p className="max-w-sm text-xs text-muted-foreground">
                Once you record posted expense transactions for this month, your category breakdown
                chart will appear here.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 items-center gap-5 lg:grid-cols-12">
              <div className="h-56 w-full min-w-0 lg:col-span-5">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={slices}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={56}
                      outerRadius={88}
                      paddingAngle={2}
                      stroke="#111424"
                      strokeWidth={2}
                    />
                    <Tooltip content={<ExpenseChartTooltip />} />
                  </PieChart>
                </ResponsiveContainer>
              </div>

              <div className="flex min-w-0 flex-col gap-2.5 lg:col-span-7">
                {slices.map(slice => (
                  <div
                    key={slice.name}
                    className="flex min-w-0 flex-col gap-1.5 rounded-xl border border-border/70 bg-secondary/35 px-3 py-2.5"
                  >
                    <div className="flex min-w-0 items-center justify-between gap-3 text-sm">
                      <div className="flex min-w-0 items-center gap-2">
                        <span
                          aria-hidden="true"
                          className="size-2.5 shrink-0 rounded-full ring-1 ring-white/15"
                          style={{ backgroundColor: slice.fill }}
                        />
                        <span className="truncate font-medium text-foreground">{slice.name}</span>
                        <span className="shrink-0 text-xs text-text-muted">({slice.count})</span>
                      </div>
                      <div className="flex shrink-0 items-baseline gap-2 tabular-nums">
                        <span className="font-semibold text-foreground">
                          {formatCurrency(slice.total, slice.currency)}
                        </span>
                        <span className="w-12 text-right text-xs text-muted-foreground">
                          {slice.sharePct.toFixed(1)}%
                        </span>
                      </div>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-secondary">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{
                          width: `${String(Math.min(100, Math.max(2, slice.sharePct)))}%`,
                          backgroundColor: slice.fill,
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export interface MonthlyOverviewSectionProps {
  month: string;
  onMonthChange: (nextMonth: string) => void;
  summary?: MonthlySummaryResponse;
  isLoading: boolean;
  isError: boolean;
  onRetry: () => void;
}

export function MonthlyOverviewSection({
  month,
  onMonthChange,
  summary,
  isLoading,
  isError,
  onRetry,
}: MonthlyOverviewSectionProps) {
  const currentMonth = getCurrentMonthKey();
  const isCurrentMonth = month === currentMonth;

  return (
    <section aria-label="Monthly spending overview" className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2">
          <Calendar className="size-4 shrink-0 text-primary" />
          <h2 className="text-sm font-semibold tracking-wide text-muted-foreground uppercase">
            Monthly Overview
          </h2>
        </div>

        <div className="flex items-center justify-between gap-2 sm:justify-end">
          {!isCurrentMonth && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                onMonthChange(currentMonth);
              }}
              className="h-9 text-xs text-muted-foreground hover:text-foreground"
            >
              This month
            </Button>
          )}
          <div className="flex items-center rounded-xl border border-border bg-card p-1">
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label="Previous month"
              onClick={() => {
                onMonthChange(shiftMonthKey(month, -1));
              }}
              className="size-8"
            >
              <ChevronLeft className="size-4" />
            </Button>
            <span className="min-w-[8.5rem] px-2 text-center text-sm font-medium text-foreground">
              {formatMonthLabel(month)}
            </span>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label="Next month"
              onClick={() => {
                onMonthChange(shiftMonthKey(month, 1));
              }}
              className="size-8"
            >
              <ChevronRight className="size-4" />
            </Button>
          </div>
        </div>
      </div>

      {isLoading ? (
        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-4">
            {[0, 1, 2, 3].map(index => (
              <Card key={index} className="gap-3 border-border bg-card/70 py-4 sm:py-5">
                <CardContent className="flex flex-col gap-3 px-4 sm:px-5">
                  <div className="flex items-center justify-between">
                    <div className="h-3.5 w-20 animate-pulse rounded bg-secondary" />
                    <div className="size-8 animate-pulse rounded-lg bg-secondary" />
                  </div>
                  <div className="h-7 w-32 animate-pulse rounded bg-secondary" />
                  <div className="h-3 w-28 animate-pulse rounded bg-secondary/70" />
                </CardContent>
              </Card>
            ))}
          </div>
          <Card className="border-border bg-card/70 py-5">
            <CardContent className="flex h-48 items-center justify-center px-4 sm:px-5">
              <div className="h-32 w-32 animate-pulse rounded-full bg-secondary" />
            </CardContent>
          </Card>
        </div>
      ) : isError ? (
        <Card className="border-destructive/40 bg-destructive/5 py-4">
          <CardContent className="flex flex-col items-start justify-between gap-3 px-4 sm:flex-row sm:items-center sm:px-5">
            <div className="flex items-start gap-2.5 text-sm text-destructive">
              <AlertCircle className="mt-0.5 size-4 shrink-0" />
              <span>Could not load your monthly summary right now.</span>
            </div>
            <Button type="button" variant="outline" size="sm" onClick={onRetry}>
              <RefreshCw className="size-3.5" />
              <span>Retry</span>
            </Button>
          </CardContent>
        </Card>
      ) : !summary || summary.currencies.length === 0 ? (
        <Card className="border-border/80 bg-card/75 py-6">
          <CardContent className="flex flex-col items-center gap-2 px-4 text-center sm:px-5">
            <div className="flex size-10 items-center justify-center rounded-xl bg-primary/15 text-primary">
              <PieChartIcon className="size-5" />
            </div>
            <p className="text-sm font-medium text-foreground">
              No posted activity in {formatMonthLabel(month)}
            </p>
            <p className="max-w-md text-xs text-muted-foreground">
              Record posted income or expenses in this month to see your Income, Expenses, Net
              Savings, Savings Rate, and category breakdown. Internal transfers are excluded from
              spending totals.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="flex flex-col gap-6">
          {summary.currencies.map(item => (
            <CurrencyMonthlyOverview
              key={item.currency}
              item={item}
              showCurrencyHeading={summary.currencies.length > 1}
            />
          ))}
        </div>
      )}
    </section>
  );
}
