import { AlertCircle, Info, Loader2 } from 'lucide-react';
import { type SyntheticEvent, useState } from 'react';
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
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { ApiError } from '@/lib/api-client';
import { formatCurrency } from '@/lib/format';
import {
  ACCOUNT_TYPE_META,
  type AccountType,
  type CreateAccountPayload,
  type FinancialAccount,
  type UpdateAccountPayload,
} from './accounts.types';
import { useCreateAccount, useUpdateAccount } from './useAccounts';

const SIGNED_DECIMAL_REGEX = /^-?\d{1,16}(\.\d{1,2})?$/;
const POSITIVE_DECIMAL_REGEX = /^\d{1,16}(\.\d{1,2})?$/;
const CURRENCY_CODE_REGEX = /^[A-Za-z]{3}$/;

const COMMON_CURRENCIES = ['USD', 'INR', 'EUR', 'GBP', 'CAD', 'AUD', 'SGD', 'JPY'] as const;
const CUSTOM_CURRENCY_VALUE = '__custom__';

const ASSET_TYPES: readonly AccountType[] = [
  'savings_account',
  'current_account',
  'wallet',
  'investment',
];
const LIABILITY_TYPES: readonly AccountType[] = ['credit_card', 'loan'];

interface AccountFormErrors {
  name?: string;
  currency?: string;
  balance?: string;
  creditLimit?: string;
  institutionName?: string;
}

interface AccountFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  account: FinancialAccount | null;
}

