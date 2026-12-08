import { AlertCircle, Info, Loader2 } from 'lucide-react';
import { type SyntheticEvent, useMemo, useState } from 'react';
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
import type { CategoryTreeNode } from '@/features/categories/categories.types';
import { CategorySelect } from '@/features/categories/CategorySelect';
import { formatMonthLabel } from '@/features/transactions/transaction.utils';
import { ApiError } from '@/lib/api-client';
import type { BudgetProgressItem, CreateBudgetPayload } from './budgets.types';
import { useCreateBudget, useUpdateBudget } from './useBudgets';

const MONTH_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;
const POSITIVE_DECIMAL_REGEX = /^\d{1,16}(\.\d{1,2})?$/;
const CURRENCY_CODE_REGEX = /^[A-Za-z]{3}$/;

const COMMON_CURRENCIES = ['USD', 'INR', 'EUR', 'GBP', 'CAD', 'AUD', 'SGD', 'JPY'] as const;
const CUSTOM_CURRENCY_VALUE = '__custom__';

interface BudgetFormErrors {
  month?: string;
  currency?: string;
  amount?: string;
}

export interface BudgetFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  budget: BudgetProgressItem | null;
  activeMonth: string;
  defaultCurrency: string;
  categories: CategoryTreeNode[];
}

