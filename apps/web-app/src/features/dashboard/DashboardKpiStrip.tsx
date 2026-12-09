import {
  AlertCircle,
  ArrowUpRight,
  Landmark,
  RefreshCw,
  TrendingDown,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { Link } from 'react-router';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { useAccountsSummary } from '@/features/accounts/useAccounts';
import { formatMonthLabel } from '@/features/transactions/transaction.utils';
import { useMonthlySummary } from '@/features/transactions/useTransactions';
import { formatCurrency } from '@/lib/format';
import { cn } from '@/lib/utils';

export interface DashboardKpiStripProps {
  currentMonth: string;
  selectedCurrency: string | null;
}

function KpiCardSkeleton() {
  return (
    <Card className="gap-3 border-border bg-card/70 py-4 sm:py-5">
      <CardContent className="flex flex-col gap-3 px-4 sm:px-5">
        <div className="flex items-center justify-between gap-2">
          <div className="h-3.5 w-24 animate-pulse rounded bg-secondary" />
          <div className="size-8 animate-pulse rounded-lg bg-secondary" />
        </div>
        <div className="h-7 w-32 animate-pulse rounded bg-secondary" />
        <div className="h-3 w-40 animate-pulse rounded bg-secondary/70" />
      </CardContent>
    </Card>
  );
}

export function DashboardKpiStrip({ currentMonth, selectedCurrency }: DashboardKpiStripProps) {
  const accountsSummaryQuery = useAccountsSummary();
  const monthlySummaryQuery = useMonthlySummary(currentMonth);

  const monthLabel = formatMonthLabel(currentMonth);

  const accountCurrencySummary =
    accountsSummaryQuery.data?.currencies.find(item => item.currency === selectedCurrency) ??
    (selectedCurrency === null ? accountsSummaryQuery.data?.currencies[0] : undefined);

  const monthlyCurrencySummary =
    monthlySummaryQuery.data?.currencies.find(item => item.currency === selectedCurrency) ??
    (selectedCurrency === null ? monthlySummaryQuery.data?.currencies[0] : undefined);

  const displayCurrency =
    selectedCurrency ??
    accountCurrencySummary?.currency ??
    monthlyCurrencySummary?.currency ??
    null;

  const netWorthNum = accountCurrencySummary ? Number(accountCurrencySummary.netWorth) : 0;
  const netSavingsNum = monthlyCurrencySummary ? Number(monthlyCurrencySummary.netSavings) : 0;
  const savingsRate = monthlyCurrencySummary?.savingsRate ?? null;

  const formattedNetWorth = accountCurrencySummary
    ? formatCurrency(accountCurrencySummary.netWorth, accountCurrencySummary.currency)
    : displayCurrency
      ? formatCurrency(0, displayCurrency)
      : '—';

  const formattedIncome = monthlyCurrencySummary
    ? formatCurrency(monthlyCurrencySummary.totalIncome, monthlyCurrencySummary.currency)
    : displayCurrency
      ? formatCurrency(0, displayCurrency)
      : '—';

  const formattedExpenses = monthlyCurrencySummary
    ? formatCurrency(monthlyCurrencySummary.totalExpenses, monthlyCurrencySummary.currency)
    : displayCurrency
      ? formatCurrency(0, displayCurrency)
      : '—';

  const formattedNetSavings = monthlyCurrencySummary
    ? formatCurrency(monthlyCurrencySummary.netSavings, monthlyCurrencySummary.currency)
    : displayCurrency
      ? formatCurrency(0, displayCurrency)
      : '—';

  return (
    <section aria-label="Key financial metrics">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-4">
        {/* 1. Net Worth */}
        {accountsSummaryQuery.isPending ? (
          <KpiCardSkeleton />
        ) : accountsSummaryQuery.isError ? (
          <Card className="border-destructive/40 bg-destructive/5 py-4 sm:py-5">
            <CardContent className="flex h-full flex-col justify-between gap-3 px-4 sm:px-5">
              <div className="flex items-start gap-2 text-xs text-destructive">
                <AlertCircle className="mt-0.5 size-4 shrink-0" />
                <span>Could not load Net Worth.</span>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  void accountsSummaryQuery.refetch();
                }}
                className="w-fit"
              >
                <RefreshCw className="size-3.5" />
                <span>Retry</span>
              </Button>
            </CardContent>
          </Card>
        ) : (
          <Link
            to="/accounts"
            className="group block min-w-0 rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Card className="h-full gap-3 border-primary/25 bg-card/95 py-4 shadow-sm transition-colors group-hover:border-primary/50 sm:py-5">
              <CardContent className="flex min-w-0 flex-col gap-2 px-4 sm:px-5">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1 text-xs font-medium tracking-wide text-muted-foreground uppercase">
                    <span>Net Worth</span>
                    <ArrowUpRight className="size-3.5 opacity-60 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:opacity-100" />
                  </span>
                  <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/15 text-primary">
                    <Landmark className="size-4" />
                  </div>
                </div>
                <p
                  className={cn(
                    'truncate text-2xl font-semibold tracking-tight tabular-nums',
                    accountCurrencySummary && netWorthNum < 0 ? 'text-negative' : 'text-foreground',
                  )}
                  title={formattedNetWorth}
                >
                  {formattedNetWorth}
                </p>
                <p className="truncate text-xs text-text-muted tabular-nums">
                  {accountCurrencySummary ? (
                    <>
                      Assets{' '}
                      <span className="text-foreground/85">
                        {formatCurrency(
                          accountCurrencySummary.totalAssets,
                          accountCurrencySummary.currency,
                        )}
                      </span>{' '}
                      · Liabilities{' '}
                      <span className="text-foreground/85">
                        {formatCurrency(
                          accountCurrencySummary.totalLiabilities,
                          accountCurrencySummary.currency,
                        )}
                      </span>
                    </>
                  ) : (
                    'Add an account to track net worth'
                  )}
                </p>
              </CardContent>
            </Card>
          </Link>
        )}

        {/* 2–4. Monthly Income, Expenses, Net Savings */}
        {monthlySummaryQuery.isPending ? (
          <>
            <KpiCardSkeleton />
            <KpiCardSkeleton />
            <KpiCardSkeleton />
          </>
        ) : monthlySummaryQuery.isError ? (
          <Card className="border-destructive/40 bg-destructive/5 py-4 sm:col-span-2 sm:py-5 xl:col-span-3">
            <CardContent className="flex h-full flex-col items-start justify-between gap-3 px-4 sm:flex-row sm:items-center sm:px-5">
              <div className="flex items-start gap-2.5 text-sm text-destructive">
                <AlertCircle className="mt-0.5 size-4 shrink-0" />
                <span>Could not load {monthLabel} cash flow summary right now.</span>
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
            </CardContent>
          </Card>
        ) : (
          <>
            {/* 2. Monthly Income */}
            <Link
              to="/spending"
              className="group block min-w-0 rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Card className="h-full gap-3 border-border bg-card/95 py-4 shadow-sm transition-colors group-hover:border-border-strong sm:py-5">
                <CardContent className="flex min-w-0 flex-col gap-2 px-4 sm:px-5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1 text-xs font-medium tracking-wide text-muted-foreground uppercase">
                      <span>Monthly Income</span>
                      <ArrowUpRight className="size-3.5 opacity-60 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:opacity-100" />
                    </span>
                    <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-positive/12 text-positive">
                      <TrendingUp className="size-4" />
                    </div>
                  </div>
                  <p
                    className="truncate text-2xl font-semibold tracking-tight text-positive tabular-nums"
                    title={formattedIncome}
                  >
                    {formattedIncome}
                  </p>
                  <p className="truncate text-xs text-text-muted">{monthLabel} · Posted credits</p>
                </CardContent>
              </Card>
            </Link>

            {/* 3. Monthly Expenses */}
            <Link
              to="/spending"
              className="group block min-w-0 rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Card className="h-full gap-3 border-border bg-card/95 py-4 shadow-sm transition-colors group-hover:border-border-strong sm:py-5">
                <CardContent className="flex min-w-0 flex-col gap-2 px-4 sm:px-5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1 text-xs font-medium tracking-wide text-muted-foreground uppercase">
                      <span>Monthly Expenses</span>
                      <ArrowUpRight className="size-3.5 opacity-60 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:opacity-100" />
                    </span>
                    <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-negative/12 text-negative">
                      <TrendingDown className="size-4" />
                    </div>
                  </div>
                  <p
                    className="truncate text-2xl font-semibold tracking-tight text-negative tabular-nums"
                    title={formattedExpenses}
                  >
                    {formattedExpenses}
                  </p>
                  <p className="truncate text-xs text-text-muted">{monthLabel} · Posted debits</p>
                </CardContent>
              </Card>
            </Link>

            {/* 4. Net Savings */}
            <Link
              to="/spending"
              className="group block min-w-0 rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Card className="h-full gap-3 border-border bg-card/95 py-4 shadow-sm transition-colors group-hover:border-border-strong sm:py-5">
                <CardContent className="flex min-w-0 flex-col gap-2 px-4 sm:px-5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1 text-xs font-medium tracking-wide text-muted-foreground uppercase">
                      <span>Net Savings</span>
                      <ArrowUpRight className="size-3.5 opacity-60 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:opacity-100" />
                    </span>
                    <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-secondary text-muted-foreground">
                      <Wallet className="size-4" />
                    </div>
                  </div>
                  <p
                    className={cn(
                      'truncate text-2xl font-semibold tracking-tight tabular-nums',
                      !monthlyCurrencySummary
                        ? 'text-foreground'
                        : netSavingsNum > 0
                          ? 'text-positive'
                          : netSavingsNum < 0
                            ? 'text-negative'
                            : 'text-foreground',
                    )}
                    title={formattedNetSavings}
                  >
                    {formattedNetSavings}
                  </p>
                  <div className="flex items-center gap-2">
                    {savingsRate !== null ? (
                      <Badge
                        variant={savingsRate >= 0 ? 'positive' : 'destructive'}
                        className="text-[11px] tabular-nums"
                      >
                        {savingsRate.toFixed(1)}% savings rate
                      </Badge>
                    ) : (
                      <span className="truncate text-xs text-text-muted">No posted income yet</span>
                    )}
                  </div>
                </CardContent>
              </Card>
            </Link>
          </>
        )}
      </div>
    </section>
  );
}
