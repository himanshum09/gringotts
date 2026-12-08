import { AlertCircle, ArrowLeftRight, Info, Loader2 } from 'lucide-react';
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
import type { CategoryTreeNode } from '@/features/categories/categories.types';
import { CategorySelect } from '@/features/categories/CategorySelect';
import { ApiError } from '@/lib/api-client';
import { formatCurrency } from '@/lib/format';
import { cn } from '@/lib/utils';
import type {
  CreateTransactionPayload,
  Transaction,
  TransactionStatus,
  TransactionType,
  UpdateTransactionPayload,
} from './transactions.types';
import { useCreateTransaction, useUpdateTransaction } from './useTransactions';

const POSITIVE_DECIMAL_REGEX = /^\d{1,16}(\.\d{1,2})?$/;
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

function getTodayDateString(): string {
  const now = new Date();
  const year = String(now.getFullYear());
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function normalizeOptionalString(value: string): string | null {
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

interface TransactionFormErrors {
  financialAccountId?: string;
  amount?: string;
  date?: string;
  payee?: string;
  description?: string;
  note?: string;
}

export interface TransactionFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  transaction: Transaction | null;
  accounts: FinancialAccount[];
  categories: CategoryTreeNode[];
  defaultAccountId?: string;
}

function TransactionFormBody({
  transaction,
  accounts,
  categories,
  defaultAccountId,
  onClose,
}: {
  transaction: Transaction | null;
  accounts: FinancialAccount[];
  categories: CategoryTreeNode[];
  defaultAccountId?: string;
  onClose: () => void;
}) {
  const isEditMode = transaction !== null;
  const isTransfer = transaction?.transferTransactionId !== null && isEditMode;

  const createMutation = useCreateTransaction();
  const updateMutation = useUpdateTransaction();

  const selectableAccounts = useMemo(() => {
    const active = accounts.filter(account => account.isActive);
    if (transaction && !active.some(account => account.id === transaction.financialAccountId)) {
      const archivedOwner = accounts.find(account => account.id === transaction.financialAccountId);
      if (archivedOwner) {
        return [archivedOwner, ...active];
      }
    }
    return active;
  }, [accounts, transaction]);

  const initialAccountId =
    transaction?.financialAccountId ??
    (defaultAccountId && selectableAccounts.some(a => a.id === defaultAccountId)
      ? defaultAccountId
      : (selectableAccounts[0]?.id ?? ''));

  const [financialAccountId, setFinancialAccountId] = useState<string>(initialAccountId);
  const [type, setType] = useState<TransactionType>(transaction?.type ?? 'debit');
  const [amount, setAmount] = useState<string>(transaction?.amount ?? '');
  const [date, setDate] = useState<string>(transaction?.date ?? getTodayDateString());
  const [status, setStatus] = useState<TransactionStatus>(transaction?.status ?? 'posted');
  const [categoryId, setCategoryId] = useState<string | null>(transaction?.categoryId ?? null);
  const [payee, setPayee] = useState<string>(transaction?.payee ?? '');
  const [description, setDescription] = useState<string>(transaction?.description ?? '');
  const [note, setNote] = useState<string>(transaction?.note ?? '');
  const [fieldErrors, setFieldErrors] = useState<TransactionFormErrors>({});

  const selectedAccount = selectableAccounts.find(a => a.id === financialAccountId);
  const isPending = createMutation.isPending || updateMutation.isPending;
  const activeError = isEditMode ? updateMutation.error : createMutation.error;

  function validate(): TransactionFormErrors {
    const errors: TransactionFormErrors = {};

    if (!financialAccountId) {
      errors.financialAccountId = 'Select an account.';
    }

    const trimmedAmount = amount.trim();
    if (!trimmedAmount) {
      errors.amount = 'Amount is required.';
    } else if (!POSITIVE_DECIMAL_REGEX.test(trimmedAmount)) {
      errors.amount = 'Enter a positive amount with up to 2 decimal places (e.g. 42.50).';
    } else if (Number(trimmedAmount) <= 0) {
      errors.amount = 'Amount must be greater than 0.';
    }

    const trimmedDate = date.trim();
    if (!trimmedDate || !DATE_REGEX.test(trimmedDate)) {
      errors.date = 'Choose a valid date (YYYY-MM-DD).';
    }

    if (payee.trim().length > 200) {
      errors.payee = 'Payee must be at most 200 characters.';
    }

    if (description.trim().length > 500) {
      errors.description = 'Description must be at most 500 characters.';
    }

    if (note.trim().length > 1000) {
      errors.note = 'Note must be at most 1000 characters.';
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

    const trimmedAmount = amount.trim();
    const trimmedDate = date.trim();
    const normalizedPayee = normalizeOptionalString(payee);
    const normalizedDescription = normalizeOptionalString(description);
    const normalizedNote = normalizeOptionalString(note);

    if (isEditMode) {
      const payload: UpdateTransactionPayload = {};

      if (!isTransfer && financialAccountId !== transaction.financialAccountId) {
        payload.financialAccountId = financialAccountId;
      }

      if (!isTransfer && type !== transaction.type) {
        payload.type = type;
      }

      if (trimmedAmount !== transaction.amount) {
        payload.amount = trimmedAmount;
      }

      if (trimmedDate !== transaction.date) {
        payload.date = trimmedDate;
      }

      if (status !== transaction.status) {
        payload.status = status;
      }

      if (categoryId !== transaction.categoryId) {
        payload.categoryId = categoryId;
      }

      if (normalizedPayee !== transaction.payee) {
        payload.payee = normalizedPayee;
      }

      if (normalizedDescription !== transaction.description) {
        payload.description = normalizedDescription;
      }

      if (normalizedNote !== transaction.note) {
        payload.note = normalizedNote;
      }

      if (Object.keys(payload).length === 0) {
        onClose();
        return;
      }

      updateMutation.mutate(
        { id: transaction.id, payload },
        {
          onSuccess: () => {
            onClose();
          },
        },
      );
      return;
    }

    const payload: CreateTransactionPayload = {
      financialAccountId,
      type,
      amount: trimmedAmount,
      date: trimmedDate,
      status,
      categoryId,
      payee: normalizedPayee,
      description: normalizedDescription,
      note: normalizedNote,
    };

    createMutation.mutate(payload, {
      onSuccess: () => {
        onClose();
      },
    });
  }

  const serverError =
    activeError instanceof ApiError
      ? activeError.message
      : activeError
        ? 'Could not save this transaction right now. Please try again.'
        : null;

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
      <DialogHeader>
        <DialogTitle>
          {isEditMode ? (isTransfer ? 'Edit transfer' : 'Edit transaction') : 'Add transaction'}
        </DialogTitle>
        <DialogDescription>
          {isEditMode
            ? 'Update transaction details. Posted changes automatically recalculate account balances.'
            : 'Record an expense or income transaction on one of your active accounts.'}
        </DialogDescription>
      </DialogHeader>

      {isTransfer && (
        <div className="flex items-start gap-2.5 rounded-xl border border-primary/30 bg-primary/10 px-3.5 py-2.5 text-xs text-foreground">
          <ArrowLeftRight className="mt-0.5 size-4 shrink-0 text-primary" />
          <p className="min-w-0">
            This is a linked own-account transfer. Editing amount, date, status, category, or
            details automatically <span className="font-semibold">syncs both legs</span>. To change
            accounts or direction, delete and recreate the transfer.
          </p>
        </div>
      )}

      {serverError && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-destructive/40 bg-destructive/10 px-3.5 py-3 text-sm text-destructive"
        >
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          <span className="min-w-0 break-words">{serverError}</span>
        </div>
      )}

      <div className="flex flex-col gap-1.5">
        <Label>Type</Label>
        <div
          role="radiogroup"
          aria-label="Transaction type"
          className="grid grid-cols-2 gap-2 rounded-xl border border-border bg-secondary/40 p-1"
        >
          <button
            type="button"
            role="radio"
            aria-checked={type === 'debit'}
            disabled={isPending || isTransfer}
            onClick={() => {
              setType('debit');
            }}
            className={cn(
              'min-h-10 rounded-lg px-3 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-60',
              type === 'debit'
                ? 'bg-negative/20 text-negative ring-1 ring-negative/40'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            Expense
          </button>
          <button
            type="button"
            role="radio"
            aria-checked={type === 'credit'}
            disabled={isPending || isTransfer}
            onClick={() => {
              setType('credit');
            }}
            className={cn(
              'min-h-10 rounded-lg px-3 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-60',
              type === 'credit'
                ? 'bg-positive/20 text-positive ring-1 ring-positive/40'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            Income
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="txn-account">Account</Label>
          <Select
            value={financialAccountId}
            onValueChange={val => {
              setFinancialAccountId(val);
              if (fieldErrors.financialAccountId) {
                setFieldErrors(prev => ({ ...prev, financialAccountId: undefined }));
              }
            }}
            disabled={isPending || isTransfer}
          >
            <SelectTrigger id="txn-account" aria-invalid={Boolean(fieldErrors.financialAccountId)}>
              <SelectValue placeholder="Select an account" />
            </SelectTrigger>
            <SelectContent>
              {selectableAccounts.map(account => (
                <SelectItem key={account.id} value={account.id}>
                  {account.name} ({account.currency} ·{' '}
                  {formatCurrency(account.balance, account.currency)})
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {fieldErrors.financialAccountId && (
            <p className="text-xs text-destructive">{fieldErrors.financialAccountId}</p>
          )}
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="txn-amount">
            Amount{selectedAccount ? ` (${selectedAccount.currency})` : ''}
          </Label>
          <Input
            id="txn-amount"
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
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="txn-date">Date</Label>
          <Input
            id="txn-date"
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

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="txn-status">Status</Label>
          <Select
            value={status}
            onValueChange={val => {
              setStatus(val as TransactionStatus);
            }}
            disabled={isPending}
          >
            <SelectTrigger id="txn-status">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="posted">Posted (updates balance)</SelectItem>
              <SelectItem value="pending">Pending (no balance change)</SelectItem>
              {status === 'cancelled' && <SelectItem value="cancelled">Cancelled</SelectItem>}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="txn-category">Category</Label>
        <CategorySelect
          id="txn-category"
          categories={categories}
          value={categoryId}
          onChange={setCategoryId}
          emptyOptionLabel="Uncategorized"
          disabled={isPending}
        />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="txn-payee">Payee (optional)</Label>
          <Input
            id="txn-payee"
            type="text"
            placeholder="e.g. Trader Joe's, Acme Corp"
            value={payee}
            onChange={e => {
              setPayee(e.target.value);
              if (fieldErrors.payee) {
                setFieldErrors(prev => ({ ...prev, payee: undefined }));
              }
            }}
            disabled={isPending}
            maxLength={200}
            aria-invalid={Boolean(fieldErrors.payee)}
          />
          {fieldErrors.payee && <p className="text-xs text-destructive">{fieldErrors.payee}</p>}
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="txn-description">Description (optional)</Label>
          <Input
            id="txn-description"
            type="text"
            placeholder="e.g. Weekly groceries"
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

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="txn-note">Note (optional)</Label>
        <Input
          id="txn-note"
          type="text"
          placeholder="Any extra context or memo"
          value={note}
          onChange={e => {
            setNote(e.target.value);
            if (fieldErrors.note) {
              setFieldErrors(prev => ({ ...prev, note: undefined }));
            }
          }}
          disabled={isPending}
          maxLength={1000}
          aria-invalid={Boolean(fieldErrors.note)}
        />
        {fieldErrors.note && <p className="text-xs text-destructive">{fieldErrors.note}</p>}
      </div>

      {status === 'pending' && (
        <div className="flex items-start gap-2 rounded-xl border border-border bg-secondary/45 px-3 py-2 text-xs text-muted-foreground">
          <Info className="mt-0.5 size-3.5 shrink-0 text-primary" />
          <span>
            Pending transactions appear in your ledger but do not change account balances or monthly
            spending totals until marked Posted.
          </span>
        </div>
      )}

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
        <Button type="submit" disabled={isPending} className="min-h-10">
          {isPending ? (
            <>
              <Loader2 className="size-4 animate-spin" />
              <span>{isEditMode ? 'Saving…' : 'Adding…'}</span>
            </>
          ) : (
            <span>{isEditMode ? 'Save changes' : 'Add transaction'}</span>
          )}
        </Button>
      </DialogFooter>
    </form>
  );
}

export function TransactionFormDialog({
  open,
  onOpenChange,
  transaction,
  accounts,
  categories,
  defaultAccountId,
}: TransactionFormDialogProps) {
  const formKey = open ? (transaction?.id ?? 'create') : 'closed';

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        {open && (
          <TransactionFormBody
            key={formKey}
            transaction={transaction}
            accounts={accounts}
            categories={categories}
            defaultAccountId={defaultAccountId}
            onClose={() => {
              onOpenChange(false);
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
