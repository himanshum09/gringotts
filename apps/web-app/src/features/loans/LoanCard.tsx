import { Building2, Calendar, Landmark, Pencil, Percent, Trash2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { formatCurrency } from '@/lib/format';
import { cn } from '@/lib/utils';
import { formatShortCalendarDate, getEmiDueStatus, type EmiDueUrgency } from './loan.utils';
import type { LoanItem } from './loans.types';

export interface LoanCardProps {
  loan: LoanItem;
  onEdit: (loan: LoanItem) => void;
  onDelete: (loan: LoanItem) => void;
}

const URGENCY_BADGE_VARIANT: Record<EmiDueUrgency, 'destructive' | 'warning' | 'default'> = {
  overdue: 'destructive',
  due_soon: 'warning',
  upcoming: 'default',
};

export function LoanCard({ loan, onEdit, onDelete }: LoanCardProps) {
  const dueStatus = getEmiDueStatus(loan.nextDueDate);
  const clampedPercent = Math.min(Math.max(loan.repaymentProgressPct, 0), 100);
  const formattedPercent = `${loan.repaymentProgressPct.toFixed(1)}%`;

  const isPaidOff = Number(loan.outstandingBalance) <= 0;

  return (
    <Card
      className={cn(
        'gap-4 border-border bg-card/95 py-4 shadow-sm transition-colors hover:border-border-strong sm:py-5',
        !loan.isActive && 'opacity-75',
      )}
    >
      <CardContent className="flex min-w-0 flex-col gap-4 px-4 sm:px-5">
        {/* Header: Account name + institution + due badge */}
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex min-w-0 items-start gap-2.5">
            <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary/15 text-primary">
              <Landmark className="size-4" />
            </div>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <h3 className="truncate text-sm font-semibold text-foreground sm:text-base">
                  {loan.accountName}
                </h3>
                <Badge variant="secondary" className="text-[11px]">
                  {loan.currency}
                </Badge>
                {!loan.isActive && <Badge variant="outline">Archived</Badge>}
              </div>

              <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                {loan.institution && (
                  <span className="inline-flex min-w-0 items-center gap-1 truncate">
                    <Building2 className="size-3 shrink-0" />
                    <span className="truncate">{loan.institution}</span>
                  </span>
                )}
                <span className="inline-flex items-center gap-1 tabular-nums">
                  <Percent className="size-3 shrink-0" />
                  <span>{loan.interestRate}% p.a.</span>
                </span>
                <span className="inline-flex items-center gap-1 tabular-nums">
                  <Calendar className="size-3 shrink-0" />
                  <span>
                    {loan.tenureMonths} {loan.tenureMonths === 1 ? 'month' : 'months'}
                  </span>
                </span>
              </div>
            </div>
          </div>

          {loan.isActive ? (
            isPaidOff ? (
              <Badge variant="positive" className="self-start">
                Paid off
              </Badge>
            ) : (
              <Badge variant={URGENCY_BADGE_VARIANT[dueStatus.urgency]} className="self-start">
                {dueStatus.relativeLabel}
              </Badge>
            )
          ) : null}
        </div>

        {/* Monthly EMI & Dates strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/80 bg-secondary/25 px-3.5 py-2.5">
          <div className="min-w-0">
            <p className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
              Monthly EMI
            </p>
            <p className="mt-0.5 text-base font-semibold text-foreground tabular-nums">
              {formatCurrency(loan.emiAmount, loan.currency)}
            </p>
          </div>
          <div className="min-w-0 text-right">
            <p className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
              Next Due Date
            </p>
            <p className="mt-0.5 text-sm font-medium text-foreground">{dueStatus.formattedDate}</p>
          </div>
        </div>

        {/* Repayment Progress Bar */}
        <div className="flex flex-col gap-1.5">
          <div className="flex items-baseline justify-between gap-2 text-xs">
            <span className="text-muted-foreground">
              Principal repaid · Started {formatShortCalendarDate(loan.startDate)}
            </span>
            <span className="shrink-0 font-semibold text-positive tabular-nums">
              {formattedPercent}
            </span>
          </div>

          <div
            role="progressbar"
            aria-label={`${loan.accountName} repayment progress`}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(clampedPercent)}
            aria-valuetext={`${formattedPercent} repaid`}
            className="h-2.5 w-full overflow-hidden rounded-full bg-secondary"
          >
            <div
              className="h-full rounded-full bg-positive transition-[width] duration-300 ease-out"
              style={{ width: `${String(clampedPercent)}%` }}
            />
          </div>
        </div>

        {/* Principal Breakdown */}
        <div className="grid grid-cols-1 gap-2.5 rounded-xl border border-border/80 bg-secondary/35 px-3.5 py-3 sm:grid-cols-3">
          <div className="min-w-0">
            <p className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
              Paid Principal
            </p>
            <p
              className="mt-0.5 truncate text-sm font-semibold text-positive tabular-nums"
              title={formatCurrency(loan.paidPrincipal, loan.currency)}
            >
              {formatCurrency(loan.paidPrincipal, loan.currency)}
            </p>
          </div>

          <div className="min-w-0">
            <p className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
              Original Principal
            </p>
            <p
              className="mt-0.5 truncate text-sm font-semibold text-foreground tabular-nums"
              title={formatCurrency(loan.principalAmount, loan.currency)}
            >
              {formatCurrency(loan.principalAmount, loan.currency)}
            </p>
          </div>

          <div className="min-w-0 sm:text-right">
            <p className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
              Outstanding
            </p>
            <p
              className={cn(
                'mt-0.5 truncate text-sm font-semibold tabular-nums',
                isPaidOff ? 'text-positive' : 'text-negative',
              )}
              title={formatCurrency(loan.outstandingBalance, loan.currency)}
            >
              {formatCurrency(loan.outstandingBalance, loan.currency)}
            </p>
          </div>
        </div>

        {/* Actions */}
        <div className="flex items-center justify-end gap-2 pt-0.5">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              onEdit(loan);
            }}
            className="min-h-9 flex-1 sm:flex-initial"
          >
            <Pencil className="size-3.5" />
            <span>Edit</span>
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => {
              onDelete(loan);
            }}
            className="min-h-9 flex-1 text-muted-foreground hover:bg-destructive/10 hover:text-destructive sm:flex-initial"
          >
            <Trash2 className="size-3.5" />
            <span>Remove</span>
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
