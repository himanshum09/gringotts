import {
  AlertCircle,
  ArrowLeftRight,
  ChevronLeft,
  ChevronRight,
  Pencil,
  ReceiptText,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import type { FinancialAccount } from '@/features/accounts/accounts.types';
import type { Category } from '@/features/categories/categories.types';
import { formatCurrency } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { Transaction, TransactionPagination, TransactionStatus } from './transactions.types';

function formatShortDate(dateStr: string): string {
  const parts = dateStr.split('-');
  if (parts.length !== 3) return dateStr;
  const year = Number(parts[0]);
  const month = Number(parts[1]);
  const day = Number(parts[2]);
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) {
    return dateStr;
  }
  const date = new Date(Date.UTC(year, month - 1, day));
  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date);
}

function getTransactionTitle(transaction: Transaction): {
  primary: string;
  secondary: string | null;
} {
  const description = transaction.description?.trim() ?? '';
  const payee = transaction.payee?.trim() ?? '';

  if (description && payee) {
    return { primary: description, secondary: payee };
  }
  if (description) {
    return { primary: description, secondary: null };
  }
  if (payee) {
    return { primary: payee, secondary: null };
  }
  if (transaction.transferTransactionId !== null) {
    return {
      primary: transaction.type === 'debit' ? 'Transfer out' : 'Transfer in',
      secondary: null,
    };
  }
  return {
    primary: transaction.type === 'credit' ? 'Income' : 'Expense',
    secondary: null,
  };
}

function StatusBadge({ status }: { status: TransactionStatus }) {
  if (status === 'posted') {
    return <Badge variant="positive">Posted</Badge>;
  }
  if (status === 'pending') {
    return <Badge variant="warning">Pending</Badge>;
  }
  return <Badge variant="secondary">Cancelled</Badge>;
}

function SignedAmount({ transaction }: { transaction: Transaction }) {
  const isCredit = transaction.type === 'credit';
  const sign = isCredit ? '+' : '-';
  const formatted = formatCurrency(transaction.amount, transaction.currency);

  return (
    <span
      className={cn(
        'font-semibold whitespace-nowrap tabular-nums',
        isCredit ? 'text-positive' : 'text-negative',
      )}
    >
      {sign}
      {formatted}
    </span>
  );
}

function CategoryChip({
  category,
  isTransfer = false,
}: {
  category?: Category;
  isTransfer?: boolean;
}) {
  if (!category) {
    if (isTransfer) {
      return <span className="text-xs text-text-muted">—</span>;
    }
    return <span className="text-xs text-text-muted">Uncategorized</span>;
  }

  return (
    <Badge variant="outline" className="max-w-full border-border/80 bg-secondary/50 font-normal">
      {category.color && (
        <span
          aria-hidden="true"
          className="size-2 shrink-0 rounded-full ring-1 ring-white/15"
          style={{ backgroundColor: category.color }}
        />
      )}
      <span className="truncate">{category.name}</span>
    </Badge>
  );
}

export interface TransactionListProps {
  transactions: Transaction[];
  pagination?: TransactionPagination;
  accountsById: Map<string, FinancialAccount>;
  categoriesById: Map<string, Category>;
  isLoading: boolean;
  isError: boolean;
  hasActiveFilters: boolean;
  onRetry: () => void;
  onResetFilters: () => void;
  onPageChange: (nextPage: number) => void;
  onEdit: (transaction: Transaction) => void;
  onDelete: (transaction: Transaction) => void;
}

