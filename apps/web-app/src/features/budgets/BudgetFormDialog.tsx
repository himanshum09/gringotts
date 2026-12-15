import { AlertCircle, Calendar, CalendarRange, Info, Loader2 } from 'lucide-react';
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
import { cn } from '@/lib/utils';
import { getTodayDateKey } from './budget.utils';
import type {
  BudgetPeriodType,
  BudgetProgressItem,
  CreateBudgetPayload,
  UpdateBudgetPayload,
} from './budgets.types';
import { useCreateBudget, useUpdateBudget } from './useBudgets';

const MONTH_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;
const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const POSITIVE_DECIMAL_REGEX = /^\d{1,16}(\.\d{1,2})?$/;
const CURRENCY_CODE_REGEX = /^[A-Za-z]{3}$/;

const COMMON_CURRENCIES = ['USD', 'INR', 'EUR', 'GBP', 'CAD', 'AUD', 'SGD', 'JPY'] as const;
const CUSTOM_CURRENCY_VALUE = '__custom__';

interface BudgetFormErrors {
  name?: string;
  month?: string;
  startDate?: string;
  endDate?: string;
  currency?: string;
  amount?: string;
}

export interface BudgetFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  budget: BudgetProgressItem | null;
  activeMonth: string;
  defaultCurrency: string;
  defaultPeriodType?: BudgetPeriodType;
  categories: CategoryTreeNode[];
}

