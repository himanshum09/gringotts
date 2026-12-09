import { ArrowRight, Landmark, PiggyBank, Plus, ReceiptText, Sparkles } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { useAccounts, useAccountsSummary } from '@/features/accounts/useAccounts';
import { useCurrentUser } from '@/features/auth/useAuth';
import { useBudgetsSummary } from '@/features/budgets/useBudgets';
import { useCategoriesTree } from '@/features/categories/useCategories';
import { BudgetHealthCard } from '@/features/dashboard/BudgetHealthCard';
import { DashboardKpiStrip } from '@/features/dashboard/DashboardKpiStrip';
import { RecentTransactionsCard } from '@/features/dashboard/RecentTransactionsCard';
import { TopSpendingCard } from '@/features/dashboard/TopSpendingCard';
import { UpcomingEmisDashboardCard } from '@/features/dashboard/UpcomingEmisDashboardCard';
import { useLoansSummary } from '@/features/loans/useLoans';
import { formatMonthLabel, getCurrentMonthKey } from '@/features/transactions/transaction.utils';
import { TransactionFormDialog } from '@/features/transactions/TransactionFormDialog';
import { useMonthlySummary } from '@/features/transactions/useTransactions';
import { cn } from '@/lib/utils';

function getGreeting(email?: string): string {
  const hour = new Date().getHours();
  const timePrefix = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';

  if (!email) {
    return `${timePrefix}!`;
  }

  const localPart = email.split('@')[0]?.trim();
  if (!localPart) {
    return `${timePrefix}!`;
  }

  return `${timePrefix}, ${localPart}`;
}

const ONBOARDING_STEPS = [
  {
    step: '1',
    title: 'Add your first account',
    description: 'Create a bank account, wallet, credit card, or loan to establish your balances.',
    to: '/accounts',
    cta: 'Add account',
    icon: Landmark,
  },
  {
    step: '2',
    title: 'Log income or expenses',
    description: 'Record transactions and transfers to power your monthly cash flow and charts.',
    to: '/spending',
    cta: 'Go to Spending',
    icon: ReceiptText,
  },
  {
    step: '3',
    title: 'Set monthly budgets',
    description: 'Cap overall or category spending with live alerts as you approach your limits.',
    to: '/budgeting',
    cta: 'Set budgets',
    icon: PiggyBank,
  },
] as const;

