import { AlertCircle, Loader2, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { formatMonthLabel } from '@/features/transactions/transaction.utils';
import { ApiError } from '@/lib/api-client';
import { formatCurrency } from '@/lib/format';
import { formatDateRangeLabel } from './budget.utils';
import type { BudgetProgressItem } from './budgets.types';
import { useDeleteBudget } from './useBudgets';

export interface DeleteBudgetDialogProps {
  budget: BudgetProgressItem | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function DeleteBudgetDialog({ budget, open, onOpenChange }: DeleteBudgetDialogProps) {
  const deleteMutation = useDeleteBudget();

  function handleConfirm() {
    if (!budget) return;
    deleteMutation.mutate(budget.id, {
      onSuccess: () => {
        onOpenChange(false);
      },
    });
  }

  function handleOpenChange(nextOpen: boolean) {
    if (!nextOpen) {
      deleteMutation.reset();
    }
    onOpenChange(nextOpen);
  }

  const serverError =
    deleteMutation.error instanceof ApiError
      ? deleteMutation.error.message
      : deleteMutation.error
        ? 'Could not delete this budget right now. Please try again.'
        : null;

  const isCustom = budget?.periodType === 'custom';

  const scopeLabel = isCustom
    ? (budget.name ?? 'this event budget')
    : budget?.categoryId === null
      ? 'Overall Monthly Budget'
      : (budget?.categoryName ?? 'this category budget');

  const periodLabel = budget
    ? isCustom
      ? formatDateRangeLabel(budget.startDate, budget.endDate)
      : budget.month
        ? formatMonthLabel(budget.month)
        : ''
    : '';

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Delete budget?</DialogTitle>
          <DialogDescription>
            {budget ? (
              <>
                Remove the <span className="font-medium text-foreground">{scopeLabel}</span> target
                of{' '}
                <span className="font-medium text-foreground">
                  {formatCurrency(budget.limit, budget.currency)}
                </span>
                {periodLabel ? (
                  <>
                    {' '}
                    for <span className="font-medium text-foreground">{periodLabel}</span>
                  </>
                ) : null}
                ?
              </>
            ) : (
              'This budget target will be permanently removed.'
            )}
          </DialogDescription>
        </DialogHeader>

        <div className="rounded-xl border border-border bg-secondary/45 px-3.5 py-3 text-xs text-muted-foreground">
          Deleting a budget only removes this spending target. Your existing transactions and
          account balances will remain untouched.
        </div>

        {serverError && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-destructive/40 bg-destructive/10 px-3.5 py-3 text-sm text-destructive"
          >
            <AlertCircle className="mt-0.5 size-4 shrink-0" />
            <span className="min-w-0 break-words">{serverError}</span>
          </div>
        )}

        <DialogFooter className="pt-1">
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              handleOpenChange(false);
            }}
            disabled={deleteMutation.isPending}
            className="min-h-10"
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="destructive"
            onClick={handleConfirm}
            disabled={deleteMutation.isPending}
            className="min-h-10"
          >
            {deleteMutation.isPending ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                <span>Deleting…</span>
              </>
            ) : (
              <>
                <Trash2 className="size-4" />
                <span>Delete budget</span>
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
