import type { TransactionCategoryId, UserId } from '@fin-folio/db';
import { LoggerFactory, type LoggerService } from '@fin-folio/o11y/nestjs';
import { Injectable } from '@nestjs/common';
import { AccountsService } from '../accounts/accounts.service';
import { BudgetsService } from '../budgets/budgets.service';
import { CategoriesService } from '../categories/categories.service';
import type { CategoryResponse } from '../categories/categories.types';
import { formatCentsToDecimal, parseDecimalToCents } from '../common/money.utils';
import { LoansService } from '../loans/loans.service';
import { TransactionsService } from '../transactions/transactions.service';
import type { AssistantToolDefinition } from './llm-provider.interface';

const MONTH_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;
const DEFAULT_RECENT_LIMIT = 10;
const MAX_RECENT_LIMIT = 20;

export const ASSISTANT_TOOL_NAMES = [
  'get_monthly_summary',
  'get_category_expenses',
  'get_budget_status',
  'get_loans_and_emis',
  'get_accounts_and_net_worth',
  'get_recent_transactions',
] as const;

export type AssistantToolName = (typeof ASSISTANT_TOOL_NAMES)[number];

export function formatMoneyWithCurrency(decimalAmount: string, currency: string): string {
  const cents = parseDecimalToCents(decimalAmount);
  return `${formatCentsToDecimal(cents)} ${currency}`;
}

export function formatMinorUnitsWithCurrency(
  minorUnits: bigint | number,
  currency: string,
): string {
  const cents = typeof minorUnits === 'bigint' ? minorUnits : BigInt(Math.round(minorUnits));
  return `${formatCentsToDecimal(cents)} ${currency}`;
}

