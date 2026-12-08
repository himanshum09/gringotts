import {
  AlertCircle,
  CreditCard,
  Eye,
  EyeOff,
  Plus,
  RefreshCw,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { AccountCard } from '@/features/accounts/AccountCard';
import { AccountFormDialog } from '@/features/accounts/AccountFormDialog';
import { ArchiveAccountDialog } from '@/features/accounts/ArchiveAccountDialog';
import { NetWorthSummary } from '@/features/accounts/NetWorthSummary';
import { isLiabilityAccountType, type FinancialAccount } from '@/features/accounts/accounts.types';
import { useAccounts, useAccountsSummary, useUpdateAccount } from '@/features/accounts/useAccounts';
import { ApiError } from '@/lib/api-client';

function AccountsGridSkeleton() {
  return (
    <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3 sm:gap-4">
      {[0, 1, 2].map(index => (
        <Card key={index} className="gap-4 border-border bg-card/70 py-5">
          <CardContent className="flex flex-col gap-4 px-5">
            <div className="flex items-start gap-3">
              <div className="size-10 animate-pulse rounded-xl bg-secondary" />
              <div className="flex flex-1 flex-col gap-2">
                <div className="h-4 w-32 animate-pulse rounded bg-secondary" />
                <div className="h-4 w-20 animate-pulse rounded bg-secondary/70" />
              </div>
            </div>
            <div className="h-7 w-36 animate-pulse rounded bg-secondary" />
            <div className="flex justify-end gap-2 border-t border-border/60 pt-3">
              <div className="h-8 w-16 animate-pulse rounded-lg bg-secondary" />
              <div className="h-8 w-20 animate-pulse rounded-lg bg-secondary/70" />
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

export function AccountsPage() {
  const [showArchived, setShowArchived] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [editingAccount, setEditingAccount] = useState<FinancialAccount | null>(null);
  const [archivingAccount, setArchivingAccount] = useState<FinancialAccount | null>(null);
  const [restoringId, setRestoringId] = useState<string | null>(null);

  const accountsQuery = useAccounts(showArchived);
  const summaryQuery = useAccountsSummary();
  const restoreMutation = useUpdateAccount();

  const { assetAccounts, liabilityAccounts } = useMemo(() => {
    const list = accountsQuery.data ?? [];
    const assets: FinancialAccount[] = [];
    const liabilities: FinancialAccount[] = [];

    for (const account of list) {
      if (isLiabilityAccountType(account.type)) {
        liabilities.push(account);
      } else {
        assets.push(account);
      }
    }

    return { assetAccounts: assets, liabilityAccounts: liabilities };
  }, [accountsQuery.data]);

  function handleOpenCreate() {
    setEditingAccount(null);
    setFormOpen(true);
  }

  function handleOpenEdit(account: FinancialAccount) {
    setEditingAccount(account);
    setFormOpen(true);
  }

  function handleRestore(account: FinancialAccount) {
    setRestoringId(account.id);
    restoreMutation.mutate(
      { id: account.id, payload: { isActive: true } },
      {
        onSettled: () => {
          setRestoringId(null);
        },
      },
    );
  }

  const accounts = accountsQuery.data ?? [];
  const restoreError =
    restoreMutation.error instanceof ApiError
      ? restoreMutation.error.message
      : restoreMutation.error
        ? 'Could not restore the account. Please try again.'
        : null;

  return (
    <div className="flex min-w-0 flex-col gap-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
            Accounts
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Track your bank accounts, wallets, investments, credit cards, and loans.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
          <Button
            type="button"
            variant={showArchived ? 'secondary' : 'outline'}
            onClick={() => {
              setShowArchived(prev => !prev);
            }}
            aria-pressed={showArchived}
            className="min-h-10 flex-1 sm:flex-none"
          >
            {showArchived ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
            <span>{showArchived ? 'Hide archived' : 'Show archived'}</span>
          </Button>

          <Button type="button" onClick={handleOpenCreate} className="min-h-10 flex-1 sm:flex-none">
            <Plus className="size-4" />
            <span>Add account</span>
          </Button>
        </div>
      </header>

      <NetWorthSummary
        summary={summaryQuery.data}
        isLoading={summaryQuery.isPending}
        isError={summaryQuery.isError}
        onRetry={() => {
          void summaryQuery.refetch();
        }}
      />

      {restoreError && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive"
        >
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          <span className="min-w-0 break-words">{restoreError}</span>
        </div>
      )}

      {accountsQuery.isPending ? (
        <AccountsGridSkeleton />
      ) : accountsQuery.isError ? (
        <Card className="border-destructive/40 bg-destructive/5 py-6">
          <CardContent className="flex flex-col items-start justify-between gap-4 px-5 sm:flex-row sm:items-center">
            <div className="flex items-start gap-3">
              <AlertCircle className="mt-0.5 size-5 shrink-0 text-destructive" />
              <div className="min-w-0">
                <p className="text-sm font-medium text-foreground">Unable to load accounts</p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {accountsQuery.error instanceof ApiError
                    ? accountsQuery.error.message
                    : 'Please check your connection and try again.'}
                </p>
              </div>
            </div>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                void accountsQuery.refetch();
              }}
            >
              <RefreshCw className="size-4" />
              <span>Retry</span>
            </Button>
          </CardContent>
        </Card>
      ) : accounts.length === 0 ? (
        <Card className="border-dashed border-border-strong bg-card/60 py-10">
          <CardContent className="flex flex-col items-center justify-center px-5 text-center">
            <div className="mb-4 flex size-12 items-center justify-center rounded-2xl bg-primary/15 text-primary">
              <Wallet className="size-6" />
            </div>
            <h2 className="text-lg font-semibold text-foreground">No accounts yet</h2>
            <p className="mt-1.5 max-w-md text-sm text-muted-foreground">
              Add your first bank account, wallet, credit card, or loan to start tracking balances
              and multi-currency Net Worth.
            </p>
            <Button type="button" onClick={handleOpenCreate} size="lg" className="mt-5 min-h-11">
              <Plus className="size-4" />
              <span>Add your first account</span>
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="flex flex-col gap-8">
          {assetAccounts.length > 0 && (
            <section aria-labelledby="assets-heading" className="flex flex-col gap-3">
              <div className="flex items-center gap-2.5">
                <div className="flex size-7 items-center justify-center rounded-lg bg-positive/12 text-positive">
                  <TrendingUp className="size-4" />
                </div>
                <h2 id="assets-heading" className="text-base font-semibold text-foreground">
                  Assets
                </h2>
                <Badge variant="secondary">{assetAccounts.length}</Badge>
              </div>

              <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3 sm:gap-4">
                {assetAccounts.map(account => (
                  <AccountCard
                    key={account.id}
                    account={account}
                    onEdit={handleOpenEdit}
                    onArchive={setArchivingAccount}
                    onRestore={handleRestore}
                    isRestoring={restoringId === account.id && restoreMutation.isPending}
                  />
                ))}
              </div>
            </section>
          )}

          {liabilityAccounts.length > 0 && (
            <section aria-labelledby="liabilities-heading" className="flex flex-col gap-3">
              <div className="flex items-center gap-2.5">
                <div className="flex size-7 items-center justify-center rounded-lg bg-negative/12 text-negative">
                  <CreditCard className="size-4" />
                </div>
                <h2 id="liabilities-heading" className="text-base font-semibold text-foreground">
                  Liabilities
                </h2>
                <Badge variant="secondary">{liabilityAccounts.length}</Badge>
              </div>

              <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3 sm:gap-4">
                {liabilityAccounts.map(account => (
                  <AccountCard
                    key={account.id}
                    account={account}
                    onEdit={handleOpenEdit}
                    onArchive={setArchivingAccount}
                    onRestore={handleRestore}
                    isRestoring={restoringId === account.id && restoreMutation.isPending}
                  />
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      <AccountFormDialog
        open={formOpen}
        onOpenChange={nextOpen => {
          setFormOpen(nextOpen);
          if (!nextOpen) {
            setEditingAccount(null);
          }
        }}
        account={editingAccount}
      />

      <ArchiveAccountDialog
        account={archivingAccount}
        open={archivingAccount !== null}
        onOpenChange={nextOpen => {
          if (!nextOpen) {
            setArchivingAccount(null);
          }
        }}
      />
    </div>
  );
}