function AccountFormBody({
  account,
  onClose,
}: {
  account: FinancialAccount | null;
  onClose: () => void;
}) {
  const isEditMode = account !== null;
  const createMutation = useCreateAccount();
  const updateMutation = useUpdateAccount();

  const [name, setName] = useState(account?.name ?? '');
  const [type, setType] = useState<AccountType>(account?.type ?? 'savings_account');
  const [currencyChoice, setCurrencyChoice] = useState<string>('USD');
  const [customCurrency, setCustomCurrency] = useState<string>('');
  const [balance, setBalance] = useState<string>('0.00');
  const [creditLimit, setCreditLimit] = useState<string>(account?.creditLimit ?? '');
  const [institutionName, setInstitutionName] = useState<string>(account?.institutionName ?? '');
  const [fieldErrors, setFieldErrors] = useState<AccountFormErrors>({});

  const isCreditCard = isEditMode ? account.type === 'credit_card' : type === 'credit_card';
  const isPending = createMutation.isPending || updateMutation.isPending;
  const activeError = isEditMode ? updateMutation.error : createMutation.error;

  const resolvedCurrency =
    currencyChoice === CUSTOM_CURRENCY_VALUE ? customCurrency.trim().toUpperCase() : currencyChoice;

  function validate(): AccountFormErrors {
    const errors: AccountFormErrors = {};
    const trimmedName = name.trim();
    const trimmedInstitution = institutionName.trim();
    const trimmedCreditLimit = creditLimit.trim();

    if (!trimmedName) {
      errors.name = 'Account name is required.';
    } else if (trimmedName.length > 120) {
      errors.name = 'Account name must be at most 120 characters.';
    }

    if (trimmedInstitution.length > 120) {
      errors.institutionName = 'Institution name must be at most 120 characters.';
    }

    if (!isEditMode) {
      if (!CURRENCY_CODE_REGEX.test(resolvedCurrency)) {
        errors.currency = 'Enter a valid 3-letter ISO currency code (e.g. USD, INR, EUR).';
      }

      const trimmedBalance = balance.trim();
      if (trimmedBalance.length > 0 && !SIGNED_DECIMAL_REGEX.test(trimmedBalance)) {
        errors.balance = 'Enter a valid amount with up to 2 decimal places (e.g. 1250.50).';
      }
    }

    if (isCreditCard && trimmedCreditLimit.length > 0) {
      if (!POSITIVE_DECIMAL_REGEX.test(trimmedCreditLimit)) {
        errors.creditLimit = 'Enter a positive amount with up to 2 decimal places.';
      } else if (Number(trimmedCreditLimit) <= 0) {
        errors.creditLimit = 'Credit limit must be greater than 0.';
      }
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

    const trimmedName = name.trim();
    const trimmedInstitution = institutionName.trim();
    const normalizedInstitution = trimmedInstitution.length > 0 ? trimmedInstitution : null;
    const trimmedCreditLimit = creditLimit.trim();

    if (isEditMode) {
      const payload: UpdateAccountPayload = {};

      if (trimmedName !== account.name) {
        payload.name = trimmedName;
      }

      if (normalizedInstitution !== account.institutionName) {
        payload.institutionName = normalizedInstitution;
      }

      if (account.type === 'credit_card') {
        const normalizedLimit = trimmedCreditLimit.length > 0 ? trimmedCreditLimit : null;
        if (normalizedLimit !== account.creditLimit) {
          payload.creditLimit = normalizedLimit;
        }
      }

      if (Object.keys(payload).length === 0) {
        onClose();
        return;
      }

      updateMutation.mutate(
        { id: account.id, payload },
        {
          onSuccess: () => {
            onClose();
          },
        },
      );
      return;
    }

    const trimmedBalance = balance.trim();
    const payload: CreateAccountPayload = {
      name: trimmedName,
      type,
      currency: resolvedCurrency,
      balance: trimmedBalance.length > 0 ? trimmedBalance : '0.00',
      institutionName: normalizedInstitution,
    };

    if (type === 'credit_card' && trimmedCreditLimit.length > 0) {
      payload.creditLimit = trimmedCreditLimit;
    }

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
        ? 'Something went wrong while saving the account. Please try again.'
        : null;

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
      <DialogHeader>
        <DialogTitle>{isEditMode ? 'Edit account' : 'Add account'}</DialogTitle>
        <DialogDescription>
          {isEditMode
            ? 'Update your account details below.'
            : 'Track a bank account, wallet, investment, credit card, or loan.'}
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

      {isEditMode && (
        <div className="flex flex-col gap-2 rounded-xl border border-border bg-secondary/45 p-3.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge variant="secondary">{ACCOUNT_TYPE_META[account.type].label}</Badge>
              <Badge variant="outline">{account.currency}</Badge>
            </div>
            <span className="font-semibold text-foreground tabular-nums">
              {formatCurrency(account.balance, account.currency)}
            </span>
          </div>
          <div className="flex items-start gap-1.5 text-muted-foreground">
            <Info className="mt-0.5 size-3.5 shrink-0 text-primary" />
            <span>
              Account type, currency, and balance are locked after creation. Balances update
              automatically via transactions.
            </span>
          </div>
        </div>
      )}

      <div className="flex flex-col gap-2">
        <Label htmlFor="account-name">Account name</Label>
        <Input
          id="account-name"
          name="name"
          type="text"
          placeholder="e.g. HDFC Savings, Chase Sapphire"
          value={name}
          onChange={event => {
            setName(event.target.value);
            if (fieldErrors.name) {
              setFieldErrors(prev => ({ ...prev, name: undefined }));
            }
          }}
          aria-invalid={Boolean(fieldErrors.name)}
          aria-describedby={fieldErrors.name ? 'account-name-error' : undefined}
          disabled={isPending}
          maxLength={120}
        />
        {fieldErrors.name && (
          <p id="account-name-error" className="text-xs text-destructive">
            {fieldErrors.name}
          </p>
        )}
      </div>

      {!isEditMode && (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-2">
              <Label htmlFor="account-type">Account type</Label>
              <Select
                value={type}
                onValueChange={value => {
                  const nextType = value as AccountType;
                  setType(nextType);
                  if (nextType !== 'credit_card') {
                    setCreditLimit('');
                    setFieldErrors(prev => ({ ...prev, creditLimit: undefined }));
                  }
                }}
                disabled={isPending}
              >
                <SelectTrigger id="account-type">
                  <SelectValue placeholder="Select type" />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    <SelectLabel>Assets</SelectLabel>
                    {ASSET_TYPES.map(accountType => (
                      <SelectItem key={accountType} value={accountType}>
                        {ACCOUNT_TYPE_META[accountType].label}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                  <SelectGroup>
                    <SelectLabel>Liabilities</SelectLabel>
                    {LIABILITY_TYPES.map(accountType => (
                      <SelectItem key={accountType} value={accountType}>
                        {ACCOUNT_TYPE_META[accountType].label}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </div>

            <div className="flex flex-col gap-2">
              <Label htmlFor="account-currency">Currency</Label>
              <Select
                value={currencyChoice}
                onValueChange={value => {
                  setCurrencyChoice(value);
                  if (fieldErrors.currency) {
                    setFieldErrors(prev => ({ ...prev, currency: undefined }));
                  }
                }}
                disabled={isPending}
              >
                <SelectTrigger id="account-currency" aria-invalid={Boolean(fieldErrors.currency)}>
                  <SelectValue placeholder="Select currency" />
                </SelectTrigger>
                <SelectContent>
                  {COMMON_CURRENCIES.map(code => (
                    <SelectItem key={code} value={code}>
                      {code}
                    </SelectItem>
                  ))}
                  <SelectItem value={CUSTOM_CURRENCY_VALUE}>Other (3-letter ISO)…</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {currencyChoice === CUSTOM_CURRENCY_VALUE && (
            <div className="flex flex-col gap-2">
              <Label htmlFor="account-custom-currency">Custom 3-letter ISO currency code</Label>
              <Input
                id="account-custom-currency"
                name="customCurrency"
                type="text"
                placeholder="e.g. CHF, AED, NZD"
                value={customCurrency}
                onChange={event => {
                  setCustomCurrency(event.target.value.toUpperCase());
                  if (fieldErrors.currency) {
                    setFieldErrors(prev => ({ ...prev, currency: undefined }));
                  }
                }}
                maxLength={3}
                aria-invalid={Boolean(fieldErrors.currency)}
                disabled={isPending}
              />
            </div>
          )}

          {fieldErrors.currency && (
            <p className="text-xs text-destructive">{fieldErrors.currency}</p>
          )}

          <div className="flex flex-col gap-2">
            <Label htmlFor="account-balance">Opening balance</Label>
            <Input
              id="account-balance"
              name="balance"
              type="text"
              inputMode="decimal"
              placeholder="0.00"
              value={balance}
              onChange={event => {
                setBalance(event.target.value);
                if (fieldErrors.balance) {
                  setFieldErrors(prev => ({ ...prev, balance: undefined }));
                }
              }}
              aria-invalid={Boolean(fieldErrors.balance)}
              aria-describedby="account-balance-hint"
              disabled={isPending}
            />
            {fieldErrors.balance ? (
              <p className="text-xs text-destructive">{fieldErrors.balance}</p>
            ) : (
              <p id="account-balance-hint" className="text-xs text-text-muted">
                {type === 'credit_card' || type === 'loan'
                  ? 'Use a negative number (e.g. -450.00) if you currently owe a balance.'
                  : 'Enter the current balance (up to 2 decimal places).'}
              </p>
            )}
          </div>
        </>
      )}

      {isCreditCard && (
        <div className="flex flex-col gap-2">
          <Label htmlFor="account-credit-limit">
            Credit limit <span className="font-normal text-text-muted">(optional)</span>
          </Label>
          <Input
            id="account-credit-limit"
            name="creditLimit"
            type="text"
            inputMode="decimal"
            placeholder="e.g. 5000.00"
            value={creditLimit}
            onChange={event => {
              setCreditLimit(event.target.value);
              if (fieldErrors.creditLimit) {
                setFieldErrors(prev => ({ ...prev, creditLimit: undefined }));
              }
            }}
            aria-invalid={Boolean(fieldErrors.creditLimit)}
            aria-describedby={fieldErrors.creditLimit ? 'account-credit-limit-error' : undefined}
            disabled={isPending}
          />
          {fieldErrors.creditLimit && (
            <p id="account-credit-limit-error" className="text-xs text-destructive">
              {fieldErrors.creditLimit}
            </p>
          )}
        </div>
      )}

      <div className="flex flex-col gap-2">
        <Label htmlFor="account-institution">
          Institution <span className="font-normal text-text-muted">(optional)</span>
        </Label>
        <Input
          id="account-institution"
          name="institutionName"
          type="text"
          placeholder="e.g. HDFC Bank, Chase, Vanguard"
          value={institutionName}
          onChange={event => {
            setInstitutionName(event.target.value);
            if (fieldErrors.institutionName) {
              setFieldErrors(prev => ({ ...prev, institutionName: undefined }));
            }
          }}
          aria-invalid={Boolean(fieldErrors.institutionName)}
          disabled={isPending}
          maxLength={120}
        />
        {fieldErrors.institutionName && (
          <p className="text-xs text-destructive">{fieldErrors.institutionName}</p>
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
          ) : isEditMode ? (
            'Save changes'
          ) : (
            'Create account'
          )}
        </Button>
      </DialogFooter>
    </form>
  );
}

export function AccountFormDialog({ open, onOpenChange, account }: AccountFormDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        {open && (
          <AccountFormBody
            key={account ? account.id : 'create'}
            account={account}
            onClose={() => {
              onOpenChange(false);
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
