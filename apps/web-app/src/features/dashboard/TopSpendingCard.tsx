import { AlertCircle, ArrowRight, PieChart as PieChartIcon, RefreshCw } from 'lucide-react';
import { Link } from 'react-router';
import { Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { formatMonthLabel } from '@/features/transactions/transaction.utils';
import type { CategoryBreakdownItem } from '@/features/transactions/transactions.types';
import { useMonthlySummary } from '@/features/transactions/useTransactions';
import { formatCurrency } from '@/lib/format';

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

interface SpendingSlice {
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
  payload?: readonly { payload?: SpendingSlice }[];
}

function TopSpendingTooltip({ active, payload }: CustomTooltipProps) {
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

function buildSpendingSlices(
  items: CategoryBreakdownItem[],
  totalExpenses: string,
  currency: string,
): SpendingSlice[] {
  const totalNum = Number(totalExpenses);

  return [...items]
    .sort((a, b) => Number(b.total) - Number(a.total))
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

export interface TopSpendingCardProps {
  currentMonth: string;
  selectedCurrency: string | null;
}

export function TopSpendingCard({ currentMonth, selectedCurrency }: TopSpendingCardProps) {
  const monthlySummaryQuery = useMonthlySummary(currentMonth);
  const monthLabel = formatMonthLabel(currentMonth);

  const currencySummary =
    monthlySummaryQuery.data?.currencies.find(item => item.currency === selectedCurrency) ??
    (selectedCurrency === null ? monthlySummaryQuery.data?.currencies[0] : undefined);

  const slices = currencySummary
    ? buildSpendingSlices(
        currencySummary.expensesByCategory,
        currencySummary.totalExpenses,
        currencySummary.currency,
      )
    : [];

  const topFive = slices.slice(0, 5);
  const remainingCount = Math.max(0, slices.length - topFive.length);

  return (
    <Card className="h-full gap-4 border-border bg-card/95 py-4 shadow-sm sm:py-5">
      <CardHeader className="px-4 pb-0 sm:px-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/15 text-primary">
              <PieChartIcon className="size-4" />
            </div>
            <div className="min-w-0">
              <CardTitle className="truncate text-sm font-semibold text-foreground sm:text-base">
                Top Spending
              </CardTitle>
              <p className="truncate text-xs text-muted-foreground">
                {monthLabel}
                {currencySummary ? ` · ${currencySummary.currency}` : ''}
              </p>
            </div>
          </div>

          <Button asChild variant="ghost" size="sm" className="h-8 px-2.5 text-xs text-primary">
            <Link to="/spending">
              <span>View full spending</span>
              <ArrowRight className="size-3.5" />
            </Link>
          </Button>
        </div>
      </CardHeader>

      <CardContent className="min-w-0 px-4 sm:px-5">
        {monthlySummaryQuery.isPending ? (
          <div className="grid grid-cols-1 items-center gap-5 sm:grid-cols-12">
            <div className="flex h-56 items-center justify-center sm:col-span-5">
              <div className="size-40 animate-pulse rounded-full bg-secondary" />
            </div>
            <div className="flex flex-col gap-2.5 sm:col-span-7">
              {[0, 1, 2, 3].map(index => (
                <div
                  key={index}
                  className="h-11 animate-pulse rounded-xl border border-border/60 bg-secondary/40"
                />
              ))}
            </div>
          </div>
        ) : monthlySummaryQuery.isError ? (
          <div className="flex flex-col items-start justify-between gap-3 rounded-xl border border-destructive/40 bg-destructive/5 p-4 sm:flex-row sm:items-center">
            <div className="flex items-start gap-2.5 text-sm text-destructive">
              <AlertCircle className="mt-0.5 size-4 shrink-0" />
              <span>Could not load spending breakdown right now.</span>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                void monthlySummaryQuery.refetch();
              }}
            >
              <RefreshCw className="size-3.5" />
              <span>Retry</span>
            </Button>
          </div>
        ) : slices.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border bg-secondary/25 px-4 py-10 text-center">
            <div className="flex size-10 items-center justify-center rounded-xl bg-primary/12 text-primary">
              <PieChartIcon className="size-5" />
            </div>
            <p className="text-sm font-medium text-foreground">No expenses recorded this month</p>
            <p className="max-w-xs text-xs text-muted-foreground">
              Once you log posted expenses in {monthLabel}, your top spending categories will appear
              here.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 items-center gap-5 sm:grid-cols-12">
            <div className="h-56 w-full min-w-0 sm:col-span-5">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={slices}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={54}
                    outerRadius={84}
                    paddingAngle={2}
                    stroke="#111424"
                    strokeWidth={2}
                  />
                  <Tooltip content={<TopSpendingTooltip />} />
                </PieChart>
              </ResponsiveContainer>
            </div>

            <div className="flex min-w-0 flex-col gap-2.5 sm:col-span-7">
              {topFive.map((slice, index) => (
                <div
                  key={slice.name}
                  className="flex min-w-0 flex-col gap-1.5 rounded-xl border border-border/70 bg-secondary/35 px-3 py-2"
                >
                  <div className="flex min-w-0 items-center justify-between gap-2 text-xs sm:text-sm">
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="w-4 shrink-0 text-xs font-medium text-text-muted tabular-nums">
                        {index + 1}.
                      </span>
                      <span
                        aria-hidden="true"
                        className="size-2.5 shrink-0 rounded-full ring-1 ring-white/15"
                        style={{ backgroundColor: slice.fill }}
                      />
                      <span className="truncate font-medium text-foreground">{slice.name}</span>
                    </div>
                    <div className="flex shrink-0 items-baseline gap-2 tabular-nums">
                      <span className="font-semibold text-foreground">
                        {formatCurrency(slice.total, slice.currency)}
                      </span>
                      <span className="w-11 text-right text-xs text-muted-foreground">
                        {slice.sharePct.toFixed(1)}%
                      </span>
                    </div>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-secondary">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{
                        width: `${String(Math.min(100, Math.max(3, slice.sharePct)))}%`,
                        backgroundColor: slice.fill,
                      }}
                    />
                  </div>
                </div>
              ))}

              {remainingCount > 0 && (
                <p className="text-right text-xs text-muted-foreground">
                  +{remainingCount} more {remainingCount === 1 ? 'category' : 'categories'} in full
                  spending
                </p>
              )}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