export function TransactionList({
  transactions,
  pagination,
  accountsById,
  categoriesById,
  isLoading,
  isError,
  hasActiveFilters,
  onRetry,
  onResetFilters,
  onPageChange,
  onEdit,
  onDelete,
}: TransactionListProps) {
  if (isLoading) {
    return (
      <div className="flex flex-col gap-3" aria-label="Loading transactions">
        {[0, 1, 2, 3, 4].map(index => (
          <Card key={index} className="border-border bg-card/70 py-4">
            <CardContent className="flex items-center justify-between gap-4 px-4 sm:px-5">
              <div className="flex min-w-0 flex-1 flex-col gap-2">
                <div className="h-4 w-44 max-w-full animate-pulse rounded bg-secondary" />
                <div className="h-3 w-32 animate-pulse rounded bg-secondary/70" />
              </div>
              <div className="h-5 w-20 shrink-0 animate-pulse rounded bg-secondary" />
            </CardContent>
          </Card>
        ))}
      </div>
    );
  }

  if (isError) {
    return (
      <Card className="border-destructive/40 bg-destructive/5 py-5">
        <CardContent className="flex flex-col items-start justify-between gap-3 px-4 sm:flex-row sm:items-center sm:px-5">
          <div className="flex items-start gap-2.5 text-sm text-destructive">
            <AlertCircle className="mt-0.5 size-4 shrink-0" />
            <span>Could not load your transactions right now.</span>
          </div>
          <Button type="button" variant="outline" size="sm" onClick={onRetry}>
            <RefreshCw className="size-3.5" />
            <span>Retry</span>
          </Button>
        </CardContent>
      </Card>
    );
  }

  if (transactions.length === 0) {
    return (
      <Card className="border-border/80 bg-card/75 py-10">
        <CardContent className="flex flex-col items-center gap-3 px-4 text-center sm:px-6">
          <div className="flex size-11 items-center justify-center rounded-xl bg-primary/15 text-primary">
            <ReceiptText className="size-5" />
          </div>
          <div className="flex flex-col gap-1">
            <p className="text-base font-semibold text-foreground">
              {hasActiveFilters ? 'No matching transactions' : 'No transactions yet'}
            </p>
            <p className="max-w-md text-sm text-muted-foreground">
              {hasActiveFilters
                ? 'Try clearing or adjusting your search and filter criteria to see more activity.'
                : 'Add your first expense, income, or own-account transfer to start tracking your spending.'}
            </p>
          </div>
          {hasActiveFilters && (
            <Button type="button" variant="outline" size="sm" onClick={onResetFilters}>
              Reset filters
            </Button>
          )}
        </CardContent>
      </Card>
    );
  }

  const page = pagination?.page ?? 1;
  const limit = pagination?.limit ?? 20;
  const total = pagination?.total ?? transactions.length;
  const totalPages = pagination?.totalPages ?? 1;
  const startItem = total === 0 ? 0 : (page - 1) * limit + 1;
  const endItem = Math.min(page * limit, total);

  return (
    <div className="flex flex-col gap-4">
      {/* Mobile (< md): Stacked cards — zero horizontal overflow at 360px */}
      <div className="flex flex-col gap-3 md:hidden">
        {transactions.map(transaction => {
          const account = accountsById.get(transaction.financialAccountId);
          const category = transaction.categoryId
            ? categoriesById.get(transaction.categoryId)
            : undefined;
          const { primary, secondary } = getTransactionTitle(transaction);
          const isTransfer = transaction.transferTransactionId !== null;

          return (
            <Card key={transaction.id} className="gap-3 border-border bg-card/95 py-4 shadow-sm">
              <CardContent className="flex flex-col gap-3 px-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-foreground" title={primary}>
                      {primary}
                    </p>
                    {secondary && (
                      <p className="truncate text-xs text-muted-foreground" title={secondary}>
                        {secondary}
                      </p>
                    )}
                    <p className="mt-0.5 truncate text-xs text-text-muted">
                      {account?.name ?? 'Unknown account'} · {formatShortDate(transaction.date)}
                    </p>
                  </div>
                  <div className="shrink-0 text-right text-sm">
                    <SignedAmount transaction={transaction} />
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <StatusBadge status={transaction.status} />
                  {isTransfer && (
                    <Badge variant="default">
                      <ArrowLeftRight className="size-3" />
                      <span>Transfer</span>
                    </Badge>
                  )}
                  {(!isTransfer || category) && <CategoryChip category={category} />}
                </div>

                <div className="flex items-center justify-end gap-2 border-t border-border/70 pt-2.5">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      onEdit(transaction);
                    }}
                    className="min-h-9 flex-1 sm:flex-none"
                  >
                    <Pencil className="size-3.5" />
                    <span>Edit</span>
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      onDelete(transaction);
                    }}
                    className="min-h-9 flex-1 border-destructive/30 text-destructive hover:bg-destructive/10 hover:text-destructive sm:flex-none"
                  >
                    <Trash2 className="size-3.5" />
                    <span>Delete</span>
                  </Button>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Desktop (md+): Clean dark table */}
      <Card className="hidden overflow-hidden border-border bg-card/95 py-0 shadow-sm md:block">
        <div className="w-full overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-border bg-secondary/40 text-xs font-medium tracking-wide text-muted-foreground uppercase">
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Description</th>
                <th className="px-4 py-3">Account</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Amount</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/70">
              {transactions.map(transaction => {
                const account = accountsById.get(transaction.financialAccountId);
                const category = transaction.categoryId
                  ? categoriesById.get(transaction.categoryId)
                  : undefined;
                const { primary, secondary } = getTransactionTitle(transaction);
                const isTransfer = transaction.transferTransactionId !== null;

                return (
                  <tr key={transaction.id} className="transition-colors hover:bg-secondary/30">
                    <td className="px-4 py-3.5 text-xs whitespace-nowrap text-muted-foreground tabular-nums">
                      {formatShortDate(transaction.date)}
                    </td>
                    <td className="max-w-[16rem] px-4 py-3.5">
                      <div className="flex min-w-0 flex-col gap-0.5">
                        <div className="flex min-w-0 items-center gap-2">
                          <span className="truncate font-medium text-foreground" title={primary}>
                            {primary}
                          </span>
                          {isTransfer && (
                            <Badge variant="default" className="shrink-0">
                              <ArrowLeftRight className="size-3" />
                              <span>Transfer</span>
                            </Badge>
                          )}
                        </div>
                        {secondary && (
                          <span
                            className="truncate text-xs text-muted-foreground"
                            title={secondary}
                          >
                            {secondary}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="max-w-[11rem] px-4 py-3.5">
                      <span
                        className="block truncate text-xs text-foreground"
                        title={account?.name ?? 'Unknown account'}
                      >
                        {account?.name ?? 'Unknown account'}
                      </span>
                    </td>
                    <td className="max-w-[11rem] px-4 py-3.5">
                      <CategoryChip category={category} isTransfer={isTransfer} />
                    </td>
                    <td className="px-4 py-3.5">
                      <StatusBadge status={transaction.status} />
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <SignedAmount transaction={transaction} />
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <div className="inline-flex items-center justify-end gap-1">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          aria-label={`Edit ${primary}`}
                          onClick={() => {
                            onEdit(transaction);
                          }}
                          className="size-8 text-muted-foreground hover:text-foreground"
                        >
                          <Pencil className="size-3.5" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          aria-label={`Delete ${primary}`}
                          onClick={() => {
                            onDelete(transaction);
                          }}
                          className="size-8 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                        >
                          <Trash2 className="size-3.5" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Pagination Footer */}
      {total > 0 && (
        <div className="flex flex-col items-center justify-between gap-3 rounded-xl border border-border bg-card/80 px-4 py-3 sm:flex-row">
          <p className="text-xs text-muted-foreground tabular-nums">
            Showing <span className="font-medium text-foreground">{startItem}</span>–
            <span className="font-medium text-foreground">{endItem}</span> of{' '}
            <span className="font-medium text-foreground">{total}</span>{' '}
            {total === 1 ? 'transaction' : 'transactions'}
          </p>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={page <= 1}
              onClick={() => {
                onPageChange(page - 1);
              }}
              className="min-h-9"
            >
              <ChevronLeft className="size-4" />
              <span>Previous</span>
            </Button>
            <span className="px-1 text-xs text-muted-foreground tabular-nums">
              Page {page} of {Math.max(1, totalPages)}
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={page >= totalPages}
              onClick={() => {
                onPageChange(page + 1);
              }}
              className="min-h-9"
            >
              <span>Next</span>
              <ChevronRight className="size-4" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