function BudgetFormBody({
  budget,
  activeMonth,
  defaultCurrency,
  categories,
  onClose,
}: {
  budget: BudgetProgressItem | null;
  activeMonth: string;
  defaultCurrency: string;
  categories: CategoryTreeNode[];
  onClose: () => void;
}) {
  const isEditMode = budget !== null;
  const createMutation = useCreateBudget();
  const updateMutation = useUpdateBudget();

  const normalizedDefaultCurrency = CURRENCY_CODE_REGEX.test(defaultCurrency.trim())
    ? defaultCurrency.trim().toUpperCase()
    : 'USD';

  const currencyOptions = useMemo(() => {
    const set = new Set<string>(COMMON_CURRENCIES);
    set.add(normalizedDefaultCurrency);
    return Array.from(set);
  }, [normalizedDefaultCurrency]);

  const [month, setMonth] = useState<string>(budget?.month ?? activeMonth);
  const [currencyChoice, setCurrencyChoice] = useState<string>(normalizedDefaultCurrency);
  const [customCurrency, setCustomCurrency] = useState<string>('');
  const [categoryId, setCategoryId] = useState<string | null>(budget?.categoryId ?? null);
  const [amount, setAmount] = useState<string>(budget?.limit ?? '');
  const [fieldErrors, setFieldErrors] = useState<BudgetFormErrors>({});

  const isPending = createMutation.isPending || updateMutation.isPending;
  const activeError = isEditMode ? updateMutation.error : createMutation.error;

  const resolvedCurrency =
    currencyChoice === CUSTOM_CURRENCY_VALUE ? customCurrency.trim().toUpperCase() : currencyChoice;

  function validate(): BudgetFormErrors {
    const errors: BudgetFormErrors = {};
    const trimmedAmount = amount.trim();

    if (!isEditMode) {
      const trimmedMonth = month.trim();
      if (!MONTH_PATTERN.test(trimmedMonth)) {
        errors.month = 'Enter a valid month in YYYY-MM format (e.g. 2026-12).';
      }

      if (!CURRENCY_CODE_REGEX.test(resolvedCurrency)) {
        errors.currency = 'Enter a valid 3-letter ISO currency code (e.g. USD, INR, EUR).';
      }
    }

    if (!trimmedAmount) {
      errors.amount = 'Budget amount is required.';
    } else if (!POSITIVE_DECIMAL_REGEX.test(trimmedAmount) || Number(trimmedAmount) <= 0) {
      errors.amount = 'Enter a positive amount greater than 0 (up to 2 decimal places).';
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

    if (isEditMode) {
      updateMutation.mutate(
        {
          id: budget.id,
          payload: { amount: trimmedAmount },
        },
        {
          onSuccess: () => {
            onClose();
          },
        },
      );
      return;
    }

    const payload: CreateBudgetPayload = {
      month: month.trim(),
      currency: resolvedCurrency,
      categoryId,
      amount: trimmedAmount,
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
        ? activeError.message || 'A budget already exists for this month, currency, and category.'
        : activeError.message
      : activeError
        ? 'Something went wrong while saving the budget. Please try again.'
        : null;

  const editScopeLabel =
    budget?.categoryId === null ? 'Overall Monthly Budget' : (budget?.categoryName ?? 'Category');

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
      <DialogHeader>
        <DialogTitle>{isEditMode ? 'Edit budget' : 'Create budget'}</DialogTitle>
        <DialogDescription>
          {isEditMode
            ? 'Adjust the monthly spending target for this budget.'
            : 'Set an overall monthly cap or a spending target for a specific category.'}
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

      {isEditMode ? (
        <div className="flex flex-col gap-2 rounded-xl border border-border bg-secondary/45 px-3.5 py-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs text-muted-foreground">Scope</span>
            <span className="text-sm font-medium text-foreground">{editScopeLabel}</span>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs text-muted-foreground">Month</span>
            <span className="text-sm font-medium text-foreground">
              {formatMonthLabel(budget.month)}
            </span>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs text-muted-foreground">Currency</span>
            <Badge variant="secondary">{budget.currency}</Badge>
          </div>
          <p className="mt-1 flex items-start gap-1.5 text-[11px] text-text-muted">
            <Info className="mt-0.5 size-3.5 shrink-0" />
            <span>
              Month, currency, and category are locked after creation. Delete and create a new
              budget to change them.
            </span>
          </p>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-2">
              <Label htmlFor="budget-month">Month</Label>
              <Input
                id="budget-month"
                type="month"
                value={month}
                onChange={event => {
                  setMonth(event.target.value);
                  if (fieldErrors.month) {
                    setFieldErrors(prev => ({ ...prev, month: undefined }));
                  }
                }}
                aria-invalid={Boolean(fieldErrors.month)}
                aria-describedby={fieldErrors.month ? 'budget-month-error' : undefined}
                disabled={isPending}
                className="min-h-10"
              />
              {fieldErrors.month && (
                <p id="budget-month-error" className="text-xs text-destructive">
                  {fieldErrors.month}
                </p>
              )}
            </div>

            <div className="flex flex-col gap-2">
              <Label htmlFor="budget-currency">Currency</Label>
              <Select
                value={currencyChoice}
                onValueChange={nextValue => {
                  setCurrencyChoice(nextValue);
                  if (fieldErrors.currency) {
                    setFieldErrors(prev => ({ ...prev, currency: undefined }));
                  }
                }}
                disabled={isPending}
              >
                <SelectTrigger
                  id="budget-currency"
                  aria-invalid={Boolean(fieldErrors.currency)}
                  aria-describedby={fieldErrors.currency ? 'budget-currency-error' : undefined}
                  className="min-h-10"
                >
                  <SelectValue placeholder="Select currency" />
                </SelectTrigger>
                <SelectContent>
                  {currencyOptions.map(code => (
                    <SelectItem key={code} value={code}>
                      {code}
                    </SelectItem>
                  ))}
                  <SelectItem value={CUSTOM_CURRENCY_VALUE}>Other (3-letter ISO)…</SelectItem>
                </SelectContent>
              </Select>
              {currencyChoice === CUSTOM_CURRENCY_VALUE && (
                <Input
                  id="budget-custom-currency"
                  type="text"
                  maxLength={3}
                  placeholder="e.g. CHF"
                  value={customCurrency}
                  onChange={event => {
                    setCustomCurrency(event.target.value.toUpperCase());
                    if (fieldErrors.currency) {
                      setFieldErrors(prev => ({ ...prev, currency: undefined }));
                    }
                  }}
                  aria-label="Custom 3-letter currency code"
                  aria-invalid={Boolean(fieldErrors.currency)}
                  disabled={isPending}
                  className="min-h-10 uppercase"
                />
              )}
              {fieldErrors.currency && (
                <p id="budget-currency-error" className="text-xs text-destructive">
                  {fieldErrors.currency}
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="budget-category">Category scope</Label>
            <CategorySelect
              id="budget-category"
              categories={categories}
              value={categoryId}
              onChange={setCategoryId}
              emptyOptionLabel="Overall monthly budget (all categories)"
              disabled={isPending}
            />
            <p className="text-xs text-text-muted">
              Parent category budgets automatically roll up spending from all their subcategories.
            </p>
          </div>
        </>
      )}

      <div className="flex flex-col gap-2">
        <Label htmlFor="budget-amount">
          Monthly target ({isEditMode ? budget.currency : resolvedCurrency || 'Currency'})
        </Label>
        <Input
          id="budget-amount"
          type="text"
          inputMode="decimal"
          placeholder="e.g. 500.00"
          value={amount}
          onChange={event => {
            setAmount(event.target.value);
            if (fieldErrors.amount) {
              setFieldErrors(prev => ({ ...prev, amount: undefined }));
            }
          }}
          aria-invalid={Boolean(fieldErrors.amount)}
          aria-describedby={fieldErrors.amount ? 'budget-amount-error' : undefined}
          disabled={isPending}
          className="min-h-10 tabular-nums"
        />
        {fieldErrors.amount && (
          <p id="budget-amount-error" className="text-xs text-destructive">
            {fieldErrors.amount}
          </p>
        )}
      </div>

      <DialogFooter className="pt-2">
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
              <span>{isEditMode ? 'Saving…' : 'Creating…'}</span>
            </>
          ) : (
            <span>{isEditMode ? 'Save changes' : 'Create budget'}</span>
          )}
        </Button>
      </DialogFooter>
    </form>
  );
}

export function BudgetFormDialog({
  open,
  onOpenChange,
  budget,
  activeMonth,
  defaultCurrency,
  categories,
}: BudgetFormDialogProps) {
  const formKey = `${budget?.id ?? 'create'}-${activeMonth}-${defaultCurrency}-${open ? 'open' : 'closed'}`;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <BudgetFormBody
          key={formKey}
          budget={budget}
          activeMonth={activeMonth}
          defaultCurrency={defaultCurrency}
          categories={categories}
          onClose={() => {
            onOpenChange(false);
          }}
        />
      </DialogContent>
    </Dialog>
  );
}
