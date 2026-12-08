import { CalendarClock } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { formatCurrency } from '@/lib/format';
import { getEmiDueStatus, type EmiDueUrgency } from './loan.utils';
import type { UpcomingLoanDue } from './loans.types';

export interface UpcomingEmisCardProps {
  upcomingDues: UpcomingLoanDue[];
  isLoading: boolean;
}

const URGENCY_BADGE_VARIANT: Record<EmiDueUrgency, 'destructive' | 'warning' | 'default'> = {
  overdue: 'destructive',
  due_soon: 'warning',
  upcoming: 'default',
};

export function UpcomingEmisCard({ upcomingDues, isLoading }: UpcomingEmisCardProps) {
  if (isLoading) {
    return (
      <Card className="border-border bg-card/70 py-4 sm:py-5">
        <CardContent className="flex flex-col gap-3 px-4 sm:px-5">
          <div className="flex items-center justify-between gap-2">
            <div className="h-4 w-36 animate-pulse rounded bg-secondary" />
            <div className="h-5 w-16 animate-pulse rounded-full bg-secondary" />
          </div>
          {[0, 1].map(index => (
            <div
              key={index}
              className="flex flex-col gap-2 rounded-xl border border-border/70 bg-secondary/30 p-3 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="h-4 w-40 animate-pulse rounded bg-secondary" />
              <div className="h-4 w-28 animate-pulse rounded bg-secondary" />
            </div>
          ))}
        </CardContent>
      </Card>
    );
  }

  if (upcomingDues.length === 0) {
    return null;
  }

  return (
    <section aria-label="Upcoming EMI schedule">
      <Card className="gap-4 border-border bg-card/95 py-4 shadow-sm sm:py-5">
        <CardContent className="flex min-w-0 flex-col gap-4 px-4 sm:px-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/15 text-primary">
                <CalendarClock className="size-4" />
              </div>
              <div className="min-w-0">
                <h2 className="truncate text-sm font-semibold text-foreground sm:text-base">
                  Upcoming EMIs
                </h2>
                <p className="text-xs text-muted-foreground">
                  Ordered chronologically by next due date
                </p>
              </div>
            </div>
            <Badge variant="secondary" className="tabular-nums">
              {upcomingDues.length} scheduled
            </Badge>
          </div>

          <ul className="flex flex-col gap-2.5">
            {upcomingDues.map(due => {
              const status = getEmiDueStatus(due.nextDueDate);

              return (
                <li
                  key={due.loanId}
                  className="flex flex-col gap-2.5 rounded-xl border border-border/80 bg-secondary/35 px-3.5 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4"
                >
                  <div className="flex min-w-0 flex-col gap-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="truncate text-sm font-medium text-foreground">
                        {due.accountName}
                      </span>
                      <Badge variant={URGENCY_BADGE_VARIANT[status.urgency]}>
                        {status.relativeLabel}
                      </Badge>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Due {status.formattedDate} · Outstanding{' '}
                      <span className="font-medium text-foreground tabular-nums">
                        {formatCurrency(due.outstandingBalance, due.currency)}
                      </span>
                    </p>
                  </div>

                  <div className="flex shrink-0 items-baseline justify-between gap-2 border-t border-border/60 pt-2 sm:flex-col sm:items-end sm:border-t-0 sm:pt-0">
                    <span className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
                      Monthly EMI
                    </span>
                    <span className="text-sm font-semibold text-foreground tabular-nums sm:text-base">
                      {formatCurrency(due.emiAmount, due.currency)}
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>
        </CardContent>
      </Card>
    </section>
  );
}
