import { AlertCircle, Archive, ArrowRight, Info, Landmark, Plus, RefreshCw } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { useAccounts } from '@/features/accounts/useAccounts';
import { DeleteLoanDialog } from '@/features/loans/DeleteLoanDialog';
import { LoanCard } from '@/features/loans/LoanCard';
import { LoanFormDialog } from '@/features/loans/LoanFormDialog';
import { LoanSummaryCards } from '@/features/loans/LoanSummaryCards';
import type { LoanItem } from '@/features/loans/loans.types';
import { UpcomingEmisCard } from '@/features/loans/UpcomingEmisCard';
import { useLoans, useLoansSummary } from '@/features/loans/useLoans';

export function DebtPage() {
  const [includeInactive, setIncludeInactive] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [editingLoan, setEditingLoan] = useState<LoanItem | null>(null);
  const [preselectedAccountId, setPreselectedAccountId] = useState<string | null>(null);
  const [deletingLoan, setDeletingLoan] = useState<LoanItem | null>(null);

  const loansQuery = useLoans(includeInactive);
  const summaryQuery = useLoansSummary();
  const accountsQuery = useAccounts(false);

  const loans = useMemo(() => loansQuery.data?.loans ?? [], [loansQuery.data?.loans]);

  const activeLoanAccounts = useMemo(
    () => (accountsQuery.data ?? []).filter(account => account.type === 'loan' && account.isActive),
    [accountsQuery.data],
  );

  const unlinkedLoanAccounts = useMemo(() => {
    const attachedIds = new Set(loans.map(loan => loan.financialAccountId));
    return activeLoanAccounts.filter(account => !attachedIds.has(account.id));
  }, [activeLoanAccounts, loans]);

  const upcomingDues = useMemo(
    () => summaryQuery.data?.upcomingDues ?? [],
    [summaryQuery.data?.upcomingDues],
  );

  function openCreateDialog(accountId: string | null = null) {
    setEditingLoan(null);
    setPreselectedAccountId(accountId);
    setFormOpen(true);
  }

  function openEditDialog(loan: LoanItem) {
    setEditingLoan(loan);
    setPreselectedAccountId(null);
    setFormOpen(true);
  }

  function handleFormOpenChange(nextOpen: boolean) {
    setFormOpen(nextOpen);
    if (!nextOpen) {
      setEditingLoan(null);
      setPreselectedAccountId(null);
    }
  }

  const showZeroLoanAccountsBanner =
    !accountsQuery.isPending &&
    !accountsQuery.isError &&
    activeLoanAccounts.length === 0 &&
    loans.length === 0;

  const showUnlinkedAccountsBanner =
    !accountsQuery.isPending &&
    !loansQuery.isPending &&
    !loansQuery.isError &&
    unlinkedLoanAccounts.length > 0;

  return (
    <div className="mx-auto flex w-full max-w-6xl min-w-0 flex-col gap-6">
      {/* Page Header */}
      <header className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
            Debt & Loans
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Track outstanding debt, principal repayment progress, interest rates, and upcoming EMIs.
          </p>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <Button
            type="button"
            variant={includeInactive ? 'secondary' : 'outline'}
            onClick={() => {
              setIncludeInactive(prev => !prev);
            }}
            aria-pressed={includeInactive}
            className="min-h-10 w-full shrink-0 sm:w-auto"
          >
            <Archive className="size-4" />
            <span>{includeInactive ? 'Hide archived' : 'Show archived'}</span>
          </Button>

          <Button
            type="button"
            onClick={() => {
              openCreateDialog(unlinkedLoanAccounts[0]?.id ?? null);
            }}
            className="min-h-10 w-full shrink-0 sm:w-auto"
          >
            <Plus className="size-4" />
            <span>Add loan details</span>
          </Button>
        </div>
      </header>

      {/* Smart Helper Banner: Unlinked loan accounts */}
      {showUnlinkedAccountsBanner && (
        <Card className="border-primary/30 bg-primary/8 py-3.5">
          <CardContent className="flex flex-col items-start justify-between gap-3 px-4 sm:flex-row sm:items-center sm:px-5">
            <div className="flex min-w-0 items-start gap-2.5 text-sm">
              <Info className="mt-0.5 size-4 shrink-0 text-primary" />
              <div className="min-w-0">
                <p className="font-medium text-foreground">
                  {unlinkedLoanAccounts.length === 1
                    ? `${unlinkedLoanAccounts[0]?.name ?? 'A loan account'} does not have EMI details attached yet`
                    : `${String(unlinkedLoanAccounts.length)} loan accounts do not have EMI details attached yet`}
                </p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Attach principal, interest rate, monthly EMI, and due date to unlock repayment
                  progress tracking.
                </p>
              </div>
            </div>
            <Button
              type="button"
              size="sm"
              onClick={() => {
                openCreateDialog(unlinkedLoanAccounts[0]?.id ?? null);
              }}
              className="min-h-9 w-full shrink-0 sm:w-auto"
            >
              <Plus className="size-3.5" />
              <span>Attach details</span>
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Smart Helper Banner: No loan-type accounts exist yet */}
      {showZeroLoanAccountsBanner && (
        <Card className="border-border bg-card/80 py-3.5">
          <CardContent className="flex flex-col items-start justify-between gap-3 px-4 sm:flex-row sm:items-center sm:px-5">
            <div className="flex min-w-0 items-start gap-2.5 text-sm">
              <Info className="mt-0.5 size-4 shrink-0 text-primary" />
              <div className="min-w-0">
                <p className="font-medium text-foreground">Create a Loan account first</p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Loan details attach 1:1 to a financial account of type{' '}
                  <span className="font-medium text-foreground">Loan</span>. Add one on the Accounts
                  page, then come back to track its EMI schedule.
                </p>
              </div>
            </div>
            <Button
              asChild
              variant="outline"
              size="sm"
              className="min-h-9 w-full shrink-0 sm:w-auto"
            >
              <Link to="/accounts">
                <span>Go to Accounts</span>
                <ArrowRight className="size-3.5" />
              </Link>
            </Button>
          </CardContent>
        </Card>
      )}

      {/* KPI Summary Strip */}
      <LoanSummaryCards
        summary={summaryQuery.data}
        isLoading={summaryQuery.isPending}
        isError={summaryQuery.isError}
        onRetry={() => {
          void summaryQuery.refetch();
        }}
      />

      {/* Upcoming EMIs Schedule */}
      <UpcomingEmisCard upcomingDues={upcomingDues} isLoading={summaryQuery.isPending} />

      {/* Loans List / Loading / Error / Empty */}
      {loansQuery.isPending ? (
        <section aria-label="Loading loans" className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {[0, 1].map(index => (
            <Card key={index} className="gap-4 border-border bg-card/70 py-5">
              <CardContent className="flex flex-col gap-4 px-5">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <div className="size-9 animate-pulse rounded-xl bg-secondary" />
                    <div className="flex flex-col gap-1.5">
                      <div className="h-4 w-36 animate-pulse rounded bg-secondary" />
                      <div className="h-3 w-28 animate-pulse rounded bg-secondary/70" />
                    </div>
                  </div>
                  <div className="h-5 w-20 animate-pulse rounded-full bg-secondary" />
                </div>
                <div className="h-14 w-full animate-pulse rounded-xl bg-secondary/50" />
                <div className="h-2.5 w-full animate-pulse rounded-full bg-secondary" />
                <div className="h-16 w-full animate-pulse rounded-xl bg-secondary/60" />
              </CardContent>
            </Card>
          ))}
        </section>
      ) : loansQuery.isError ? (
        <Card className="border-destructive/40 bg-destructive/5 py-5">
          <CardContent className="flex flex-col items-start justify-between gap-3 px-4 sm:flex-row sm:items-center sm:px-5">
            <div className="flex items-start gap-2.5 text-sm text-destructive">
              <AlertCircle className="mt-0.5 size-4 shrink-0" />
              <span>Could not load your loans right now.</span>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                void loansQuery.refetch();
              }}
              className="min-h-9"
            >
              <RefreshCw className="size-3.5" />
              <span>Retry</span>
            </Button>
          </CardContent>
        </Card>
      ) : loans.length === 0 ? (
        <Card className="border-dashed border-border-strong bg-card/60 py-10">
          <CardContent className="flex flex-col items-center justify-center gap-3 px-4 text-center sm:px-6">
            <div className="flex size-12 items-center justify-center rounded-2xl bg-primary/15 text-primary">
              <Landmark className="size-6" />
            </div>
            <div className="max-w-md space-y-1">
              <h2 className="text-base font-semibold text-foreground">No loans tracked yet</h2>
              <p className="text-sm text-muted-foreground">
                {activeLoanAccounts.length > 0
                  ? 'Attach principal, interest rate, and EMI terms to your existing Loan account to monitor repayment progress.'
                  : 'Create a Loan account on the Accounts page, then attach its EMI and interest details here.'}
              </p>
            </div>
            {activeLoanAccounts.length > 0 ? (
              <Button
                type="button"
                onClick={() => {
                  openCreateDialog(unlinkedLoanAccounts[0]?.id ?? null);
                }}
                className="mt-2 min-h-10"
              >
                <Plus className="size-4" />
                <span>Attach loan details</span>
              </Button>
            ) : (
              <Button asChild className="mt-2 min-h-10">
                <Link to="/accounts">
                  <span>Create a Loan account</span>
                  <ArrowRight className="size-4" />
                </Link>
              </Button>
            )}
          </CardContent>
        </Card>
      ) : (
        <section aria-label="Tracked loans" className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold tracking-wide text-muted-foreground uppercase">
              {includeInactive ? 'All Loans (Active & Archived)' : 'Active Loans'}
            </h2>
            <Badge variant="secondary" className="tabular-nums">
              {loans.length} {loans.length === 1 ? 'loan' : 'loans'}
            </Badge>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {loans.map(loan => (
              <LoanCard
                key={loan.id}
                loan={loan}
                onEdit={openEditDialog}
                onDelete={setDeletingLoan}
              />
            ))}
          </div>
        </section>
      )}

      {/* Dialogs */}
      <LoanFormDialog
        open={formOpen}
        onOpenChange={handleFormOpenChange}
        loan={editingLoan}
        availableLoanAccounts={unlinkedLoanAccounts}
        preselectedAccountId={preselectedAccountId}
      />

      <DeleteLoanDialog
        loan={deletingLoan}
        open={deletingLoan !== null}
        onOpenChange={nextOpen => {
          if (!nextOpen) {
            setDeletingLoan(null);
          }
        }}
      />
    </div>
  );
}
