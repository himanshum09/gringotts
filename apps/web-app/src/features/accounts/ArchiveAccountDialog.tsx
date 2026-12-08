import { AlertCircle, Archive, Loader2 } from 'lucide-react';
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
import type { FinancialAccount } from './accounts.types';
import { useArchiveAccount } from './useAccounts';

interface ArchiveAccountDialogProps {
  account: FinancialAccount | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function ArchiveAccountDialog({ account, open, onOpenChange }: ArchiveAccountDialogProps) {
  const archiveMutation = useArchiveAccount();

  function handleConfirm() {
    if (!account) return;
    archiveMutation.mutate(account.id, {
      onSuccess: () => {
        onOpenChange(false);
      },
    });
  }

  function handleOpenChange(nextOpen: boolean) {
    if (!nextOpen) {
      archiveMutation.reset();
    }
    onOpenChange(nextOpen);
  }

  const serverError =
    archiveMutation.error instanceof ApiError
      ? archiveMutation.error.message
      : archiveMutation.error
        ? 'Could not archive this account right now. Please try again.'
        : null;

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Archive account?</DialogTitle>
          <DialogDescription>
            {account ? (
              <>
                <span className="font-medium text-foreground">{account.name}</span> will be marked
                inactive and excluded from your active accounts list and Net Worth totals.
              </>
            ) : (
              'This account will be marked inactive and excluded from your Net Worth totals.'
            )}
          </DialogDescription>
        </DialogHeader>

        <div className="rounded-xl border border-border bg-secondary/45 px-3.5 py-3 text-xs text-muted-foreground">
          Your past transactions are preserved. You can view and restore archived accounts anytime
          using the <span className="font-medium text-foreground">Show archived</span> toggle.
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
            disabled={archiveMutation.isPending}
            className="min-h-10"
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="destructive"
            onClick={handleConfirm}
            disabled={archiveMutation.isPending}
            className="min-h-10"
          >
            {archiveMutation.isPending ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                <span>Archiving…</span>
              </>
            ) : (
              <>
                <Archive className="size-4" />
                <span>Archive account</span>
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
