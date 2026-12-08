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
import type { Transaction } from './transactions.types';
import { useDeleteTransaction } from './useTransactions';

export interface DeleteTransactionDialogProps {
  transaction: Transaction | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function DeleteTransactionDialog({
  transaction,
  open,
  onOpenChange,
}: DeleteTransactionDialogProps) {
  const deleteMutation = useDeleteTransaction();

  function handleConfirm() {
    if (!transaction) return;
    deleteMutation.mutate(transaction.id, {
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
        ? 'Could not delete this transaction right now. Please try again.'
        : null;

  const isTransfer = transaction?.transferTransactionId !== null;
  const isPosted = transaction?.status === 'posted';
  const trimmedDescription = transaction?.description?.trim() ?? '';
  const trimmedPayee = transaction?.payee?.trim() ?? '';
  const label =
    trimmedDescription.length > 0
      ? trimmedDescription
      : trimmedPayee.length > 0
        ? trimmedPayee
        : isTransfer
          ? 'Own-account transfer'
          : 'Transaction';

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{isTransfer ? 'Delete transfer?' : 'Delete transaction?'}</DialogTitle>
          <DialogDescription>
            {transaction ? (
              <>
                <span className="font-medium text-foreground">{label}</span> (
                <span className="font-medium text-foreground tabular-nums">
                  {formatCurrency(transaction.amount, transaction.currency)}
                </span>{' '}
                on {transaction.date}) will be permanently removed.
              </>
            ) : (
              'This transaction will be permanently removed.'
            )}
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-1.5 rounded-xl border border-border bg-secondary/45 px-3.5 py-3 text-xs text-muted-foreground">
          {isTransfer ? (
            <p>
              This is a paired transfer. Deleting it removes{' '}
              <span className="font-medium text-foreground">both linked legs</span> (source debit
              and destination credit) at once.
            </p>
          ) : null}
          {isPosted ? (
            <p>
              Because this transaction is{' '}
              <span className="font-medium text-foreground">posted</span>, deleting it automatically
              reverses its effect on your account {isTransfer ? 'balances' : 'balance'}.
            </p>
          ) : (
            <p>
              This transaction is not posted, so deleting it will not change your account{' '}
              {isTransfer ? 'balances' : 'balance'}.
            </p>
          )}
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
                <span>{isTransfer ? 'Delete transfer' : 'Delete transaction'}</span>
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
