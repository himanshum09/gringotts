import type { FinancialAccountId, LoanDetailId, UserId } from '@fin-folio/db';

export interface LoanRecord {
  id: LoanDetailId;
  financialAccountId: FinancialAccountId;
  userIdentityId: UserId;
  accountName: string;
  institution: string | null;
  currency: string;
  accountBalance: string;
  isActive: boolean;
  principalAmount: string;
  interestRate: string;
  emiAmount: string;
  tenureMonths: number;
  startDate: string;
  nextDueDate: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface LoanItem {
  id: LoanDetailId;
  financialAccountId: FinancialAccountId;
  accountName: string;
  institution: string | null;
  currency: string;
  accountBalance: string;
  isActive: boolean;
  principalAmount: string;
  interestRate: string;
  emiAmount: string;
  tenureMonths: number;
  startDate: string;
  nextDueDate: string;
  outstandingBalance: string;
  paidPrincipal: string;
  repaymentProgressPct: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface CurrencyLoanSummary {
  currency: string;
  totalOutstandingDebt: string;
  totalPrincipal: string;
  totalPaidPrincipal: string;
  totalMonthlyEmi: string;
  activeLoanCount: number;
}

export interface UpcomingLoanDue {
  loanId: LoanDetailId;
  financialAccountId: FinancialAccountId;
  accountName: string;
  currency: string;
  emiAmount: string;
  nextDueDate: string;
  outstandingBalance: string;
}

export interface LoanSummaryResponse {
  currencies: CurrencyLoanSummary[];
  upcomingDues: UpcomingLoanDue[];
}
