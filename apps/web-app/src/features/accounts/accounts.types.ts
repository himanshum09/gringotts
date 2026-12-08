export const ACCOUNT_TYPES = [
  'savings_account',
  'current_account',
  'wallet',
  'investment',
  'credit_card',
  'loan',
] as const;

export type AccountType = (typeof ACCOUNT_TYPES)[number];

export type AccountCategory = 'asset' | 'liability';

export const LIABILITY_ACCOUNT_TYPES: ReadonlySet<AccountType> = new Set(['credit_card', 'loan']);

export function isLiabilityAccountType(type: AccountType): boolean {
  return LIABILITY_ACCOUNT_TYPES.has(type);
}

export interface AccountTypeMeta {
  value: AccountType;
  label: string;
  shortLabel: string;
  category: AccountCategory;
}

export const ACCOUNT_TYPE_META: Record<AccountType, AccountTypeMeta> = {
  savings_account: {
    value: 'savings_account',
    label: 'Savings Account',
    shortLabel: 'Savings',
    category: 'asset',
  },
  current_account: {
    value: 'current_account',
    label: 'Current / Checking',
    shortLabel: 'Checking',
    category: 'asset',
  },
  wallet: {
    value: 'wallet',
    label: 'Cash / Wallet',
    shortLabel: 'Wallet',
    category: 'asset',
  },
  investment: {
    value: 'investment',
    label: 'Investment',
    shortLabel: 'Investment',
    category: 'asset',
  },
  credit_card: {
    value: 'credit_card',
    label: 'Credit Card',
    shortLabel: 'Credit Card',
    category: 'liability',
  },
  loan: {
    value: 'loan',
    label: 'Loan',
    shortLabel: 'Loan',
    category: 'liability',
  },
};

export interface FinancialAccount {
  id: string;
  name: string;
  type: AccountType;
  currency: string;
  creditLimit: string | null;
  balance: string;
  institutionName: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CreateAccountPayload {
  name: string;
  type: AccountType;
  currency: string;
  balance?: string;
  creditLimit?: string | null;
  institutionName?: string | null;
}

export interface UpdateAccountPayload {
  name?: string;
  institutionName?: string | null;
  creditLimit?: string | null;
  isActive?: boolean;
}

export interface AccountTypeTotal {
  totalBalance: string;
  count: number;
}

export interface CurrencyAccountSummary {
  currency: string;
  totalAssets: string;
  totalLiabilities: string;
  netWorth: string;
  accountCount: number;
  assetCount: number;
  liabilityCount: number;
  byType: Partial<Record<AccountType, AccountTypeTotal>>;
}

export interface AccountsSummaryResponse {
  currencies: CurrencyAccountSummary[];
  totalActiveAccounts: number;
}
