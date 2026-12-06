import type { FinancialAccountId, FinancialAccountType, UserId } from '@fin-folio/db';

export type AccountCategory = 'asset' | 'liability';

export interface AccountRecord {
  id: FinancialAccountId;
  userIdentityId: UserId;
  name: string;
  type: FinancialAccountType;
  currency: string;
  creditLimit: string | null;
  balance: string;
  institutionName: string | null;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface AccountResponse {
  id: FinancialAccountId;
  name: string;
  type: FinancialAccountType;
  currency: string;
  creditLimit: string | null;
  balance: string;
  institutionName: string | null;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface AccountTypeTotal {
  totalBalance: string;
  count: number;
}

export interface CurrencyNetWorthSummary {
  currency: string;
  totalAssets: string;
  totalLiabilities: string;
  netWorth: string;
  accountCount: number;
  assetCount: number;
  liabilityCount: number;
  byType: Partial<Record<FinancialAccountType, AccountTypeTotal>>;
}

export interface NetWorthSummaryResponse {
  currencies: CurrencyNetWorthSummary[];
  totalActiveAccounts: number;
}
