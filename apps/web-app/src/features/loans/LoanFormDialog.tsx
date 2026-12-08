import { AlertCircle, ArrowRight, Info, Landmark, Loader2 } from 'lucide-react';
import { type SyntheticEvent, useState } from 'react';
import { Link } from 'react-router';
import { Badge } from '@/components/ui/badge';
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
import { getTodayCalendarDate, isValidCalendarDate } from './loan.utils';
import type { CreateLoanPayload, LoanItem, UpdateLoanPayload } from './loans.types';
import { useCreateLoan, useUpdateLoan } from './useLoans';

const POSITIVE_DECIMAL_REGEX = /^\d{1,16}(\.\d{1,2})?$/;
const INTEREST_RATE_REGEX = /^\d{1,3}(\.\d{1,2})?$/;
const POSITIVE_INT_REGEX = /^\d+$/;

interface LoanFormErrors {
  financialAccountId?: string;
  principalAmount?: string;
  interestRate?: string;
  emiAmount?: string;
  tenureMonths?: string;
  startDate?: string;
  nextDueDate?: string;
}

export interface LoanFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  loan: LoanItem | null;
  availableLoanAccounts: FinancialAccount[];
  preselectedAccountId?: string | null;
}

function normalizeDecimalForCompare(value: string): string {
  const num = Number(value.trim());
  return Number.isFinite(num) ? num.toFixed(2) : value.trim();
}

