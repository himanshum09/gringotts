import { ArrowLeftRight, Landmark, Plus, RotateCcw, Search, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import type { FinancialAccount } from '@/features/accounts/accounts.types';
import { useAccounts } from '@/features/accounts/useAccounts';
import type { Category } from '@/features/categories/categories.types';
import { CategorySelect } from '@/features/categories/CategorySelect';
import { useCategoriesFlat, useCategoriesTree } from '@/features/categories/useCategories';
import { DeleteTransactionDialog } from '@/features/transactions/DeleteTransactionDialog';
import { MonthlyOverviewSection } from '@/features/transactions/MonthlyOverviewSection';
import { getCurrentMonthKey } from '@/features/transactions/transaction.utils';
import { TransactionFormDialog } from '@/features/transactions/TransactionFormDialog';
import { TransactionList } from '@/features/transactions/TransactionList';
import type {
  Transaction,
  TransactionFilters,
  TransactionStatus,
  TransactionType,
} from '@/features/transactions/transactions.types';
import { TransferFormDialog } from '@/features/transactions/TransferFormDialog';
import { useMonthlySummary, useTransactions } from '@/features/transactions/useTransactions';

const ALL_VALUE = '__all__';
const PAGE_LIMIT = 20;

export function SpendingPage() {
  const [selectedMonth, setSelectedMonth] = useState<string>(getCurrentMonthKey);

  // Filter state
  const [search, setSearch] = useState<string>('');
  const [accountId, setAccountId] = useState<string>(ALL_VALUE);
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [typeFilter, setTypeFilter] = useState<string>(ALL_VALUE);
  const [statusFilter, setStatusFilter] = useState<string>(ALL_VALUE);
  const [page, setPage] = useState<number>(1);

  // Dialog state
  const [formDialogOpen, setFormDialogOpen] = useState<boolean>(false);
  const [editingTransaction, setEditingTransaction] = useState<Transaction | null>(null);
  const [transferDialogOpen, setTransferDialogOpen] = useState<boolean>(false);
  const [deletingTransaction, setDeletingTransaction] = useState<Transaction | null>(null);

  // Queries
  const accountsQuery = useAccounts(true);
  const categoriesTreeQuery = useCategoriesTree('all');
  const categoriesFlatQuery = useCategoriesFlat('all');
  const monthlySummaryQuery = useMonthlySummary(selectedMonth);

  const filters = useMemo<TransactionFilters>(
    () => ({
      search: search.trim() || undefined,
      accountId: accountId !== ALL_VALUE ? accountId : undefined,
      categoryId: categoryId ?? undefined,
      type: typeFilter !== ALL_VALUE ? (typeFilter as TransactionType) : undefined,
      status: statusFilter !== ALL_VALUE ? (statusFilter as TransactionStatus) : undefined,
      page,
      limit: PAGE_LIMIT,
    }),
    [search, accountId, categoryId, typeFilter, statusFilter, page],
  );

  const transactionsQuery = useTransactions(filters);

  const allAccounts = useMemo(() => accountsQuery.data ?? [], [accountsQuery.data]);
  const activeAccounts = useMemo(
    () => allAccounts.filter(account => account.isActive),
    [allAccounts],
  );
  const categoriesTree = useMemo(() => categoriesTreeQuery.data ?? [], [categoriesTreeQuery.data]);

  const accountsById = useMemo(() => {
    const map = new Map<string, FinancialAccount>();
    for (const account of allAccounts) {
      map.set(account.id, account);
    }
    return map;
  }, [allAccounts]);

  const categoriesById = useMemo(() => {
    const map = new Map<string, Category>();
    for (const category of categoriesFlatQuery.data ?? []) {
      map.set(category.id, category);
    }
    return map;
  }, [categoriesFlatQuery.data]);

  const hasNoActiveAccounts =
    !accountsQuery.isLoading && !accountsQuery.isError && activeAccounts.length === 0;
  const canCreateTransfer = activeAccounts.length >= 2;

  const hasActiveFilters =
    search.trim().length > 0 ||
    accountId !== ALL_VALUE ||
    categoryId !== null ||
    typeFilter !== ALL_VALUE ||
    statusFilter !== ALL_VALUE;

  function handleResetFilters() {
    setSearch('');
    setAccountId(ALL_VALUE);
    setCategoryId(null);
    setTypeFilter(ALL_VALUE);
    setStatusFilter(ALL_VALUE);
    setPage(1);
  }

  function handleOpenCreate() {
    setEditingTransaction(null);
    setFormDialogOpen(true);
  }

  function handleOpenEdit(transaction: Transaction) {
    setEditingTransaction(transaction);
    setFormDialogOpen(true);
  }

  return (
    <div className="flex min-w-0 flex-col gap-6">
      {/* Responsive Header */}
      <header className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
            Spending &amp; Transactions
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Track income, expenses, own-account transfers, and monthly category breakdowns.
          </p>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              setTransferDialogOpen(true);
            }}
            disabled={!canCreateTransfer}
            title={
              canCreateTransfer
                ? 'Transfer between two of your active accounts'
                : 'Add at least two active accounts to record a transfer'
            }
            className="min-h-10 w-full sm:w-auto"
          >
            <ArrowLeftRight className="size-4" />
            <span>Transfer</span>
          </Button>
          <Button
            type="button"
            onClick={handleOpenCreate}
            disabled={activeAccounts.length === 0}
            className="min-h-10 w-full sm:w-auto"
          >
            <Plus className="size-4" />
            <span>Add transaction</span>
          </Button>
        </div>
      </header>

      {/* No Active Accounts Banner */}
      {hasNoActiveAccounts && (
        <Card className="border-primary/30 bg-primary/10 py-4">
          <CardContent className="flex flex-col items-start justify-between gap-3 px-4 sm:flex-row sm:items-center sm:px-5">
            <div className="flex items-start gap-3">
              <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary/20 text-primary">
                <Landmark className="size-4" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-foreground">
                  Create an account before recording transactions
                </p>
                <p className="text-xs text-muted-foreground">
                  Every transaction belongs to an active bank account, wallet, credit card, or loan.
                </p>
              </div>
            </div>
            <Button asChild size="sm" className="min-h-9 shrink-0">
              <Link to="/accounts">Go to Accounts</Link>
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Monthly Overview + Recharts Category Breakdown */}
      <MonthlyOverviewSection
        month={selectedMonth}
        onMonthChange={setSelectedMonth}
        summary={monthlySummaryQuery.data}
        isLoading={monthlySummaryQuery.isLoading}
        isError={monthlySummaryQuery.isError}
        onRetry={() => {
          void monthlySummaryQuery.refetch();
        }}
      />

      {/* Transactions Ledger Section */}
      <section aria-label="Transactions ledger" className="flex min-w-0 flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold tracking-wide text-muted-foreground uppercase">
            Transaction History
          </h2>
          {transactionsQuery.data && (
            <span className="text-xs text-muted-foreground tabular-nums">
              {transactionsQuery.data.pagination.total}{' '}
              {transactionsQuery.data.pagination.total === 1 ? 'record' : 'records'}
            </span>
          )}
        </div>

        {/* Responsive Filter Bar */}
        <Card className="border-border bg-card/90 py-4">
          <CardContent className="flex flex-col gap-3 px-4 sm:px-5">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-12">
              <div className="relative sm:col-span-2 lg:col-span-4">
                <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  type="search"
                  value={search}
                  onChange={e => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                  placeholder="Search payee, description, note…"
                  aria-label="Search transactions"
                  className="pr-9 pl-9"
                />
                {search.length > 0 && (
                  <button
                    type="button"
                    aria-label="Clear search"
                    onClick={() => {
                      setSearch('');
                      setPage(1);
                    }}
                    className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-md p-1 text-muted-foreground hover:text-foreground"
                  >
                    <X className="size-3.5" />
                  </button>
                )}
              </div>

              <div className="min-w-0 lg:col-span-2">
                <Select
                  value={accountId}
                  onValueChange={val => {
                    setAccountId(val);
                    setPage(1);
                  }}
                >
                  <SelectTrigger aria-label="Filter by account">
                    <SelectValue placeholder="All accounts" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={ALL_VALUE}>All accounts</SelectItem>
                    {allAccounts.map(account => (
                      <SelectItem key={account.id} value={account.id}>
                        {account.name}
                        {!account.isActive ? ' (Archived)' : ''}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="min-w-0 lg:col-span-2">
                <CategorySelect
                  categories={categoriesTree}
                  value={categoryId}
                  onChange={nextVal => {
                    setCategoryId(nextVal);
                    setPage(1);
                  }}
                  emptyOptionLabel="All categories"
                  placeholder="All categories"
                />
              </div>

              <div className="min-w-0 lg:col-span-2">
                <Select
                  value={typeFilter}
                  onValueChange={val => {
                    setTypeFilter(val);
                    setPage(1);
                  }}
                >
                  <SelectTrigger aria-label="Filter by type">
                    <SelectValue placeholder="All types" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={ALL_VALUE}>All types</SelectItem>
                    <SelectItem value="debit">Expenses</SelectItem>
                    <SelectItem value="credit">Income</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="min-w-0 lg:col-span-2">
                <Select
                  value={statusFilter}
                  onValueChange={val => {
                    setStatusFilter(val);
                    setPage(1);
                  }}
                >
                  <SelectTrigger aria-label="Filter by status">
                    <SelectValue placeholder="All statuses" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={ALL_VALUE}>All statuses</SelectItem>
                    <SelectItem value="posted">Posted</SelectItem>
                    <SelectItem value="pending">Pending</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            {hasActiveFilters && (
              <div className="flex justify-end">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={handleResetFilters}
                  className="h-8 text-xs text-muted-foreground hover:text-foreground"
                >
                  <RotateCcw className="size-3.5" />
                  <span>Reset filters</span>
                </Button>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Responsive Transaction List */}
        <TransactionList
          transactions={transactionsQuery.data?.transactions ?? []}
          pagination={transactionsQuery.data?.pagination}
          accountsById={accountsById}
          categoriesById={categoriesById}
          isLoading={transactionsQuery.isLoading}
          isError={transactionsQuery.isError}
          hasActiveFilters={hasActiveFilters}
          onRetry={() => {
            void transactionsQuery.refetch();
          }}
          onResetFilters={handleResetFilters}
          onPageChange={setPage}
          onEdit={handleOpenEdit}
          onDelete={setDeletingTransaction}
        />
      </section>

      {/* Dialogs */}
      <TransactionFormDialog
        open={formDialogOpen}
        onOpenChange={setFormDialogOpen}
        transaction={editingTransaction}
        accounts={allAccounts}
        categories={categoriesTree}
        defaultAccountId={accountId !== ALL_VALUE ? accountId : undefined}
      />

      <TransferFormDialog
        open={transferDialogOpen}
        onOpenChange={setTransferDialogOpen}
        accounts={allAccounts}
      />

      <DeleteTransactionDialog
        transaction={deletingTransaction}
        open={deletingTransaction !== null}
        onOpenChange={open => {
          if (!open) {
            setDeletingTransaction(null);
          }
        }}
      />
    </div>
  );
}
