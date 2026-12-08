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
import { ApiError } from '@/lib/api-client';
import { formatCurrency } from '@/lib/format';
import type { LoanItem } from './loans.types';
import { useDeleteLoan } from './useLoans';

export interface DeleteLoanDialogProps {
  loan: LoanItem | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function DeleteLoanDialog({ loan, open, onOpenChange }: DeleteLoanDialogProps) {
  const deleteMutation = useDeleteLoan();

  function handleConfirm() {
    if (!loan) return;
    deleteMutation.mutate(loan.id, {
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
        ? 'Could not remove loan details right now. Please try again.'
        : null;

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Remove loan details?</DialogTitle>
          <DialogDescription>
            {loan ? (
              <>
                Remove the EMI and interest schedule attached to{' '}
                <span className="font-medium text-foreground">{loan.accountName}</span> (
                <span className="font-medium text-foreground">
                  {formatCurrency(loan.emiAmount, loan.currency)}/mo
                </span>
                )?
              </>
            ) : (
              'The attached EMI schedule and interest metadata will be removed.'
            )}
          </DialogDescription>
        </DialogHeader>

        <div className="rounded-xl border border-border bg-secondary/45 px-3.5 py-3 text-xs text-muted-foreground">
          Removing loan details only deletes the EMI, interest rate, and tenure metadata. Your
          underlying{' '}
          <span className="font-medium text-foreground">
            {loan ? loan.accountName : 'loan account'}
          </span>{' '}
          financial account, its current balance, and all of its transactions will remain completely
          intact.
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
                <span>Removing…</span>
              </>
            ) : (
              <>
                <Trash2 className="size-4" />
                <span>Remove loan details</span>
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