export function DashboardPage() {
  const currentMonth = getCurrentMonthKey();
  const monthLabel = formatMonthLabel(currentMonth);

  const [manualCurrency, setManualCurrency] = useState<string | null>(null);
  const [txnDialogOpen, setTxnDialogOpen] = useState(false);

  const userQuery = useCurrentUser();
  const accountsQuery = useAccounts(false);
  const categoriesTreeQuery = useCategoriesTree();

  // Shared TanStack Query cache entries (deduplicated with child dashboard widgets)
  const accountsSummaryQuery = useAccountsSummary();
  const monthlySummaryQuery = useMonthlySummary(currentMonth);
  const budgetsSummaryQuery = useBudgetsSummary(currentMonth);
  const loansSummaryQuery = useLoansSummary();

  const availableCurrencies = useMemo(() => {
    const seen = new Set<string>();
    const ordered: string[] = [];

    const addCurrency = (code: string) => {
      if (!seen.has(code)) {
        seen.add(code);
        ordered.push(code);
      }
    };

    for (const item of accountsSummaryQuery.data?.currencies ?? []) {
      addCurrency(item.currency);
    }
    for (const item of monthlySummaryQuery.data?.currencies ?? []) {
      addCurrency(item.currency);
    }
    for (const item of budgetsSummaryQuery.data?.currencies ?? []) {
      addCurrency(item.currency);
    }
    for (const item of loansSummaryQuery.data?.currencies ?? []) {
      addCurrency(item.currency);
    }

    return ordered;
  }, [
    accountsSummaryQuery.data?.currencies,
    monthlySummaryQuery.data?.currencies,
    budgetsSummaryQuery.data?.currencies,
    loansSummaryQuery.data?.currencies,
  ]);

  const selectedCurrency =
    manualCurrency && availableCurrencies.includes(manualCurrency)
      ? manualCurrency
      : (availableCurrencies[0] ?? null);

  const activeAccounts = useMemo(() => accountsQuery.data ?? [], [accountsQuery.data]);
  const hasActiveAccounts = activeAccounts.length > 0;
  const showOnboarding = !accountsQuery.isPending && !accountsQuery.isError && !hasActiveAccounts;

  const defaultAccountId = useMemo(() => {
    if (!selectedCurrency) {
      return activeAccounts[0]?.id;
    }
    return (
      activeAccounts.find(account => account.currency === selectedCurrency)?.id ??
      activeAccounts[0]?.id
    );
  }, [activeAccounts, selectedCurrency]);

  const greeting = getGreeting(userQuery.data?.email);

  return (
    <div className="mx-auto flex w-full max-w-6xl min-w-0 flex-col gap-6">
      {/* Header */}
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="truncate text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
              {greeting}
            </h1>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            Financial overview for <span className="font-medium text-foreground">{monthLabel}</span>
            {selectedCurrency && availableCurrencies.length === 1 && (
              <Badge variant="secondary" className="ml-2 align-middle text-[11px]">
                {selectedCurrency}
              </Badge>
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {availableCurrencies.length > 1 && (
            <div
              role="group"
              aria-label="Select dashboard currency"
              className="inline-flex items-center rounded-xl border border-border bg-card p-1"
            >
              {availableCurrencies.map(currency => {
                const isSelected = currency === selectedCurrency;

                return (
                  <button
                    key={currency}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => {
                      setManualCurrency(currency);
                    }}
                    className={cn(
                      'min-h-8 rounded-lg px-2.5 text-xs font-semibold transition-colors',
                      isSelected
                        ? 'bg-primary text-primary-foreground shadow-xs'
                        : 'text-muted-foreground hover:text-foreground',
                    )}
                  >
                    {currency}
                  </button>
                );
              })}
            </div>
          )}

          {hasActiveAccounts && (
            <Button
              type="button"
              onClick={() => {
                setTxnDialogOpen(true);
              }}
              className="min-h-10 w-full sm:w-auto"
            >
              <Plus className="size-4" />
              <span>Add transaction</span>
            </Button>
          )}
        </div>
      </header>

      {/* Onboarding Card for brand-new users with 0 active accounts */}
      {showOnboarding && (
        <section aria-label="Getting started">
          <Card className="gap-4 border-primary/30 bg-gradient-to-br from-primary/12 via-card to-card py-5 shadow-sm">
            <CardContent className="flex min-w-0 flex-col gap-4 px-4 sm:px-6">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex min-w-0 items-start gap-3">
                  <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/20 text-primary">
                    <Sparkles className="size-5" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-base font-semibold text-foreground sm:text-lg">
                      Get started with Fin-Folio
                    </h2>
                    <p className="mt-0.5 text-xs text-muted-foreground sm:text-sm">
                      Complete these three quick steps to unlock your live Net Worth, cash flow, and
                      budgeting dashboard.
                    </p>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                {ONBOARDING_STEPS.map(item => {
                  const Icon = item.icon;

                  return (
                    <Link
                      key={item.step}
                      to={item.to}
                      className="group flex min-w-0 flex-col justify-between gap-3 rounded-xl border border-border/80 bg-card/85 p-4 transition-colors hover:border-primary/45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <div className="flex flex-col gap-2">
                        <div className="flex items-center justify-between gap-2">
                          <Badge variant="default" className="text-[11px]">
                            Step {item.step}
                          </Badge>
                          <Icon className="size-4 text-muted-foreground transition-colors group-hover:text-primary" />
                        </div>
                        <h3 className="text-sm font-semibold text-foreground">{item.title}</h3>
                        <p className="text-xs leading-relaxed text-muted-foreground">
                          {item.description}
                        </p>
                      </div>

                      <span className="inline-flex items-center gap-1 text-xs font-medium text-primary">
                        <span>{item.cta}</span>
                        <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" />
                      </span>
                    </Link>
                  );
                })}
              </div>
            </CardContent>
          </Card>
        </section>
      )}

      {/* Row 1: KPI Strip */}
      <DashboardKpiStrip currentMonth={currentMonth} selectedCurrency={selectedCurrency} />

      {/* Row 2: Top Spending + Budget Health */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="min-w-0 xl:col-span-7">
          <TopSpendingCard currentMonth={currentMonth} selectedCurrency={selectedCurrency} />
        </div>
        <div className="min-w-0 xl:col-span-5">
          <BudgetHealthCard currentMonth={currentMonth} selectedCurrency={selectedCurrency} />
        </div>
      </div>

      {/* Row 3: Upcoming EMIs + Recent Transactions */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="min-w-0 xl:col-span-5">
          <UpcomingEmisDashboardCard selectedCurrency={selectedCurrency} />
        </div>
        <div className="min-w-0 xl:col-span-7">
          <RecentTransactionsCard />
        </div>
      </div>

      {/* Quick Add Transaction Dialog */}
      {hasActiveAccounts && (
        <TransactionFormDialog
          open={txnDialogOpen}
          onOpenChange={setTxnDialogOpen}
          transaction={null}
          accounts={activeAccounts}
          categories={categoriesTreeQuery.data ?? []}
          defaultAccountId={defaultAccountId}
        />
      )}
    </div>
  );
}
