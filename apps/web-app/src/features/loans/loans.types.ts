export interface LoanItem {
  id: string;
  financialAccountId: string;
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
  createdAt: string;
  updatedAt: string;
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
  loanId: string;
  financialAccountId: string;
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

export interface ListLoansResponse {
  loans: LoanItem[];
}

export interface LoanResponse {
  loan: LoanItem;
}

export interface CreateLoanPayload {
  financialAccountId: string;
  principalAmount: string;
  interestRate: string;
  emiAmount: string;
  tenureMonths: number;
  startDate: string;
  nextDueDate: string;
}

export interface UpdateLoanPayload {
  principalAmount?: string;
  interestRate?: string;
  emiAmount?: string;
  tenureMonths?: number;
  startDate?: string;
  nextDueDate?: string;
}
