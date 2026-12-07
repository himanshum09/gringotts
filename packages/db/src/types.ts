import type { Db } from './client';

// Re-export for convenient consumption across the app
export type { Db };

// Branded ID types (avoids raw string confusion)
export type Brand<T, B> = T & { readonly __brand: B };

// Identity domain IDs
export type UserId = Brand<string, 'UserId'>;
export type UserAuthAccountId = Brand<string, 'UserAuthAccountId'>;
export type SessionId = Brand<string, 'SessionId'>;

export const toUserId = (id: string): UserId => id as UserId;
export const toUserAuthAccountId = (id: string): UserAuthAccountId => id as UserAuthAccountId;
export const toSessionId = (id: string): SessionId => id as SessionId;

// Finance domain IDs
export type FinancialAccountId = Brand<string, 'FinancialAccountId'>;
export type TransactionCategoryId = Brand<string, 'TransactionCategoryId'>;
export type TransactionId = Brand<string, 'TransactionId'>;
export type BudgetId = Brand<string, 'BudgetId'>;
export type LoanDetailId = Brand<string, 'LoanDetailId'>;

export const toFinancialAccountId = (id: string): FinancialAccountId => id as FinancialAccountId;
export const toTransactionCategoryId = (id: string): TransactionCategoryId =>
  id as TransactionCategoryId;
export const toTransactionId = (id: string): TransactionId => id as TransactionId;
export const toBudgetId = (id: string): BudgetId => id as BudgetId;
export const toLoanDetailId = (id: string): LoanDetailId => id as LoanDetailId;