function BudgetFormBody({
  budget,
  activeMonth,
  defaultCurrency,
  defaultPeriodType = 'monthly',
  categories,
  onClose,
}: {
  budget: BudgetProgressItem | null;
  activeMonth: string;
  defaultCurrency: string;
  defaultPeriodType?: BudgetPeriodType;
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

  const [periodType, setPeriodType] = useState<BudgetPeriodType>(
    budget?.periodType ?? defaultPeriodType,
  );
  const [name, setName] = useState<string>(budget?.name ?? '');
  const [month, setMonth] = useState<string>(budget?.month ?? activeMonth);
  const [startDate, setStartDate] = useState<string>(budget?.startDate ?? getTodayDateKey());
  const [endDate, setEndDate] = useState<string>(budget?.endDate ?? '');
  const [currencyChoice, setCurrencyChoice] = useState<string>(normalizedDefaultCurrency);
  const [customCurrency, setCustomCurrency] = useState<string>('');
  const [categoryId, setCategoryId] = useState<string | null>(budget?.categoryId ?? null);
  const [amount, setAmount] = useState<string>(budget?.limit ?? '');
  const [fieldErrors, setFieldErrors] = useState<BudgetFormErrors>({});

  const isCustom = periodType === 'custom';
  const isPending = createMutation.isPending || updateMutation.isPending;
  const activeError = isEditMode ? updateMutation.error : createMutation.error;

  const resolvedCurrency =
    currencyChoice === CUSTOM_CURRENCY_VALUE ? customCurrency.trim().toUpperCase() : currencyChoice;

  function validate(): BudgetFormErrors {
    const errors: BudgetFormErrors = {};
    const trimmedAmount = amount.trim();

    if (!isEditMode) {
      if (!CURRENCY_CODE_REGEX.test(resolvedCurrency)) {
        errors.currency = 'Enter a valid 3-letter ISO currency code (e.g. USD, INR, EUR).';
      }

      if (!isCustom) {
        const trimmedMonth = month.trim();
        if (!MONTH_PATTERN.test(trimmedMonth)) {
          errors.month = 'Enter a valid month in YYYY-MM format (e.g. 2026-12).';
        }
      }
    }

    if (isCustom) {
      const trimmedName = name.trim();
      if (!trimmedName) {
        errors.name = 'Event name is required.';
      } else if (trimmedName.length > 100) {
        errors.name = 'Event name must be 100 characters or fewer.';
      }

      const trimmedStart = startDate.trim();
      const trimmedEnd = endDate.trim();
      if (!ISO_DATE_PATTERN.test(trimmedStart)) {
        errors.startDate = 'Start date is required.';
      }
      if (!ISO_DATE_PATTERN.test(trimmedEnd)) {
        errors.endDate = 'End date is required.';
      } else if (ISO_DATE_PATTERN.test(trimmedStart) && trimmedEnd < trimmedStart) {
        errors.endDate = 'End date must be on or after the start date.';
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
      const payload: UpdateBudgetPayload = {};

      if (budget.periodType === 'custom') {
        const trimmedName = name.trim();
        const trimmedStart = startDate.trim();
        const trimmedEnd = endDate.trim();
        if (trimmedName !== (budget.name ?? '')) payload.name = trimmedName;
        if (trimmedStart !== (budget.startDate ?? '')) payload.startDate = trimmedStart;
        if (trimmedEnd !== (budget.endDate ?? '')) payload.endDate = trimmedEnd;
        if (trimmedAmount !== budget.limit) payload.amount = trimmedAmount;

        if (Object.keys(payload).length === 0) {
          onClose();
          return;
        }
      } else {
        payload.amount = trimmedAmount;
      }

      updateMutation.mutate(
        {
          id: budget.id,
          payload,
        },
        {
          onSuccess: () => {
            onClose();
          },
        },
      );
      return;
    }

    const payload: CreateBudgetPayload = isCustom
      ? {
          periodType: 'custom',
          name: name.trim(),
          startDate: startDate.trim(),
          endDate: endDate.trim(),
          currency: resolvedCurrency,
          categoryId,
          amount: trimmedAmount,
        }
      : {
          periodType: 'monthly',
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
    budget?.categoryId === null
      ? budget.periodType === 'custom'
        ? 'Overall Event Budget'
        : 'Overall Monthly Budget'
      : (budget?.categoryName ?? 'Category');

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
      <DialogHeader>
        <DialogTitle>
          {isEditMode
            ? isCustom
              ? 'Edit event budget'
              : 'Edit budget'
            : isCustom
              ? 'Create event budget'
              : 'Create budget'}
        </DialogTitle>
        <DialogDescription>
          {isEditMode
            ? isCustom
              ? 'Update the name, date window, or target amount for this event budget.'
              : 'Adjust the monthly spending target for this budget.'
            : isCustom
              ? 'Track spending for a multi-month event, trip, or project across a custom date range.'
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

      {!isEditMode && (
        <div
          role="radiogroup"
          aria-label="Budget period type"
          className="grid grid-cols-2 gap-1 rounded-xl border border-border bg-secondary/45 p-1"
        >
          <button
            type="button"
            role="radio"
            aria-checked={!isCustom}
            disabled={isPending}
            onClick={() => {
              setPeriodType('monthly');
              setFieldErrors({});
            }}
            className={cn(
              'flex min-h-10 items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors sm:text-sm',
              !isCustom
                ? 'bg-background text-foreground shadow-sm'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            <Calendar className="size-3.5 shrink-0" />
            <span>Monthly</span>
          </button>
          <button
            type="button"
            role="radio"
            aria-checked={isCustom}
            disabled={isPending}
            onClick={() => {
              setPeriodType('custom');
              setFieldErrors({});
            }}
            className={cn(
              'flex min-h-10 items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors sm:text-sm',
              isCustom
                ? 'bg-background text-foreground shadow-sm'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            <CalendarRange className="size-3.5 shrink-0" />
            <span>Event / Multi-Month</span>
          </button>
        </div>
      )}

      {isEditMode ? (
        <>
          <div className="flex flex-col gap-2 rounded-xl border border-border bg-secondary/45 px-3.5 py-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs text-muted-foreground">Scope</span>
              <span className="text-sm font-medium text-foreground">{editScopeLabel}</span>
            </div>
            {!isCustom && budget.month && (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs text-muted-foreground">Month</span>
                <span className="text-sm font-medium text-foreground">
                  {formatMonthLabel(budget.month)}
                </span>
              </div>
            )}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs text-muted-foreground">Currency</span>
              <Badge variant="secondary">{budget.currency}</Badge>
            </div>
            <p className="mt-1 flex items-start gap-1.5 text-[11px] text-text-muted">
              <Info className="mt-0.5 size-3.5 shrink-0" />
              <span>
                {isCustom
                  ? 'Currency and category scope are locked after creation. Delete and create a new event budget to change them.'
                  : 'Month, currency, and category are locked after creation. Delete and create a new budget to change them.'}
              </span>
            </p>
          </div>

          {isCustom && (
            <>
              <div className="flex flex-col gap-2">
                <Label htmlFor="budget-event-name">Event name</Label>
                <Input
                  id="budget-event-name"
                  type="text"
                  maxLength={100}
                  placeholder="e.g. Wedding, Goa Trip, Home Renovation"
                  value={name}
                  onChange={event => {
                    setName(event.target.value);
                    if (fieldErrors.name) {
                      setFieldErrors(prev => ({ ...prev, name: undefined }));
                    }
                  }}
                  aria-invalid={Boolean(fieldErrors.name)}
                  aria-describedby={fieldErrors.name ? 'budget-event-name-error' : undefined}
                  disabled={isPending}
                  className="min-h-10"
                />
                {fieldErrors.name && (
                  <p id="budget-event-name-error" className="text-xs text-destructive">
                    {fieldErrors.name}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="flex flex-col gap-2">
                  <Label htmlFor="budget-start-date">Start date</Label>
                  <Input
                    id="budget-start-date"
                    type="date"
                    value={startDate}
                    onChange={event => {
                      setStartDate(event.target.value);
                      if (fieldErrors.startDate || fieldErrors.endDate) {
                        setFieldErrors(prev => ({
                          ...prev,
                          startDate: undefined,
                          endDate: undefined,
                        }));
                      }
                    }}
                    aria-invalid={Boolean(fieldErrors.startDate)}
                    aria-describedby={fieldErrors.startDate ? 'budget-start-date-error' : undefined}
                    disabled={isPending}
                    className="min-h-10"
                  />
                  {fieldErrors.startDate && (
                    <p id="budget-start-date-error" className="text-xs text-destructive">
                      {fieldErrors.startDate}
                    </p>
                  )}
                </div>

                <div className="flex flex-col gap-2">
                  <Label htmlFor="budget-end-date">End date</Label>
                  <Input
                    id="budget-end-date"
                    type="date"
                    value={endDate}
                    min={startDate || undefined}
                    onChange={event => {
                      setEndDate(event.target.value);
                      if (fieldErrors.endDate) {
                        setFieldErrors(prev => ({ ...prev, endDate: undefined }));
                      }
                    }}
                    aria-invalid={Boolean(fieldErrors.endDate)}
                    aria-describedby={fieldErrors.endDate ? 'budget-end-date-error' : undefined}
                    disabled={isPending}
                    className="min-h-10"
                  />
                  {fieldErrors.endDate && (
                    <p id="budget-end-date-error" className="text-xs text-destructive">
                      {fieldErrors.endDate}
                    </p>
                  )}
                </div>
              </div>
            </>
          )}
        </>
      ) : (
        <>
          {isCustom ? (
            <>
              <div className="flex flex-col gap-2">
                <Label htmlFor="budget-event-name">Event name</Label>
                <Input
                  id="budget-event-name"
                  type="text"
                  maxLength={100}
                  placeholder="e.g. Wedding, Goa Trip, Home Renovation"
                  value={name}
                  onChange={event => {
                    setName(event.target.value);
                    if (fieldErrors.name) {
                      setFieldErrors(prev => ({ ...prev, name: undefined }));
                    }
                  }}
                  aria-invalid={Boolean(fieldErrors.name)}
                  aria-describedby={fieldErrors.name ? 'budget-event-name-error' : undefined}
                  disabled={isPending}
                  className="min-h-10"
                />
                {fieldErrors.name && (
                  <p id="budget-event-name-error" className="text-xs text-destructive">
                    {fieldErrors.name}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="flex flex-col gap-2">
                  <Label htmlFor="budget-start-date">Start date</Label>
                  <Input
                    id="budget-start-date"
                    type="date"
                    value={startDate}
                    onChange={event => {
                      setStartDate(event.target.value);
                      if (fieldErrors.startDate || fieldErrors.endDate) {
                        setFieldErrors(prev => ({
                          ...prev,
                          startDate: undefined,
                          endDate: undefined,
                        }));
                      }
                    }}
                    aria-invalid={Boolean(fieldErrors.startDate)}
                    aria-describedby={fieldErrors.startDate ? 'budget-start-date-error' : undefined}
                    disabled={isPending}
                    className="min-h-10"
                  />
                  {fieldErrors.startDate && (
                    <p id="budget-start-date-error" className="text-xs text-destructive">
                      {fieldErrors.startDate}
                    </p>
                  )}
                </div>

                <div className="flex flex-col gap-2">
                  <Label htmlFor="budget-end-date">End date</Label>
                  <Input
                    id="budget-end-date"
                    type="date"
                    value={endDate}
                    min={startDate || undefined}
                    onChange={event => {
                      setEndDate(event.target.value);
                      if (fieldErrors.endDate) {
                        setFieldErrors(prev => ({ ...prev, endDate: undefined }));
                      }
                    }}
                    aria-invalid={Boolean(fieldErrors.endDate)}
                    aria-describedby={fieldErrors.endDate ? 'budget-end-date-error' : undefined}
                    disabled={isPending}
                    className="min-h-10"
                  />
                  {fieldErrors.endDate && (
                    <p id="budget-end-date-error" className="text-xs text-destructive">
                      {fieldErrors.endDate}
                    </p>
                  )}
                </div>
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
            </>
          ) : (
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
          )}

          <div className="flex flex-col gap-2">
            <Label htmlFor="budget-category">Category scope</Label>
            <CategorySelect
              id="budget-category"
              categories={categories}
              value={categoryId}
              onChange={setCategoryId}
              emptyOptionLabel={
                isCustom
                  ? 'Overall event budget (all categories)'
                  : 'Overall monthly budget (all categories)'
              }
              disabled={isPending}
            />
            <p className="text-xs text-text-muted">
              {isCustom
                ? 'Choosing a parent category (e.g. Wedding) automatically includes spending from all its subcategories.'
                : 'Parent category budgets automatically roll up spending from all their subcategories.'}
            </p>
          </div>
        </>
      )}

      <div className="flex flex-col gap-2">
        <Label htmlFor="budget-amount">
          {isCustom ? 'Total budget' : 'Monthly target'} (
          {isEditMode ? budget.currency : resolvedCurrency || 'Currency'})
        </Label>
        <Input
          id="budget-amount"
          type="text"
          inputMode="decimal"
          placeholder={isCustom ? 'e.g. 500000.00' : 'e.g. 500.00'}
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
            <span>
              {isEditMode ? 'Save changes' : isCustom ? 'Create event budget' : 'Create budget'}
            </span>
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
  defaultPeriodType = 'monthly',
  categories,
}: BudgetFormDialogProps) {
  const formKey = `${budget?.id ?? 'create'}-${defaultPeriodType}-${activeMonth}-${defaultCurrency}-${open ? 'open' : 'closed'}`;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <BudgetFormBody
          key={formKey}
          budget={budget}
          activeMonth={activeMonth}
          defaultCurrency={defaultCurrency}
          defaultPeriodType={defaultPeriodType}
          categories={categories}
          onClose={() => {
            onOpenChange(false);
          }}
        />
      </DialogContent>
    </Dialog>
  );
}