function getCurrentUtcMonth(): string {
  const now = new Date();
  const year = String(now.getUTCFullYear());
  const month = String(now.getUTCMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

function getMonthDateRange(month: string): { fromDate: string; toDate: string } {
  const [yearStr, monthStr] = month.split('-');
  const year = Number(yearStr);
  const monthNum = Number(monthStr);
  const lastDay = new Date(Date.UTC(year, monthNum, 0)).getUTCDate();
  return {
    fromDate: `${month}-01`,
    toDate: `${month}-${String(lastDay).padStart(2, '0')}`,
  };
}

function parseOptionalMonth(
  raw: unknown,
): { ok: true; value: string | undefined } | { ok: false; error: string } {
  if (raw === undefined || raw === null || raw === '') {
    return { ok: true, value: undefined };
  }
  if (typeof raw !== 'string' || !MONTH_PATTERN.test(raw.trim())) {
    return {
      ok: false,
      error: 'Invalid "month" argument. Expected format YYYY-MM (e.g. 2026-12).',
    };
  }
  return { ok: true, value: raw.trim() };
}

function collectMatchedCategoryIds(
  categories: CategoryResponse[],
  categoryName: string,
): Set<TransactionCategoryId> {
  const needle = categoryName.trim().toLowerCase();
  const childrenByParent = new Map<TransactionCategoryId, TransactionCategoryId[]>();

  for (const cat of categories) {
    if (cat.parentCategoryId !== null) {
      const list = childrenByParent.get(cat.parentCategoryId) ?? [];
      list.push(cat.id);
      childrenByParent.set(cat.parentCategoryId, list);
    }
  }

  const matched = new Set<TransactionCategoryId>();
  const stack: TransactionCategoryId[] = [];

  for (const cat of categories) {
    if (cat.name.toLowerCase().includes(needle)) {
      stack.push(cat.id);
    }
  }

  while (stack.length > 0) {
    const current = stack.pop()!;
    if (matched.has(current)) continue;
    matched.add(current);
    const children = childrenByParent.get(current);
    if (children) {
      for (const childId of children) {
        if (!matched.has(childId)) {
          stack.push(childId);
        }
      }
    }
  }

  return matched;
}

@Injectable()
export class AssistantToolsService {
  private readonly logger: LoggerService;

  constructor(
    private readonly accountsService: AccountsService,
    private readonly transactionsService: TransactionsService,
    private readonly budgetsService: BudgetsService,
    private readonly loansService: LoansService,
    private readonly categoriesService: CategoriesService,
    loggerFactory: LoggerFactory,
  ) {
    this.logger = loggerFactory.create(AssistantToolsService.name);
  }

  getToolDefinitions(): AssistantToolDefinition[] {
    return [
      {
        name: 'get_monthly_summary',
        description:
          'Get the user monthly income, expenses, net savings, savings rate, and category totals (grouped by currency, excluding own-account transfers). Defaults to the current UTC month.',
        parameters: {
          type: 'object',
          properties: {
            month: {
              type: 'string',
              description:
                'Optional month in YYYY-MM format (e.g. "2026-12"). Defaults to current UTC month.',
            },
          },
        },
      },
      {
        name: 'get_category_expenses',
        description:
          'Get detailed category-wise expense breakdown for a month. Optionally filter by a category name (case-insensitive, includes subcategories) to see matching totals and transactions.',
        parameters: {
          type: 'object',
          properties: {
            month: {
              type: 'string',
              description:
                'Optional month in YYYY-MM format (e.g. "2026-12"). Defaults to current UTC month.',
            },
            categoryName: {
              type: 'string',
              description: 'Optional category name filter (e.g. "Food", "Groceries", "Rent").',
            },
          },
        },
      },
      {
        name: 'get_budget_status',
        description:
          'Get the user monthly budget status (overall and category budgets) AND custom/event multi-month budgets (e.g. Wedding, trips, renovations), including limits, spent amounts, remaining amounts, percent used, date ranges, and on_track/warning/exceeded health counts.',
        parameters: {
          type: 'object',
          properties: {
            month: {
              type: 'string',
              description:
                'Optional month in YYYY-MM format (e.g. "2026-12"). Defaults to current UTC month.',
            },
          },
        },
      },
      {
        name: 'get_loans_and_emis',
        description:
          'Get the user loans summary (total outstanding debt, monthly EMI total, upcoming EMI due dates) and detailed loan list with interest rates, principal, and repayment progress.',
        parameters: {
          type: 'object',
          properties: {
            status: {
              type: 'string',
              description: 'Optional filter for loan status: "active", "paid_off", or "closed".',
              enum: ['active', 'paid_off', 'closed'],
            },
          },
        },
      },
      {
        name: 'get_accounts_and_net_worth',
        description:
          'Get the user financial accounts (savings, current, wallets, investments, credit cards, loans) and multi-currency Assets, Liabilities, and Net Worth summary.',
        parameters: {
          type: 'object',
          properties: {
            includeInactive: {
              type: 'boolean',
              description: 'Set true to include archived/inactive accounts. Defaults to false.',
            },
          },
        },
      },
      {
        name: 'get_recent_transactions',
        description:
          'Get recent transactions for the user with optional filters for count (max 20), type (income, expense, or transfer), search text, and month.',
        parameters: {
          type: 'object',
          properties: {
            limit: {
              type: 'integer',
              description: 'Number of transactions to return (1 to 20, default 10).',
            },
            type: {
              type: 'string',
              description: 'Optional transaction type filter: "income", "expense", or "transfer".',
              enum: ['income', 'expense', 'transfer'],
            },
            search: {
              type: 'string',
              description: 'Optional text to search in payee, description, or note.',
            },
            month: {
              type: 'string',
              description: 'Optional month filter in YYYY-MM format (e.g. "2026-12").',
            },
          },
        },
      },
    ];
  }

  async executeTool(
    userId: UserId,
    toolName: string,
    rawArgs: Record<string, unknown>,
  ): Promise<Record<string, unknown>> {
    try {
      switch (toolName) {
        case 'get_monthly_summary':
          return await this.getMonthlySummary(userId, rawArgs);
        case 'get_category_expenses':
          return await this.getCategoryExpenses(userId, rawArgs);
        case 'get_budget_status':
          return await this.getBudgetStatus(userId, rawArgs);
        case 'get_loans_and_emis':
          return await this.getLoansAndEmis(userId, rawArgs);
        case 'get_accounts_and_net_worth':
          return await this.getAccountsAndNetWorth(userId, rawArgs);
        case 'get_recent_transactions':
          return await this.getRecentTransactions(userId, rawArgs);
        default:
          return {
            error: `Unknown or disallowed tool: "${toolName}"`,
            allowedTools: [...ASSISTANT_TOOL_NAMES],
          };
      }
    } catch (err: unknown) {
      this.logger.warn('Assistant tool execution failed', {
        userId,
        toolName,
        error: err instanceof Error ? err.message : String(err),
      });
      return {
        error: `Failed to execute tool "${toolName}"`,
      };
    }
  }

  private async getMonthlySummary(
    userId: UserId,
    args: Record<string, unknown>,
  ): Promise<Record<string, unknown>> {
    const parsedMonth = parseOptionalMonth(args.month);
    if (!parsedMonth.ok) {
      return { error: parsedMonth.error };
    }

    const summary = await this.transactionsService.getMonthlySummary(userId, {
      month: parsedMonth.value,
    });

    return {
      month: summary.month,
      fromDate: summary.fromDate,
      toDate: summary.toDate,
      currencies: summary.currencies.map(curr => ({
        currency: curr.currency,
        totalIncome: formatMoneyWithCurrency(curr.totalIncome, curr.currency),
        totalExpenses: formatMoneyWithCurrency(curr.totalExpenses, curr.currency),
        netSavings: formatMoneyWithCurrency(curr.netSavings, curr.currency),
        savingsRatePct: curr.savingsRate,
        transactionCount: curr.transactionCount,
        expensesByCategory: curr.expensesByCategory.map(cat => ({
          categoryName: cat.categoryName,
          total: formatMoneyWithCurrency(cat.total, curr.currency),
          transactionCount: cat.count,
        })),
        incomeByCategory: curr.incomeByCategory.map(cat => ({
          categoryName: cat.categoryName,
          total: formatMoneyWithCurrency(cat.total, curr.currency),
          transactionCount: cat.count,
        })),
      })),
    };
  }

  private async getCategoryExpenses(
    userId: UserId,
    args: Record<string, unknown>,
  ): Promise<Record<string, unknown>> {
    const parsedMonth = parseOptionalMonth(args.month);
    if (!parsedMonth.ok) {
      return { error: parsedMonth.error };
    }

    const categoryName =
      typeof args.categoryName === 'string' && args.categoryName.trim().length > 0
        ? args.categoryName.trim()
        : undefined;

    const month = parsedMonth.value ?? getCurrentUtcMonth();
    const [summary, categoriesResult] = await Promise.all([
      this.transactionsService.getMonthlySummary(userId, { month }),
      this.categoriesService.list(userId, { view: 'flat', scope: 'all' }),
    ]);

    const flatCategories = categoriesResult.view === 'flat' ? categoriesResult.categories : [];
    const matchedIds = categoryName
      ? collectMatchedCategoryIds(flatCategories, categoryName)
      : null;

    const currencies = summary.currencies.map(curr => {
      const totalExpensesCents = parseDecimalToCents(curr.totalExpenses);
      const filteredExpenses = curr.expensesByCategory.filter(item => {
        if (!categoryName) return true;
        if (item.categoryId !== null && matchedIds?.has(item.categoryId)) {
          return true;
        }
        return item.categoryName.toLowerCase().includes(categoryName.toLowerCase());
      });

      return {
        currency: curr.currency,
        totalMonthlyExpenses: formatMoneyWithCurrency(curr.totalExpenses, curr.currency),
        categories: filteredExpenses.map(item => {
          const itemCents = parseDecimalToCents(item.total);
          const shareOfExpensesPct =
            totalExpensesCents > 0n
              ? Number((itemCents * 10000n + totalExpensesCents / 2n) / totalExpensesCents) / 100
              : 0;

          return {
            categoryName: item.categoryName,
            total: formatMoneyWithCurrency(item.total, curr.currency),
            transactionCount: item.count,
            shareOfExpensesPct,
          };
        }),
      };
    });

    if (!categoryName) {
      return {
        month: summary.month,
        fromDate: summary.fromDate,
        toDate: summary.toDate,
        currencies,
      };
    }

    const { fromDate, toDate } = getMonthDateRange(month);
    const txResult = await this.transactionsService.list(userId, {
      fromDate,
      toDate,
      type: 'debit',
      includeTransfers: false,
      page: 1,
      limit: 50,
    });

    const categoryNameById = new Map<string, string>(flatCategories.map(cat => [cat.id, cat.name]));

    const matchingTransactions = txResult.transactions
      .filter(tx => {
        if (tx.categoryId !== null && matchedIds?.has(tx.categoryId)) {
          return true;
        }
        const name = tx.categoryId ? categoryNameById.get(tx.categoryId) : 'Uncategorized';
        return (name ?? '').toLowerCase().includes(categoryName.toLowerCase());
      })
      .slice(0, 15)
      .map(tx => ({
        date: tx.date,
        amount: formatMoneyWithCurrency(tx.amount, tx.currency),
        categoryName:
          (tx.categoryId ? categoryNameById.get(tx.categoryId) : null) ?? 'Uncategorized',
        payee: tx.payee,
        description: tx.description,
        status: tx.status,
      }));

    return {
      month: summary.month,
      fromDate: summary.fromDate,
      toDate: summary.toDate,
      categoryFilter: categoryName,
      currencies,
      matchingTransactions,
    };
  }

  private async getBudgetStatus(
    userId: UserId,
    args: Record<string, unknown>,
  ): Promise<Record<string, unknown>> {
    const parsedMonth = parseOptionalMonth(args.month);
    if (!parsedMonth.ok) {
      return { error: parsedMonth.error };
    }

    const summary = await this.budgetsService.getSummary(userId, {
      month: parsedMonth.value,
    });

    return {
      month: summary.month,
      currencies: summary.currencies.map(curr => ({
        currency: curr.currency,
        overallBudget: curr.overallBudget
          ? {
              limit: formatMoneyWithCurrency(curr.overallBudget.limit, curr.currency),
              spent: formatMoneyWithCurrency(curr.overallBudget.spent, curr.currency),
              remaining: formatMoneyWithCurrency(curr.overallBudget.remaining, curr.currency),
              percentUsed: curr.overallBudget.percentUsed,
              status: curr.overallBudget.status,
            }
          : null,
        totalCategoryBudgeted: formatMoneyWithCurrency(curr.totalCategoryBudgeted, curr.currency),
        totalSpent: formatMoneyWithCurrency(curr.totalSpent, curr.currency),
        onTrackCount: curr.onTrackCount,
        warningCount: curr.warningCount,
        exceededCount: curr.exceededCount,
        budgets: curr.budgets.map(item => ({
          scope: item.categoryId === null ? 'overall' : 'category',
          categoryName: item.categoryName ?? 'Overall',
          limit: formatMoneyWithCurrency(item.limit, item.currency),
          spent: formatMoneyWithCurrency(item.spent, item.currency),
          remaining: formatMoneyWithCurrency(item.remaining, item.currency),
          percentUsed: item.percentUsed,
          status: item.status,
        })),
      })),
      eventBudgets: summary.eventBudgets.map(item => ({
        name: item.name,
        startDate: item.startDate,
        endDate: item.endDate,
        scope: item.categoryId === null ? 'overall' : 'category',
        categoryName: item.categoryName ?? 'Overall',
        currency: item.currency,
        limit: formatMoneyWithCurrency(item.limit, item.currency),
        spent: formatMoneyWithCurrency(item.spent, item.currency),
        remaining: formatMoneyWithCurrency(item.remaining, item.currency),
        percentUsed: item.percentUsed,
        status: item.status,
      })),
    };
  }

  private async getLoansAndEmis(
    userId: UserId,
    args: Record<string, unknown>,
  ): Promise<Record<string, unknown>> {
    const rawStatus = args.status;
    let statusFilter: 'active' | 'paid_off' | 'closed' | undefined;

    if (rawStatus !== undefined && rawStatus !== null && rawStatus !== '') {
      if (rawStatus === 'active' || rawStatus === 'paid_off' || rawStatus === 'closed') {
        statusFilter = rawStatus;
      } else {
        return {
          error: 'Invalid "status" argument. Expected one of: "active", "paid_off", "closed".',
        };
      }
    }

    const includeInactive = statusFilter === 'closed' || statusFilter === 'paid_off';

    const [summary, loans] = await Promise.all([
      this.loansService.getSummary(userId),
      this.loansService.list(userId, { includeInactive }),
    ]);

    const filteredLoans = loans.filter(loan => {
      if (!statusFilter) return true;
      if (statusFilter === 'closed') return !loan.isActive;
      if (statusFilter === 'paid_off') return parseDecimalToCents(loan.outstandingBalance) === 0n;
      return loan.isActive && parseDecimalToCents(loan.outstandingBalance) > 0n;
    });

    return {
      statusFilter: statusFilter ?? 'active_all',
      activeSummaryByCurrency: summary.currencies.map(curr => ({
        currency: curr.currency,
        totalOutstandingDebt: formatMoneyWithCurrency(curr.totalOutstandingDebt, curr.currency),
        totalPrincipal: formatMoneyWithCurrency(curr.totalPrincipal, curr.currency),
        totalPaidPrincipal: formatMoneyWithCurrency(curr.totalPaidPrincipal, curr.currency),
        totalMonthlyEmi: formatMoneyWithCurrency(curr.totalMonthlyEmi, curr.currency),
        activeLoanCount: curr.activeLoanCount,
      })),
      upcomingDues: summary.upcomingDues.map(due => ({
        accountName: due.accountName,
        currency: due.currency,
        emiAmount: formatMoneyWithCurrency(due.emiAmount, due.currency),
        nextDueDate: due.nextDueDate,
        outstandingBalance: formatMoneyWithCurrency(due.outstandingBalance, due.currency),
      })),
      loans: filteredLoans.map(loan => ({
        accountName: loan.accountName,
        institution: loan.institution,
        currency: loan.currency,
        isActive: loan.isActive,
        principalAmount: formatMoneyWithCurrency(loan.principalAmount, loan.currency),
        outstandingBalance: formatMoneyWithCurrency(loan.outstandingBalance, loan.currency),
        paidPrincipal: formatMoneyWithCurrency(loan.paidPrincipal, loan.currency),
        repaymentProgressPct: loan.repaymentProgressPct,
        interestRatePct: loan.interestRate,
        emiAmount: formatMoneyWithCurrency(loan.emiAmount, loan.currency),
        tenureMonths: loan.tenureMonths,
        startDate: loan.startDate,
        nextDueDate: loan.nextDueDate,
      })),
    };
  }

  private async getAccountsAndNetWorth(
    userId: UserId,
    args: Record<string, unknown>,
  ): Promise<Record<string, unknown>> {
    const includeInactive = args.includeInactive === true;

    const [summary, accounts] = await Promise.all([
      this.accountsService.getSummary(userId),
      this.accountsService.list(userId, { includeInactive }),
    ]);

    return {
      totalActiveAccounts: summary.totalActiveAccounts,
      netWorthByCurrency: summary.currencies.map(curr => ({
        currency: curr.currency,
        totalAssets: formatMoneyWithCurrency(curr.totalAssets, curr.currency),
        totalLiabilities: formatMoneyWithCurrency(curr.totalLiabilities, curr.currency),
        netWorth: formatMoneyWithCurrency(curr.netWorth, curr.currency),
        accountCount: curr.accountCount,
        assetCount: curr.assetCount,
        liabilityCount: curr.liabilityCount,
      })),
      accounts: accounts.map(acc => ({
        name: acc.name,
        type: acc.type,
        currency: acc.currency,
        balance: formatMoneyWithCurrency(acc.balance, acc.currency),
        creditLimit: acc.creditLimit
          ? formatMoneyWithCurrency(acc.creditLimit, acc.currency)
          : null,
        institutionName: acc.institutionName,
        isActive: acc.isActive,
      })),
    };
  }

  private async getRecentTransactions(
    userId: UserId,
    args: Record<string, unknown>,
  ): Promise<Record<string, unknown>> {
    const parsedMonth = parseOptionalMonth(args.month);
    if (!parsedMonth.ok) {
      return { error: parsedMonth.error };
    }

    let limit = DEFAULT_RECENT_LIMIT;
    if (args.limit !== undefined && args.limit !== null) {
      const num = typeof args.limit === 'number' ? args.limit : Number(args.limit);
      if (!Number.isFinite(num) || num < 1) {
        return { error: 'Invalid "limit" argument. Expected an integer between 1 and 20.' };
      }
      limit = Math.min(MAX_RECENT_LIMIT, Math.floor(num));
    }

    const rawType = args.type;
    let typeFilter: 'income' | 'expense' | 'transfer' | undefined;
    if (rawType !== undefined && rawType !== null && rawType !== '') {
      if (rawType === 'income' || rawType === 'expense' || rawType === 'transfer') {
        typeFilter = rawType;
      } else {
        return {
          error: 'Invalid "type" argument. Expected one of: "income", "expense", "transfer".',
        };
      }
    }

    const search =
      typeof args.search === 'string' && args.search.trim().length > 0
        ? args.search.trim()
        : undefined;

    const dateRange = parsedMonth.value ? getMonthDateRange(parsedMonth.value) : undefined;

    const [txResult, accounts, categoriesResult] = await Promise.all([
      this.transactionsService.list(userId, {
        fromDate: dateRange?.fromDate,
        toDate: dateRange?.toDate,
        type: typeFilter === 'income' ? 'credit' : typeFilter === 'expense' ? 'debit' : undefined,
        includeTransfers: typeFilter === 'income' || typeFilter === 'expense' ? false : true,
        search,
        page: 1,
        limit: typeFilter === 'transfer' ? Math.min(limit * 3, 60) : limit,
      }),
      this.accountsService.list(userId, { includeInactive: true }),
      this.categoriesService.list(userId, { view: 'flat', scope: 'all' }),
    ]);

    const accountNameById = new Map<string, string>(accounts.map(acc => [acc.id, acc.name]));
    const flatCategories = categoriesResult.view === 'flat' ? categoriesResult.categories : [];
    const categoryNameById = new Map<string, string>(flatCategories.map(cat => [cat.id, cat.name]));

    const filtered =
      typeFilter === 'transfer'
        ? txResult.transactions.filter(tx => tx.transferTransactionId !== null).slice(0, limit)
        : txResult.transactions.slice(0, limit);

    return {
      count: filtered.length,
      totalMatching: typeFilter === 'transfer' ? filtered.length : txResult.pagination.total,
      transactions: filtered.map(tx => ({
        date: tx.date,
        kind:
          tx.transferTransactionId !== null
            ? 'transfer'
            : tx.type === 'credit'
              ? 'income'
              : 'expense',
        direction: tx.type,
        amount: formatMoneyWithCurrency(tx.amount, tx.currency),
        status: tx.status,
        accountName: accountNameById.get(tx.financialAccountId) ?? 'Unknown Account',
        categoryName:
          (tx.categoryId ? categoryNameById.get(tx.categoryId) : null) ?? 'Uncategorized',
        payee: tx.payee,
        description: tx.description,
        note: tx.note,
      })),
    };
  }
}