function LoanFormBody({
  loan,
  availableLoanAccounts,
  preselectedAccountId,
  onClose,
}: {
  loan: LoanItem | null;
  availableLoanAccounts: FinancialAccount[];
  preselectedAccountId?: string | null;
  onClose: () => void;
}) {
  const isEditMode = loan !== null;
  const createMutation = useCreateLoan();
  const updateMutation = useUpdateLoan();

  const defaultAccountId =
    preselectedAccountId && availableLoanAccounts.some(acc => acc.id === preselectedAccountId)
      ? preselectedAccountId
      : (availableLoanAccounts[0]?.id ?? '');

  const today = getTodayCalendarDate();

  const [financialAccountId, setFinancialAccountId] = useState<string>(
    loan?.financialAccountId ?? defaultAccountId,
  );
  const [principalAmount, setPrincipalAmount] = useState<string>(loan?.principalAmount ?? '');
  const [interestRate, setInterestRate] = useState<string>(loan?.interestRate ?? '');
  const [emiAmount, setEmiAmount] = useState<string>(loan?.emiAmount ?? '');
  const [tenureMonths, setTenureMonths] = useState<string>(loan ? String(loan.tenureMonths) : '');
  const [startDate, setStartDate] = useState<string>(loan?.startDate ?? today);
  const [nextDueDate, setNextDueDate] = useState<string>(loan?.nextDueDate ?? today);
  const [fieldErrors, setFieldErrors] = useState<LoanFormErrors>({});

  const isPending = createMutation.isPending || updateMutation.isPending;
  const activeError = isEditMode ? updateMutation.error : createMutation.error;

  const selectedAccount = availableLoanAccounts.find(acc => acc.id === financialAccountId);
  const activeCurrency = isEditMode ? loan.currency : (selectedAccount?.currency ?? '');

  const hasNoAvailableAccounts = !isEditMode && availableLoanAccounts.length === 0;

  function clearError(field: keyof LoanFormErrors) {
    if (fieldErrors[field]) {
      setFieldErrors(prev => ({ ...prev, [field]: undefined }));
    }
  }

  function validate(): LoanFormErrors {
    const errors: LoanFormErrors = {};

    if (!isEditMode && !financialAccountId) {
      errors.financialAccountId = 'Select a loan account to attach details to.';
    }

    const trimmedPrincipal = principalAmount.trim();
    if (!trimmedPrincipal) {
      errors.principalAmount = 'Principal amount is required.';
    } else if (!POSITIVE_DECIMAL_REGEX.test(trimmedPrincipal) || Number(trimmedPrincipal) <= 0) {
      errors.principalAmount = 'Enter a positive amount greater than 0 (up to 2 decimal places).';
    }

    const trimmedRate = interestRate.trim();
    if (!trimmedRate) {
      errors.interestRate = 'Interest rate is required.';
    } else if (
      !INTEREST_RATE_REGEX.test(trimmedRate) ||
      Number(trimmedRate) < 0 ||
      Number(trimmedRate) > 100
    ) {
      errors.interestRate = 'Enter a rate between 0 and 100 (up to 2 decimal places).';
    }

    const trimmedEmi = emiAmount.trim();
    if (!trimmedEmi) {
      errors.emiAmount = 'Monthly EMI amount is required.';
    } else if (!POSITIVE_DECIMAL_REGEX.test(trimmedEmi) || Number(trimmedEmi) <= 0) {
      errors.emiAmount = 'Enter a positive EMI greater than 0 (up to 2 decimal places).';
    }

    const trimmedTenure = tenureMonths.trim();
    const parsedTenure = Number.parseInt(trimmedTenure, 10);
    if (!trimmedTenure) {
      errors.tenureMonths = 'Loan tenure in months is required.';
    } else if (
      !POSITIVE_INT_REGEX.test(trimmedTenure) ||
      !Number.isInteger(parsedTenure) ||
      parsedTenure <= 0
    ) {
      errors.tenureMonths = 'Enter a whole number of months greater than 0.';
    }

    const trimmedStart = startDate.trim();
    if (!isValidCalendarDate(trimmedStart)) {
      errors.startDate = 'Enter a valid start date (YYYY-MM-DD).';
    }

    const trimmedDue = nextDueDate.trim();
    if (!isValidCalendarDate(trimmedDue)) {
      errors.nextDueDate = 'Enter a valid next due date (YYYY-MM-DD).';
    } else if (isValidCalendarDate(trimmedStart) && trimmedDue < trimmedStart) {
      errors.nextDueDate = 'Next due date must be on or after the start date.';
    }

    return errors;
  }

  function handleSubmit(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    if (hasNoAvailableAccounts) return;

    const errors = validate();
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      return;
    }

    const trimmedPrincipal = principalAmount.trim();
    const trimmedRate = interestRate.trim();
    const trimmedEmi = emiAmount.trim();
    const parsedTenure = Number.parseInt(tenureMonths.trim(), 10);
    const trimmedStart = startDate.trim();
    const trimmedDue = nextDueDate.trim();

    if (isEditMode) {
      const payload: UpdateLoanPayload = {};

      if (
        normalizeDecimalForCompare(trimmedPrincipal) !==
        normalizeDecimalForCompare(loan.principalAmount)
      ) {
        payload.principalAmount = trimmedPrincipal;
      }
      if (
        normalizeDecimalForCompare(trimmedRate) !== normalizeDecimalForCompare(loan.interestRate)
      ) {
        payload.interestRate = trimmedRate;
      }
      if (normalizeDecimalForCompare(trimmedEmi) !== normalizeDecimalForCompare(loan.emiAmount)) {
        payload.emiAmount = trimmedEmi;
      }
      if (parsedTenure !== loan.tenureMonths) {
        payload.tenureMonths = parsedTenure;
      }
      if (trimmedStart !== loan.startDate) {
        payload.startDate = trimmedStart;
      }
      if (trimmedDue !== loan.nextDueDate) {
        payload.nextDueDate = trimmedDue;
      }

      if (Object.keys(payload).length === 0) {
        onClose();
        return;
      }

      updateMutation.mutate(
        { id: loan.id, payload },
        {
          onSuccess: () => {
            onClose();
          },
        },
      );
      return;
    }

    const payload: CreateLoanPayload = {
      financialAccountId,
      principalAmount: trimmedPrincipal,
      interestRate: trimmedRate,
      emiAmount: trimmedEmi,
      tenureMonths: parsedTenure,
      startDate: trimmedStart,
      nextDueDate: trimmedDue,
    };

    createMutation.mutate(payload, {
      onSuccess: () => {
        onClose();
      },
    });
  }

  const serverError =
    activeError instanceof ApiError
      ? activeError.status === 409
        ? activeError.message || 'Loan details are already attached to this financial account.'
        : activeError.message
      : activeError
        ? 'Something went wrong while saving loan details. Please try again.'
        : null;

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
      <DialogHeader>
        <DialogTitle>{isEditMode ? 'Edit loan details' : 'Add loan details'}</DialogTitle>
        <DialogDescription>
          {isEditMode
            ? 'Update principal, interest rate, monthly EMI, tenure, or due date for this loan.'
            : 'Attach EMI schedule and repayment terms to an active Loan account.'}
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

      {hasNoAvailableAccounts ? (
        <div className="flex flex-col gap-3 rounded-xl border border-border bg-secondary/45 px-4 py-4">
          <div className="flex items-start gap-2.5">
            <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/15 text-primary">
              <Landmark className="size-4" />
            </div>
            <div className="min-w-0 space-y-1">
              <p className="text-sm font-medium text-foreground">No unlinked loan accounts found</p>
              <p className="text-xs text-muted-foreground">
                Loan details attach 1:1 to an active financial account of type{' '}
                <span className="font-medium text-foreground">Loan</span>. Create a new Loan account
                on the Accounts page first, then return here to add its EMI terms.
              </p>
            </div>
          </div>
          <div className="flex justify-end">
            <Button asChild size="sm" className="min-h-9">
              <Link to="/accounts" onClick={onClose}>
                <span>Go to Accounts</span>
                <ArrowRight className="size-3.5" />
              </Link>
            </Button>
          </div>
        </div>
      ) : (
        <>
          {isEditMode ? (
            <div className="flex flex-col gap-2 rounded-xl border border-border bg-secondary/45 px-3.5 py-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs text-muted-foreground">Linked account</span>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-sm font-medium text-foreground">{loan.accountName}</span>
                  <Badge variant="secondary">{loan.currency}</Badge>
                </div>
              </div>
              {loan.institution && (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs text-muted-foreground">Institution</span>
                  <span className="text-sm text-foreground">{loan.institution}</span>
                </div>
              )}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs text-muted-foreground">Current outstanding</span>
                <span className="text-sm font-medium text-foreground tabular-nums">
                  {formatCurrency(loan.outstandingBalance, loan.currency)}
                </span>
              </div>
              <p className="mt-1 flex items-start gap-1.5 text-[11px] text-text-muted">
                <Info className="mt-0.5 size-3.5 shrink-0" />
                <span>
                  The linked loan account cannot be changed after attachment. Remove and re-attach
                  to link a different account.
                </span>
              </p>
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              <Label htmlFor="loan-account">Loan account</Label>
              <Select
                value={financialAccountId}
                onValueChange={nextValue => {
                  setFinancialAccountId(nextValue);
                  clearError('financialAccountId');
                }}
                disabled={isPending}
              >
                <SelectTrigger
                  id="loan-account"
                  aria-invalid={Boolean(fieldErrors.financialAccountId)}
                  aria-describedby={
                    fieldErrors.financialAccountId ? 'loan-account-error' : undefined
                  }
                  className="min-h-10"
                >
                  <SelectValue placeholder="Select a loan account" />
                </SelectTrigger>
                <SelectContent>
                  {availableLoanAccounts.map(account => (
                    <SelectItem key={account.id} value={account.id}>
                      {account.name} ({account.currency}
                      {account.institutionName ? ` · ${account.institutionName}` : ''})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {fieldErrors.financialAccountId && (
                <p id="loan-account-error" className="text-xs text-destructive">
                  {fieldErrors.financialAccountId}
                </p>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-2">
              <Label htmlFor="loan-principal">
                Principal amount{activeCurrency ? ` (${activeCurrency})` : ''}
              </Label>
              <Input
                id="loan-principal"
                type="text"
                inputMode="decimal"
                placeholder="e.g. 25000.00"
                value={principalAmount}
                onChange={event => {
                  setPrincipalAmount(event.target.value);
                  clearError('principalAmount');
                }}
                aria-invalid={Boolean(fieldErrors.principalAmount)}
                aria-describedby={fieldErrors.principalAmount ? 'loan-principal-error' : undefined}
                disabled={isPending}
                className="min-h-10 tabular-nums"
              />
              {fieldErrors.principalAmount && (
                <p id="loan-principal-error" className="text-xs text-destructive">
                  {fieldErrors.principalAmount}
                </p>
              )}
            </div>

            <div className="flex flex-col gap-2">
              <Label htmlFor="loan-emi">
                Monthly EMI{activeCurrency ? ` (${activeCurrency})` : ''}
              </Label>
              <Input
                id="loan-emi"
                type="text"
                inputMode="decimal"
                placeholder="e.g. 520.00"
                value={emiAmount}
                onChange={event => {
                  setEmiAmount(event.target.value);
                  clearError('emiAmount');
                }}
                aria-invalid={Boolean(fieldErrors.emiAmount)}
                aria-describedby={fieldErrors.emiAmount ? 'loan-emi-error' : undefined}
                disabled={isPending}
                className="min-h-10 tabular-nums"
              />
              {fieldErrors.emiAmount && (
                <p id="loan-emi-error" className="text-xs text-destructive">
                  {fieldErrors.emiAmount}
                </p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-2">
              <Label htmlFor="loan-interest-rate">Interest rate (% p.a.)</Label>
              <Input
                id="loan-interest-rate"
                type="text"
                inputMode="decimal"
                placeholder="e.g. 8.50"
                value={interestRate}
                onChange={event => {
                  setInterestRate(event.target.value);
                  clearError('interestRate');
                }}
                aria-invalid={Boolean(fieldErrors.interestRate)}
                aria-describedby={fieldErrors.interestRate ? 'loan-interest-rate-error' : undefined}
                disabled={isPending}
                className="min-h-10 tabular-nums"
              />
              {fieldErrors.interestRate && (
                <p id="loan-interest-rate-error" className="text-xs text-destructive">
                  {fieldErrors.interestRate}
                </p>
              )}
            </div>

            <div className="flex flex-col gap-2">
              <Label htmlFor="loan-tenure">Tenure (months)</Label>
              <Input
                id="loan-tenure"
                type="text"
                inputMode="numeric"
                placeholder="e.g. 60"
                value={tenureMonths}
                onChange={event => {
                  setTenureMonths(event.target.value);
                  clearError('tenureMonths');
                }}
                aria-invalid={Boolean(fieldErrors.tenureMonths)}
                aria-describedby={fieldErrors.tenureMonths ? 'loan-tenure-error' : undefined}
                disabled={isPending}
                className="min-h-10 tabular-nums"
              />
              {fieldErrors.tenureMonths && (
                <p id="loan-tenure-error" className="text-xs text-destructive">
                  {fieldErrors.tenureMonths}
                </p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-2">
              <Label htmlFor="loan-start-date">Start date</Label>
              <Input
                id="loan-start-date"
                type="date"
                value={startDate}
                onChange={event => {
                  setStartDate(event.target.value);
                  clearError('startDate');
                  clearError('nextDueDate');
                }}
                aria-invalid={Boolean(fieldErrors.startDate)}
                aria-describedby={fieldErrors.startDate ? 'loan-start-date-error' : undefined}
                disabled={isPending}
                className="min-h-10"
              />
              {fieldErrors.startDate && (
                <p id="loan-start-date-error" className="text-xs text-destructive">
                  {fieldErrors.startDate}
                </p>
              )}
            </div>

            <div className="flex flex-col gap-2">
              <Label htmlFor="loan-next-due-date">Next EMI due date</Label>
              <Input
                id="loan-next-due-date"
                type="date"
                value={nextDueDate}
                onChange={event => {
                  setNextDueDate(event.target.value);
                  clearError('nextDueDate');
                }}
                aria-invalid={Boolean(fieldErrors.nextDueDate)}
                aria-describedby={fieldErrors.nextDueDate ? 'loan-next-due-date-error' : undefined}
                disabled={isPending}
                className="min-h-10"
              />
              {fieldErrors.nextDueDate && (
                <p id="loan-next-due-date-error" className="text-xs text-destructive">
                  {fieldErrors.nextDueDate}
                </p>
              )}
            </div>
          </div>
        </>
      )}

      <DialogFooter className="pt-2">
        <Button
          type="button"
          variant="outline"
          onClick={onClose}
          disabled={isPending}
          className="min-h-10"
        >
          {hasNoAvailableAccounts ? 'Close' : 'Cancel'}
        </Button>
        {!hasNoAvailableAccounts && (
          <Button type="submit" disabled={isPending} className="min-h-10">
            {isPending ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                <span>{isEditMode ? 'Saving…' : 'Attaching…'}</span>
              </>
            ) : (
              <span>{isEditMode ? 'Save changes' : 'Attach loan details'}</span>
            )}
          </Button>
        )}
      </DialogFooter>
    </form>
  );
}

export function LoanFormDialog({
  open,
  onOpenChange,
  loan,
  availableLoanAccounts,
  preselectedAccountId,
}: LoanFormDialogProps) {
  const formKey = `${loan?.id ?? 'create'}-${preselectedAccountId ?? 'default'}-${open ? 'open' : 'closed'}`;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <LoanFormBody
          key={formKey}
          loan={loan}
          availableLoanAccounts={availableLoanAccounts}
          preselectedAccountId={preselectedAccountId}
          onClose={() => {
            onOpenChange(false);
          }}
        />
      </DialogContent>
    </Dialog>
  );
}
