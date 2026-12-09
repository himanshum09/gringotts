import { AlertCircle, ArrowRight, CalendarClock, RefreshCw } from 'lucide-react';
import { Link } from 'react-router';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { getEmiDueStatus, type EmiDueUrgency } from '@/features/loans/loan.utils';
import { useLoansSummary } from '@/features/loans/useLoans';
import { formatCurrency } from '@/lib/format';

const URGENCY_BADGE_VARIANT: Record<EmiDueUrgency, 'destructive' | 'warning' | 'default'> = {
  overdue: 'destructive',
  due_soon: 'warning',
  upcoming: 'default',
};

export interface UpcomingEmisDashboardCardProps {
  selectedCurrency: string | null;
}

export function UpcomingEmisDashboardCard({ selectedCurrency }: UpcomingEmisDashboardCardProps) {
  const loansSummaryQuery = useLoansSummary();

  const summary = loansSummaryQuery.data;
  const currencySummary =
    summary?.currencies.find(item => item.currency === selectedCurrency) ??
    (selectedCurrency === null ? summary?.currencies[0] : undefined);

  const filteredDues = (summary?.upcomingDues ?? []).filter(due =>
    selectedCurrency ? due.currency === selectedCurrency : true,
  );
  const nextDues = filteredDues.slice(0, 4);

  return (
    <Card className="h-full gap-4 border-border bg-card/95 py-4 shadow-sm sm:py-5">
      <CardHeader className="px-4 pb-0 sm:px-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/15 text-primary">
              <CalendarClock className="size-4" />
            </div>
            <div className="min-w-0">
              <CardTitle className="truncate text-sm font-semibold text-foreground sm:text-base">
                Upcoming EMIs
              </CardTitle>
              <p className="truncate text-xs text-muted-foreground">
                Active loans &amp; next payment dates
                {currencySummary ? ` · ${currencySummary.currency}` : ''}
              </p>
            </div>
          </div>

          <Button asChild variant="ghost" size="sm" className="h-8 px-2.5 text-xs text-primary">
            <Link to="/debt">
              <span>View all loans</span>
              <ArrowRight className="size-3.5" />
            </Link>
          </Button>
        </div>
      </CardHeader>

      <CardContent className="flex min-w-0 flex-col gap-4 px-4 sm:px-5">
        {loansSummaryQuery.isPending ? (
          <div className="flex flex-col gap-3">
            <div className="grid grid-cols-2 gap-3">
              <div className="h-16 animate-pulse rounded-xl bg-secondary/50" />
              <div className="h-16 animate-pulse rounded-xl bg-secondary/50" />
            </div>
            {[0, 1, 2].map(index => (
              <div
                key={index}
                className="h-14 animate-pulse rounded-xl border border-border/60 bg-secondary/35"
              />
            ))}
          </div>
        ) : loansSummaryQuery.isError ? (
          <div className="flex flex-col items-start justify-between gap-3 rounded-xl border border-destructive/40 bg-destructive/5 p-4 sm:flex-row sm:items-center">
            <div className="flex items-start gap-2.5 text-sm text-destructive">
              <AlertCircle className="mt-0.5 size-4 shrink-0" />
              <span>Could not load loan &amp; EMI schedule right now.</span>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                void loansSummaryQuery.refetch();
              }}
            >
              <RefreshCw className="size-3.5" />
              <span>Retry</span>
            </Button>
          </div>
        ) : !currencySummary && nextDues.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2.5 rounded-xl border border-dashed border-border bg-secondary/25 px-4 py-9 text-center">
            <div className="flex size-10 items-center justify-center rounded-xl bg-primary/12 text-primary">
              <CalendarClock className="size-5" />
            </div>
            <p className="text-sm font-medium text-foreground">No active loans tracked</p>
            <p className="max-w-xs text-xs text-muted-foreground">
              Attach EMI schedules and interest rates to your loan accounts to see upcoming due
              dates here.
            </p>
            <Button asChild variant="outline" size="sm" className="mt-1">
              <Link to="/debt">Go to Debt &amp; Loans</Link>
            </Button>
          </div>
        ) : (
          <>
            {currencySummary && (
              <div className="grid grid-cols-2 gap-3 rounded-xl border border-border/80 bg-secondary/35 px-3.5 py-3">
                <div className="min-w-0">
                  <p className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
                    Outstanding Debt
                  </p>
                  <p
                    className="mt-0.5 truncate text-base font-semibold text-negative tabular-nums"
                    title={formatCurrency(
                      currencySummary.totalOutstandingDebt,
                      currencySummary.currency,
                    )}
                  >
                    {formatCurrency(currencySummary.totalOutstandingDebt, currencySummary.currency)}
                  </p>
                </div>
                <div className="min-w-0 text-right">
                  <p className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
                    Monthly EMI
                  </p>
                  <p
                    className="mt-0.5 truncate text-base font-semibold text-foreground tabular-nums"
                    title={formatCurrency(
                      currencySummary.totalMonthlyEmi,
                      currencySummary.currency,
                    )}
                  >
                    {formatCurrency(currencySummary.totalMonthlyEmi, currencySummary.currency)}
                  </p>
                </div>
              </div>
            )}

            {nextDues.length > 0 && (
              <ul className="flex flex-col gap-2.5">
                {nextDues.map(due => {
                  const status = getEmiDueStatus(due.nextDueDate);

                  return (
                    <li
                      key={due.loanId}
                      className="flex min-w-0 items-center justify-between gap-3 rounded-xl border border-border/75 bg-secondary/30 px-3 py-2.5"
                    >
                      <div className="flex min-w-0 flex-col gap-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="truncate text-sm font-medium text-foreground">
                            {due.accountName}
                          </span>
                          <Badge
                            variant={URGENCY_BADGE_VARIANT[status.urgency]}
                            className="text-[11px]"
                          >
                            {status.relativeLabel}
                          </Badge>
                        </div>
                        <p className="truncate text-xs text-muted-foreground">
                          Due {status.formattedDate}
                        </p>
                      </div>

                      <div className="shrink-0 text-right">
                        <p className="text-sm font-semibold text-foreground tabular-nums">
                          {formatCurrency(due.emiAmount, due.currency)}
                        </p>
                        <p className="text-[11px] text-text-muted">EMI</p>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}
