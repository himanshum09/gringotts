import { AlertCircle, CreditCard, Landmark, RefreshCw, Scale, TrendingUp } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { formatCurrency } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { AccountsSummaryResponse, CurrencyAccountSummary } from './accounts.types';

interface NetWorthSummaryProps {
  summary?: AccountsSummaryResponse;
  isLoading: boolean;
  isError: boolean;
  onRetry: () => void;
}

function CurrencySummarySection({
  item,
  showCurrencyHeading,
}: {
  item: CurrencyAccountSummary;
  showCurrencyHeading: boolean;
}) {
  const netWorthNumber = Number(item.netWorth);
  const liabilitiesNumber = Number(item.totalLiabilities);

  return (
    <div className="flex flex-col gap-3">
      {showCurrencyHeading && (
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="default">{item.currency}</Badge>
          <span className="text-xs text-muted-foreground">
            {item.accountCount} {item.accountCount === 1 ? 'active account' : 'active accounts'}
          </span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-4">
        <Card className="gap-3 border-primary/25 bg-card/95 py-4 shadow-sm sm:py-5">
          <CardContent className="flex flex-col gap-2 px-4 sm:px-5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                Net Worth
              </span>
              <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/15 text-primary">
                <Scale className="size-4" />
              </div>
            </div>
            <p
              className={cn(
                'truncate text-2xl font-semibold tracking-tight tabular-nums',
                netWorthNumber < 0 ? 'text-negative' : 'text-foreground',
              )}
              title={formatCurrency(item.netWorth, item.currency)}
            >
              {formatCurrency(item.netWorth, item.currency)}
            </p>
            <p className="text-xs text-text-muted">
              {item.accountCount} active {item.accountCount === 1 ? 'account' : 'accounts'} ·{' '}
              {item.currency}
            </p>
          </CardContent>
        </Card>

        <Card className="gap-3 border-border bg-card/95 py-4 shadow-sm sm:py-5">
          <CardContent className="flex flex-col gap-2 px-4 sm:px-5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                Total Assets
              </span>
              <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-positive/12 text-positive">
                <TrendingUp className="size-4" />
              </div>
            </div>
            <p
              className="truncate text-2xl font-semibold tracking-tight text-positive tabular-nums"
              title={formatCurrency(item.totalAssets, item.currency)}
            >
              {formatCurrency(item.totalAssets, item.currency)}
            </p>
            <p className="text-xs text-text-muted">
              {item.assetCount} asset {item.assetCount === 1 ? 'account' : 'accounts'}
            </p>
          </CardContent>
        </Card>

        <Card className="gap-3 border-border bg-card/95 py-4 shadow-sm sm:py-5">
          <CardContent className="flex flex-col gap-2 px-4 sm:px-5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                Total Liabilities
              </span>
              <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-negative/12 text-negative">
                <CreditCard className="size-4" />
              </div>
            </div>
            <p
              className={cn(
                'truncate text-2xl font-semibold tracking-tight tabular-nums',
                liabilitiesNumber > 0 ? 'text-negative' : 'text-foreground',
              )}
              title={formatCurrency(item.totalLiabilities, item.currency)}
            >
              {formatCurrency(item.totalLiabilities, item.currency)}
            </p>
            <p className="text-xs text-text-muted">
              {item.liabilityCount} liability {item.liabilityCount === 1 ? 'account' : 'accounts'}
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export function NetWorthSummary({ summary, isLoading, isError, onRetry }: NetWorthSummaryProps) {
  if (isLoading) {
    return (
      <section
        aria-label="Net worth summary loading"
        className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-4"
      >
        {[0, 1, 2].map(index => (
          <Card key={index} className="gap-3 border-border bg-card/70 py-4 sm:py-5">
            <CardContent className="flex flex-col gap-3 px-4 sm:px-5">
              <div className="flex items-center justify-between">
                <div className="h-3.5 w-24 animate-pulse rounded bg-secondary" />
                <div className="size-8 animate-pulse rounded-lg bg-secondary" />
              </div>
              <div className="h-7 w-36 animate-pulse rounded bg-secondary" />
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
            <span>Could not load your Net Worth summary right now.</span>
          </div>
          <Button type="button" variant="outline" size="sm" onClick={onRetry}>
            <RefreshCw className="size-3.5" />
            <span>Retry</span>
          </Button>
        </CardContent>
      </Card>
    );
  }

  if (!summary || summary.currencies.length === 0) {
    return (
      <Card className="border-border/80 bg-card/70 py-5">
        <CardContent className="flex items-center gap-3 px-4 sm:px-5">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/15 text-primary">
            <Landmark className="size-5" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-medium text-foreground">No active accounts yet</p>
            <p className="text-xs text-muted-foreground">
              Add a bank account, wallet, credit card, or loan to track your Assets, Liabilities,
              and Net Worth by currency.
            </p>
          </div>
        </CardContent>
      </Card>
    );
  }

  const hasMultipleCurrencies = summary.currencies.length > 1;

  return (
    <section aria-label="Net worth summary" className="flex flex-col gap-5">
      {hasMultipleCurrencies && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
            Multi-Currency Net Worth
          </p>
          <Badge variant="secondary">
            {summary.totalActiveAccounts} active{' '}
            {summary.totalActiveAccounts === 1 ? 'account' : 'accounts'} across{' '}
            {summary.currencies.length} currencies
          </Badge>
        </div>
      )}

      {summary.currencies.map(item => (
        <CurrencySummarySection
          key={item.currency}
          item={item}
          showCurrencyHeading={hasMultipleCurrencies}
        />
      ))}
    </section>
  );
}
