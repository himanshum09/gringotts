import { AlertCircle, ArrowLeftRight, ArrowRight, ReceiptText, RefreshCw } from 'lucide-react';
import { useMemo } from 'react';
import { Link } from 'react-router';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import type { FinancialAccount } from '@/features/accounts/accounts.types';
import { useAccounts } from '@/features/accounts/useAccounts';
import type { Category } from '@/features/categories/categories.types';
import { useCategoriesFlat } from '@/features/categories/useCategories';
import { formatShortCalendarDate } from '@/features/loans/loan.utils';
import type { Transaction } from '@/features/transactions/transactions.types';
import { useTransactions } from '@/features/transactions/useTransactions';
import { formatCurrency } from '@/lib/format';
import { cn } from '@/lib/utils';

const RECENT_TRANSACTIONS_FILTERS = { page: 1, limit: 6 } as const;

function getTransactionLabel(transaction: Transaction): string {
  const payee = transaction.payee?.trim() ?? '';
  const description = transaction.description?.trim() ?? '';

  if (payee && description) {
    return `${payee} · ${description}`;
  }
  if (payee) {
    return payee;
  }
  if (description) {
    return description;
  }
  if (transaction.transferTransactionId !== null) {
    return transaction.type === 'debit' ? 'Transfer out' : 'Transfer in';
  }
  return transaction.type === 'credit' ? 'Income' : 'Expense';
}

export function RecentTransactionsCard() {
  const transactionsQuery = useTransactions(RECENT_TRANSACTIONS_FILTERS);
  const accountsQuery = useAccounts(true);
  const categoriesQuery = useCategoriesFlat();

  const accountsById = useMemo(() => {
    const map = new Map<string, FinancialAccount>();
    for (const account of accountsQuery.data ?? []) {
      map.set(account.id, account);
    }
    return map;
  }, [accountsQuery.data]);

  const categoriesById = useMemo(() => {
    const map = new Map<string, Category>();
    for (const category of categoriesQuery.data ?? []) {
      map.set(category.id, category);
    }
    return map;
  }, [categoriesQuery.data]);

  const transactions = transactionsQuery.data?.transactions ?? [];

  return (
    <Card className="h-full gap-4 border-border bg-card/95 py-4 shadow-sm sm:py-5">
      <CardHeader className="px-4 pb-0 sm:px-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/15 text-primary">
              <ReceiptText className="size-4" />
            </div>
            <div className="min-w-0">
              <CardTitle className="truncate text-sm font-semibold text-foreground sm:text-base">
                Recent Transactions
              </CardTitle>
              <p className="truncate text-xs text-muted-foreground">
                Latest activity across accounts
              </p>
            </div>
          </div>

          <Button asChild variant="ghost" size="sm" className="h-8 px-2.5 text-xs text-primary">
            <Link to="/spending">
              <span>View all transactions</span>
              <ArrowRight className="size-3.5" />
            </Link>
          </Button>
        </div>
      </CardHeader>

      <CardContent className="min-w-0 px-4 sm:px-5">
        {transactionsQuery.isPending ? (
          <div className="flex flex-col gap-2.5">
            {[0, 1, 2, 3, 4].map(index => (
              <div
                key={index}
                className="flex items-center justify-between gap-3 rounded-xl border border-border/60 bg-secondary/35 px-3 py-3"
              >
                <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                  <div className="h-4 w-36 animate-pulse rounded bg-secondary" />
                  <div className="h-3 w-48 animate-pulse rounded bg-secondary/70" />
                </div>
                <div className="h-4 w-20 animate-pulse rounded bg-secondary" />
              </div>
            ))}
          </div>
        ) : transactionsQuery.isError ? (
          <div className="flex flex-col items-start justify-between gap-3 rounded-xl border border-destructive/40 bg-destructive/5 p-4 sm:flex-row sm:items-center">
            <div className="flex items-start gap-2.5 text-sm text-destructive">
              <AlertCircle className="mt-0.5 size-4 shrink-0" />
              <span>Could not load recent transactions right now.</span>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                void transactionsQuery.refetch();
              }}
            >
              <RefreshCw className="size-3.5" />
              <span>Retry</span>
            </Button>
          </div>
        ) : transactions.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2.5 rounded-xl border border-dashed border-border bg-secondary/25 px-4 py-9 text-center">
            <div className="flex size-10 items-center justify-center rounded-xl bg-primary/12 text-primary">
              <ReceiptText className="size-5" />
            </div>
            <p className="text-sm font-medium text-foreground">No transactions recorded yet</p>
            <p className="max-w-xs text-xs text-muted-foreground">
              Add your first income, expense, or transfer to see live activity here.
            </p>
            <Button asChild variant="outline" size="sm" className="mt-1">
              <Link to="/spending">Open Spending</Link>
            </Button>
          </div>
        ) : (
          <ul className="flex flex-col gap-2">
            {transactions.map(tx => {
              const account = accountsById.get(tx.financialAccountId);
              const category = tx.categoryId ? categoriesById.get(tx.categoryId) : undefined;
              const isCredit = tx.type === 'credit';
              const isTransfer = tx.transferTransactionId !== null;
              const label = getTransactionLabel(tx);

              return (
                <li
                  key={tx.id}
                  className="flex min-w-0 items-start justify-between gap-3 rounded-xl border border-border/75 bg-secondary/30 px-3 py-2.5 transition-colors hover:border-border-strong"
                >
                  <div className="flex min-w-0 flex-1 flex-col gap-1">
                    <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                      <span className="truncate text-sm font-medium text-foreground">{label}</span>
                      {isTransfer && (
                        <Badge variant="default" className="text-[11px]">
                          <ArrowLeftRight className="size-3" />
                          <span>Transfer</span>
                        </Badge>
                      )}
                      {tx.status === 'pending' && (
                        <Badge variant="warning" className="text-[11px]">
                          Pending
                        </Badge>
                      )}
                    </div>

                    <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                      <span className="truncate">{account?.name ?? 'Account'}</span>
                      <span aria-hidden="true">·</span>
                      {category ? (
                        <Badge
                          variant="outline"
                          className="max-w-36 border-border/80 bg-secondary/60 px-2 py-0 text-[11px] font-normal"
                        >
                          {category.color && (
                            <span
                              aria-hidden="true"
                              className="size-1.5 shrink-0 rounded-full"
                              style={{ backgroundColor: category.color }}
                            />
                          )}
                          <span className="truncate">{category.name}</span>
                        </Badge>
                      ) : (
                        <span className="text-text-muted">Uncategorized</span>
                      )}
                      <span aria-hidden="true">·</span>
                      <span className="shrink-0">{formatShortCalendarDate(tx.date)}</span>
                    </div>
                  </div>

                  <span
                    className={cn(
                      'shrink-0 text-sm font-semibold whitespace-nowrap tabular-nums',
                      isCredit ? 'text-positive' : 'text-negative',
                    )}
                  >
                    {isCredit ? '+' : '-'}
                    {formatCurrency(tx.amount, tx.currency)}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
