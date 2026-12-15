import { CalendarRange, Layers, Pencil, Trash2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { formatCurrency } from '@/lib/format';
import { cn } from '@/lib/utils';
import {
  type EventBudgetLifecycle,
  formatDateRangeLabel,
  getEventBudgetLifecycle,
} from './budget.utils';
import type { BudgetProgressItem, BudgetStatus } from './budgets.types';

export interface BudgetCardProps {
  budget: BudgetProgressItem;
  hasSubcategories?: boolean;
  onEdit: (budget: BudgetProgressItem) => void;
  onDelete: (budget: BudgetProgressItem) => void;
}

const STATUS_META: Record<
  BudgetStatus,
  {
    label: string;
    badgeVariant: 'positive' | 'warning' | 'destructive';
    barClassName: string;
    percentTextClassName: string;
  }
> = {
  on_track: {
    label: 'On track',
    badgeVariant: 'positive',
    barClassName: 'bg-positive',
    percentTextClassName: 'text-positive',
  },
  warning: {
    label: 'Warning',
    badgeVariant: 'warning',
    barClassName: 'bg-warning',
    percentTextClassName: 'text-warning',
  },
  exceeded: {
    label: 'Exceeded',
    badgeVariant: 'destructive',
    barClassName: 'bg-negative',
    percentTextClassName: 'text-negative',
  },
};

const LIFECYCLE_META: Record<
  EventBudgetLifecycle,
  { label: string; variant: 'default' | 'secondary' | 'outline' }
> = {
  active: { label: 'Active', variant: 'default' },
  upcoming: { label: 'Upcoming', variant: 'secondary' },
  ended: { label: 'Ended', variant: 'outline' },
};

export function BudgetCard({
  budget,
  hasSubcategories = false,
  onEdit,
  onDelete,
}: BudgetCardProps) {
  const isCustom = budget.periodType === 'custom';
  const isOverall = budget.categoryId === null;
  const scopeTitle = isCustom
    ? (budget.name ?? 'Event Budget')
    : isOverall
      ? 'Overall Monthly Budget'
      : (budget.categoryName ?? 'Category');
  const statusMeta = STATUS_META[budget.status];
  const lifecycle = isCustom ? getEventBudgetLifecycle(budget.startDate, budget.endDate) : null;
  const lifecycleMeta = lifecycle ? LIFECYCLE_META[lifecycle] : null;
  const dateRangeLabel = isCustom ? formatDateRangeLabel(budget.startDate, budget.endDate) : null;

  const clampedPercent = Math.min(Math.max(budget.percentUsed, 0), 100);
  const formattedPercent = `${budget.percentUsed.toFixed(1)}%`;

  const remainingNum = Number(budget.remaining);
  const isOverBudget = remainingNum < 0;

  return (
    <Card
      className={cn(
        'gap-4 border-border bg-card/95 py-4 shadow-sm transition-colors hover:border-border-strong sm:py-5',
        (isOverall || isCustom) && 'border-primary/25',
      )}
    >
      <CardContent className="flex min-w-0 flex-col gap-4 px-4 sm:px-5">
        {/* Header: Scope + Status */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-start gap-2.5">
            {isCustom ? (
              <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary/15 text-primary">
                <CalendarRange className="size-4" />
              </div>
            ) : isOverall ? (
              <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary/15 text-primary">
                <Layers className="size-4" />
              </div>
            ) : (
              <div className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-border bg-secondary/70">
                <span
                  aria-hidden="true"
                  className="size-3 rounded-full ring-2 ring-white/10"
                  style={{ backgroundColor: budget.categoryColor ?? '#6366f1' }}
                />
              </div>
            )}

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <h3 className="truncate text-sm font-semibold text-foreground sm:text-base">
                  {scopeTitle}
                </h3>
                {lifecycleMeta && (
                  <Badge variant={lifecycleMeta.variant} className="text-[11px]">
                    {lifecycleMeta.label}
                  </Badge>
                )}
                {!isCustom && isOverall && <Badge variant="default">Overall</Badge>}
                {isCustom && (
                  <Badge variant="outline" className="text-[11px]">
                    {isOverall ? 'Overall' : (budget.categoryName ?? 'Category')}
                  </Badge>
                )}
                <Badge variant="secondary" className="text-[11px]">
                  {budget.currency}
                </Badge>
              </div>
              {isCustom ? (
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {dateRangeLabel}
                  {hasSubcategories ? ' · Includes subcategories' : ''}
                </p>
              ) : isOverall ? (
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Tracks all posted expenses in {budget.currency}
                </p>
              ) : hasSubcategories ? (
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Includes subcategory spending
                </p>
              ) : null}
            </div>
          </div>

          <Badge variant={statusMeta.badgeVariant} className="shrink-0">
            {statusMeta.label}
          </Badge>
        </div>

        {/* Progress Bar */}
        <div className="flex flex-col gap-1.5">
          <div className="flex items-baseline justify-between gap-2 text-xs">
            <span className="text-muted-foreground">
              {isCustom ? 'Event progress' : 'Monthly progress'}
            </span>
            <span className={cn('font-semibold tabular-nums', statusMeta.percentTextClassName)}>
              {formattedPercent} used
            </span>
          </div>

          <div
            role="progressbar"
            aria-label={`${scopeTitle} budget progress`}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(clampedPercent)}
            aria-valuetext={`${formattedPercent} used`}
            className="h-2.5 w-full overflow-hidden rounded-full bg-secondary"
          >
            <div
              className={cn(
                'h-full rounded-full transition-[width] duration-300 ease-out',
                statusMeta.barClassName,
              )}
              style={{ width: `${String(clampedPercent)}%` }}
            />
          </div>
        </div>

        {/* Amounts */}
        <div className="grid grid-cols-2 gap-3 rounded-xl border border-border/80 bg-secondary/35 px-3 py-2.5">
          <div className="min-w-0">
            <p className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
              Spent / Budgeted
            </p>
            <p className="mt-0.5 truncate text-sm font-semibold text-foreground tabular-nums">
              {formatCurrency(budget.spent, budget.currency)}{' '}
              <span className="font-normal text-muted-foreground">
                / {formatCurrency(budget.limit, budget.currency)}
              </span>
            </p>
          </div>

          <div className="min-w-0 text-right">
            <p className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
              {isOverBudget ? 'Over budget' : 'Remaining'}
            </p>
            <p
              className={cn(
                'mt-0.5 truncate text-sm font-semibold tabular-nums',
                isOverBudget
                  ? 'text-negative'
                  : remainingNum > 0
                    ? 'text-positive'
                    : 'text-foreground',
              )}
            >
              {isOverBudget
                ? `Over by ${formatCurrency(Math.abs(remainingNum), budget.currency)}`
                : formatCurrency(budget.remaining, budget.currency)}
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
              onEdit(budget);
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
              onDelete(budget);
            }}
            className="min-h-9 flex-1 text-muted-foreground hover:bg-destructive/10 hover:text-destructive sm:flex-initial"
          >
            <Trash2 className="size-3.5" />
            <span>Delete</span>
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
