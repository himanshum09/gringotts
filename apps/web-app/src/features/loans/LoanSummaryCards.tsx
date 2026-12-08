import {
  AlertCircle,
  CalendarClock,
  CheckCircle2,
  Landmark,
  RefreshCw,
  TrendingDown,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { formatCurrency } from '@/lib/format';
import type { CurrencyLoanSummary, LoanSummaryResponse } from './loans.types';

export interface LoanSummaryCardsProps {
  summary?: LoanSummaryResponse;
  isLoading: boolean;
  isError: boolean;
  onRetry: () => void;
}

function CurrencyLoanSummaryRow({
  item,
  showCurrencyHeading,
}: {
  item: CurrencyLoanSummary;
  showCurrencyHeading: boolean;
}) {
  const totalPrincipalNum = Number(item.totalPrincipal);
  const totalPaidNum = Number(item.totalPaidPrincipal);
  const overallRepaidPct =
    totalPrincipalNum > 0
      ? Math.min(100, Math.max(0, (totalPaidNum / totalPrincipalNum) * 100)).toFixed(1)
      : '0.0';

  return (
    <div className="flex flex-col gap-3">
      {showCurrencyHeading && (
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="default">{item.currency}</Badge>
          <span className="text-xs text-muted-foreground">
            {item.activeLoanCount} active {item.activeLoanCount === 1 ? 'loan' : 'loans'}
          </span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-4">
        <Card className="gap-3 border-negative/25 bg-card/95 py-4 shadow-sm sm:py-5">
          <CardContent className="flex min-w-0 flex-col gap-2 px-4 sm:px-5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                Total Outstanding Debt
              </span>
              <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-negative/12 text-negative">
                <TrendingDown className="size-4" />
              </div>
            </div>
            <p
              className="truncate text-2xl font-semibold tracking-tight text-foreground tabular-nums"
              title={formatCurrency(item.totalOutstandingDebt, item.currency)}
            >
              {formatCurrency(item.totalOutstandingDebt, item.currency)}
            </p>
            <p
              className="truncate text-xs text-text-muted"
              title={`Of ${formatCurrency(item.totalPrincipal, item.currency)} original principal`}
            >
              Of {formatCurrency(item.totalPrincipal, item.currency)} principal
            </p>
          </CardContent>
        </Card>

        <Card className="gap-3 border-primary/25 bg-card/95 py-4 shadow-sm sm:py-5">
          <CardContent className="flex min-w-0 flex-col gap-2 px-4 sm:px-5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                Total Monthly EMI
              </span>
              <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/15 text-primary">
                <CalendarClock className="size-4" />
              </div>
            </div>
            <p
              className="truncate text-2xl font-semibold tracking-tight text-foreground tabular-nums"
              title={formatCurrency(item.totalMonthlyEmi, item.currency)}
            >
              {formatCurrency(item.totalMonthlyEmi, item.currency)}
            </p>
            <p className="truncate text-xs text-text-muted">Scheduled monthly obligation</p>
          </CardContent>
        </Card>

        <Card className="gap-3 border-border bg-card/95 py-4 shadow-sm sm:py-5">
          <CardContent className="flex min-w-0 flex-col gap-2 px-4 sm:px-5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                Principal Paid Off
              </span>
              <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-positive/12 text-positive">
                <CheckCircle2 className="size-4" />
              </div>
            </div>
            <p
              className="truncate text-2xl font-semibold tracking-tight text-positive tabular-nums"
              title={formatCurrency(item.totalPaidPrincipal, item.currency)}
            >
              {formatCurrency(item.totalPaidPrincipal, item.currency)}
            </p>
            <p className="truncate text-xs text-text-muted">
              {overallRepaidPct}% of total principal repaid
            </p>
          </CardContent>
        </Card>

        <Card className="gap-3 border-border bg-card/95 py-4 shadow-sm sm:py-5">
          <CardContent className="flex min-w-0 flex-col gap-2 px-4 sm:px-5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                Active Loans
              </span>
              <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-secondary text-muted-foreground">
                <Landmark className="size-4" />
              </div>
            </div>
            <p className="truncate text-2xl font-semibold tracking-tight text-foreground tabular-nums">
              {item.activeLoanCount}
            </p>
            <p className="truncate text-xs text-text-muted">
              {item.activeLoanCount === 1 ? 'Loan' : 'Loans'} tracked in {item.currency}
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export function LoanSummaryCards({ summary, isLoading, isError, onRetry }: LoanSummaryCardsProps) {
  if (isLoading) {
    return (
      <section
        aria-label="Debt summary loading"
        className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-4"
      >
        {[0, 1, 2, 3].map(index => (
          <Card key={index} className="gap-3 border-border bg-card/70 py-4 sm:py-5">
            <CardContent className="flex flex-col gap-3 px-4 sm:px-5">
              <div className="flex items-center justify-between">
                <div className="h-3.5 w-28 animate-pulse rounded bg-secondary" />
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
            <span>Could not load your debt and EMI summary right now.</span>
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
    <section aria-label="Debt summary" className="flex flex-col gap-5">
      {hasMultipleCurrencies && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
            Multi-Currency Debt Summary
          </p>
          <Badge variant="secondary">{summary.currencies.length} currencies tracked</Badge>
        </div>
      )}

      {summary.currencies.map(item => (
        <CurrencyLoanSummaryRow
          key={item.currency}
          item={item}
          showCurrencyHeading={hasMultipleCurrencies}
        />
      ))}
    </section>
  );
}
