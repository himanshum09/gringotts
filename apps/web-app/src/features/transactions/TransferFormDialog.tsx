import { AlertCircle, ArrowRight, Loader2 } from 'lucide-react';
import { type SyntheticEvent, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import type { FinancialAccount } from '@/features/accounts/accounts.types';
import { ApiError } from '@/lib/api-client';
import { formatCurrency } from '@/lib/format';
import type { CreateTransferPayload, TransactionStatus } from './transactions.types';
import { useCreateTransfer } from './useTransactions';

const POSITIVE_DECIMAL_REGEX = /^\d{1,16}(\.\d{1,2})?$/;
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

function getTodayDateString(): string {
  const now = new Date();
  const year = String(now.getFullYear());
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

interface TransferFormErrors {
  fromAccountId?: string;
  toAccountId?: string;
  amount?: string;
  date?: string;
  description?: string;
}

export interface TransferFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  accounts: FinancialAccount[];
}

function TransferFormBody({
  accounts,
  onClose,
}: {
  accounts: FinancialAccount[];
  onClose: () => void;
}) {
  const createTransferMutation = useCreateTransfer();

  const activeAccounts = useMemo(() => accounts.filter(account => account.isActive), [accounts]);

  const defaultFromId = activeAccounts[0]?.id ?? '';
  const defaultToId =
    activeAccounts.find(
      account => account.id !== defaultFromId && account.currency === activeAccounts[0]?.currency,
    )?.id ??
    activeAccounts[1]?.id ??
    '';

  const [fromAccountId, setFromAccountId] = useState<string>(defaultFromId);
  const [toAccountId, setToAccountId] = useState<string>(defaultToId);
  const [amount, setAmount] = useState<string>('');
  const [date, setDate] = useState<string>(getTodayDateString());
  const [status, setStatus] = useState<TransactionStatus>('posted');
  const [description, setDescription] = useState<string>('');
  const [fieldErrors, setFieldErrors] = useState<TransferFormErrors>({});

  const fromAccount = activeAccounts.find(account => account.id === fromAccountId);
  const toAccount = activeAccounts.find(account => account.id === toAccountId);
  const hasCurrencyMismatch =
    Boolean(fromAccount) && Boolean(toAccount) && fromAccount?.currency !== toAccount?.currency;

  const isPending = createTransferMutation.isPending;

  function validate(): TransferFormErrors {
    const errors: TransferFormErrors = {};

    if (!fromAccountId) {
      errors.fromAccountId = 'Select a source account.';
    }

    if (!toAccountId) {
      errors.toAccountId = 'Select a destination account.';
    } else if (fromAccountId && toAccountId === fromAccountId) {
      errors.toAccountId = 'Source and destination accounts must be different.';
    } else if (hasCurrencyMismatch) {
      errors.toAccountId = `Both accounts must share the same currency (${fromAccount?.currency ?? ''} vs ${toAccount?.currency ?? ''}).`;
    }

    const trimmedAmount = amount.trim();
    if (!trimmedAmount) {
      errors.amount = 'Amount is required.';
    } else if (!POSITIVE_DECIMAL_REGEX.test(trimmedAmount)) {
      errors.amount = 'Enter a positive amount with up to 2 decimal places (e.g. 250.00).';
    } else if (Number(trimmedAmount) <= 0) {
      errors.amount = 'Amount must be greater than 0.';
    }

    const trimmedDate = date.trim();
    if (!trimmedDate || !DATE_REGEX.test(trimmedDate)) {
      errors.date = 'Choose a valid date (YYYY-MM-DD).';
    }

    if (description.trim().length > 500) {
      errors.description = 'Description must be at most 500 characters.';
    }

    return errors;
  }

  function handleSubmit(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();

    const errors = validate();
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      return;
    }

    const trimmedDescription = description.trim();
    const payload: CreateTransferPayload = {
      fromAccountId,
      toAccountId,
      amount: amount.trim(),
      date: date.trim(),
      status,
      description: trimmedDescription.length > 0 ? trimmedDescription : null,
    };

    createTransferMutation.mutate(payload, {
      onSuccess: () => {
        onClose();
      },
    });
  }

  const serverError =
    createTransferMutation.error instanceof ApiError
      ? createTransferMutation.error.message
      : createTransferMutation.error
        ? 'Could not record this transfer right now. Please try again.'
        : null;

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
      <DialogHeader>
        <DialogTitle>Transfer between accounts</DialogTitle>
        <DialogDescription>
          Move money between two of your active accounts in the same currency. Transfers are
          excluded from monthly income and expense totals.
        </DialogDescription>
      </DialogHeader>

      {serverError && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-destructive/40 bg-destructive/10 px-3.5 py-3 text-sm text-destructive"
        >
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          <span className="min-w-0 break-words">{serverError}</span>
        </div>
      )}

      <div className="flex flex-col gap-3">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="transfer-from">From account (debit)</Label>
          <Select
            value={fromAccountId}
            onValueChange={val => {
              setFromAccountId(val);
              setFieldErrors(prev => ({
                ...prev,
                fromAccountId: undefined,
                toAccountId: undefined,
              }));
            }}
            disabled={isPending}
          >
            <SelectTrigger id="transfer-from" aria-invalid={Boolean(fieldErrors.fromAccountId)}>
              <SelectValue placeholder="Select source account" />
            </SelectTrigger>
            <SelectContent>
              {activeAccounts.map(account => (
                <SelectItem key={account.id} value={account.id}>
                  {account.name} ({account.currency} ·{' '}
                  {formatCurrency(account.balance, account.currency)})
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {fieldErrors.fromAccountId && (
            <p className="text-xs text-destructive">{fieldErrors.fromAccountId}</p>
          )}
        </div>

        <div className="flex items-center justify-center text-muted-foreground" aria-hidden="true">
          <ArrowRight className="size-4 rotate-90" />
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="transfer-to">To account (credit)</Label>
          <Select
            value={toAccountId}
            onValueChange={val => {
              setToAccountId(val);
              if (fieldErrors.toAccountId) {
                setFieldErrors(prev => ({ ...prev, toAccountId: undefined }));
              }
            }}
            disabled={isPending}
          >
            <SelectTrigger id="transfer-to" aria-invalid={Boolean(fieldErrors.toAccountId)}>
              <SelectValue placeholder="Select destination account" />
            </SelectTrigger>
            <SelectContent>
              {activeAccounts.map(account => (
                <SelectItem
                  key={account.id}
                  value={account.id}
                  disabled={account.id === fromAccountId}
                >
                  {account.name} ({account.currency} ·{' '}
                  {formatCurrency(account.balance, account.currency)})
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {fieldErrors.toAccountId && (
            <p className="text-xs text-destructive">{fieldErrors.toAccountId}</p>
          )}
        </div>
      </div>

      {hasCurrencyMismatch && !fieldErrors.toAccountId && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-warning/40 bg-warning/10 px-3.5 py-2.5 text-xs text-warning"
        >
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          <span>
            Currency mismatch: <span className="font-semibold">{fromAccount?.name}</span> is in{' '}
            <span className="font-semibold">{fromAccount?.currency}</span>, while{' '}
            <span className="font-semibold">{toAccount?.name}</span> is in{' '}
            <span className="font-semibold">{toAccount?.currency}</span>. Pick two accounts with the
            same currency.
          </span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="transfer-amount">
            Amount{fromAccount ? ` (${fromAccount.currency})` : ''}
          </Label>
          <Input
            id="transfer-amount"
            type="text"
            inputMode="decimal"
            placeholder="0.00"
            value={amount}
            onChange={e => {
              setAmount(e.target.value);
              if (fieldErrors.amount) {
                setFieldErrors(prev => ({ ...prev, amount: undefined }));
              }
            }}
            disabled={isPending}
            aria-invalid={Boolean(fieldErrors.amount)}
          />
          {fieldErrors.amount && <p className="text-xs text-destructive">{fieldErrors.amount}</p>}
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="transfer-date">Date</Label>
          <Input
            id="transfer-date"
            type="date"
            value={date}
            onChange={e => {
              setDate(e.target.value);
              if (fieldErrors.date) {
                setFieldErrors(prev => ({ ...prev, date: undefined }));
              }
            }}
            disabled={isPending}
            aria-invalid={Boolean(fieldErrors.date)}
          />
          {fieldErrors.date && <p className="text-xs text-destructive">{fieldErrors.date}</p>}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="transfer-status">Status</Label>
          <Select
            value={status}
            onValueChange={val => {
              setStatus(val as TransactionStatus);
            }}
            disabled={isPending}
          >
            <SelectTrigger id="transfer-status">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="posted">Posted (updates balances)</SelectItem>
              <SelectItem value="pending">Pending (no balance change)</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="transfer-description">Description (optional)</Label>
          <Input
            id="transfer-description"
            type="text"
            placeholder="e.g. Monthly savings transfer"
            value={description}
            onChange={e => {
              setDescription(e.target.value);
              if (fieldErrors.description) {
                setFieldErrors(prev => ({ ...prev, description: undefined }));
              }
            }}
            disabled={isPending}
            maxLength={500}
            aria-invalid={Boolean(fieldErrors.description)}
          />
          {fieldErrors.description && (
            <p className="text-xs text-destructive">{fieldErrors.description}</p>
          )}
        </div>
      </div>

      <DialogFooter className="pt-1">
        <Button
          type="button"
          variant="outline"
          onClick={onClose}
          disabled={isPending}
          className="min-h-10"
        >
          Cancel
        </Button>
        <Button type="submit" disabled={isPending || hasCurrencyMismatch} className="min-h-10">
          {isPending ? (
            <>
              <Loader2 className="size-4 animate-spin" />
              <span>Transferring…</span>
            </>
          ) : (
            <span>Record transfer</span>
          )}
        </Button>
      </DialogFooter>
    </form>
  );
}

export function TransferFormDialog({ open, onOpenChange, accounts }: TransferFormDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        {open && (
          <TransferFormBody
            key="transfer-create"
            accounts={accounts}
            onClose={() => {
              onOpenChange(false);
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
