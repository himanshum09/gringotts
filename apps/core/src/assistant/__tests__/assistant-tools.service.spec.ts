import { toFinancialAccountId, toTransactionCategoryId, toUserId } from '@fin-folio/db';
import { LoggerFactory } from '@fin-folio/o11y/nestjs';
import { Test } from '@nestjs/testing';
import { AccountsService } from '../../accounts/accounts.service';
import { BudgetsService } from '../../budgets/budgets.service';
import { CategoriesService } from '../../categories/categories.service';
import { LoansService } from '../../loans/loans.service';
import { TransactionsService } from '../../transactions/transactions.service';
import {
  ASSISTANT_TOOL_NAMES,
  AssistantToolsService,
  formatMinorUnitsWithCurrency,
  formatMoneyWithCurrency,
} from '../assistant-tools.service';

const USER_A = toUserId('01950000-0000-7000-8000-000000000001');
const CAT_FOOD = toTransactionCategoryId('01950000-0000-7000-8000-000000000201');
const CAT_GROCERIES = toTransactionCategoryId('01950000-0000-7000-8000-000000000202');
const ACC_SAVINGS = toFinancialAccountId('01950000-0000-7000-8000-000000000301');

const NOW = new Date('2026-12-10T10:00:00.000Z');

describe('AssistantToolsService', () => {
  let service: AssistantToolsService;
  let accountsService: { getSummary: jest.Mock; list: jest.Mock };
  let transactionsService: { getMonthlySummary: jest.Mock; list: jest.Mock };
  let budgetsService: { getSummary: jest.Mock };
  let loansService: { getSummary: jest.Mock; list: jest.Mock };
  let categoriesService: { list: jest.Mock };

  beforeEach(async () => {
    accountsService = { getSummary: jest.fn(), list: jest.fn() };
    transactionsService = { getMonthlySummary: jest.fn(), list: jest.fn() };
    budgetsService = { getSummary: jest.fn() };
    loansService = { getSummary: jest.fn(), list: jest.fn() };
    categoriesService = { list: jest.fn() };

    const mockLogger = {
      info: jest.fn(),
      debug: jest.fn(),
      warn: jest.fn(),
      error: jest.fn(),
    };

    const moduleRef = await Test.createTestingModule({
      providers: [
        AssistantToolsService,
        { provide: AccountsService, useValue: accountsService },
        { provide: TransactionsService, useValue: transactionsService },
        { provide: BudgetsService, useValue: budgetsService },
        { provide: LoansService, useValue: loansService },
        { provide: CategoriesService, useValue: categoriesService },
        { provide: LoggerFactory, useValue: { create: () => mockLogger } },
      ],
    }).compile();

    service = moduleRef.get(AssistantToolsService);
  });

  describe('money formatting helpers', () => {
    it('formats decimal amounts and minor-unit amounts with explicit currency codes', () => {
      expect(formatMoneyWithCurrency('1500.00', 'INR')).toBe('1500.00 INR');
      expect(formatMoneyWithCurrency('-250.5', 'USD')).toBe('-250.50 USD');
      expect(formatMinorUnitsWithCurrency(150000n, 'INR')).toBe('1500.00 INR');
      expect(formatMinorUnitsWithCurrency(12345, 'USD')).toBe('123.45 USD');
    });
  });

  describe('getToolDefinitions', () => {
    it('exposes all 6 read-only tools and never includes userId in any parameter schema', () => {
      const definitions = service.getToolDefinitions();
      expect(definitions.map(d => d.name)).toEqual([...ASSISTANT_TOOL_NAMES]);

      for (const def of definitions) {
        expect(def.parameters.properties).not.toHaveProperty('userId');
        expect(def.parameters.properties).not.toHaveProperty('userIdentityId');
      }
    });
  });

  describe('executeTool', () => {
    it('rejects unknown tool names cleanly without throwing', async () => {
      const result = await service.executeTool(USER_A, 'delete_all_accounts', {});
      expect(result).toEqual({
        error: 'Unknown or disallowed tool: "delete_all_accounts"',
        allowedTools: [...ASSISTANT_TOOL_NAMES],
      });
    });

    it('validates month format and returns structured error for invalid month', async () => {
      const result = await service.executeTool(USER_A, 'get_monthly_summary', {
        month: 'December 2026',
      });
      expect(result).toEqual({
        error: 'Invalid "month" argument. Expected format YYYY-MM (e.g. 2026-12).',
      });
      expect(transactionsService.getMonthlySummary).not.toHaveBeenCalled();
    });

    it('forwards server-side userId to TransactionsService.getMonthlySummary and formats currency', async () => {
      transactionsService.getMonthlySummary.mockResolvedValue({
        month: '2026-12',
        fromDate: '2026-12-01',
        toDate: '2026-12-31',
        currencies: [
          {
            currency: 'INR',
            totalIncome: '100000.00',
            totalExpenses: '35000.50',
            netSavings: '64999.50',
            savingsRate: 65,
            transactionCount: 12,
            expensesByCategory: [
              {
                categoryId: CAT_FOOD,
                categoryName: 'Food',
                categoryIcon: null,
                categoryColor: null,
                total: '12000.00',
                count: 5,
              },
            ],
            incomeByCategory: [],
          },
        ],
      });

      // Even if a malicious prompt tries to pass a different userId in args, it is ignored
      const result = await service.executeTool(USER_A, 'get_monthly_summary', {
        month: '2026-12',
        userId: 'other-user-id',
      });

      expect(transactionsService.getMonthlySummary).toHaveBeenCalledWith(USER_A, {
        month: '2026-12',
      });
      expect(result).toMatchObject({
        month: '2026-12',
        currencies: [
          {
            currency: 'INR',
            totalIncome: '100000.00 INR',
            totalExpenses: '35000.50 INR',
            netSavings: '64999.50 INR',
            savingsRatePct: 65,
            expensesByCategory: [
              { categoryName: 'Food', total: '12000.00 INR', transactionCount: 5 },
            ],
          },
        ],
      });
    });

    it('executes get_category_expenses with parent->subcategory filtering and matching transactions', async () => {
      transactionsService.getMonthlySummary.mockResolvedValue({
        month: '2026-12',
        fromDate: '2026-12-01',
        toDate: '2026-12-31',
        currencies: [
          {
            currency: 'INR',
            totalIncome: '50000.00',
            totalExpenses: '10000.00',
            netSavings: '40000.00',
            savingsRate: 80,
            transactionCount: 4,
            expensesByCategory: [
              {
                categoryId: CAT_GROCERIES,
                categoryName: 'Groceries',
                categoryIcon: null,
                categoryColor: null,
                total: '4000.00',
                count: 2,
              },
              {
                categoryId: null,
                categoryName: 'Rent',
                categoryIcon: null,
                categoryColor: null,
                total: '6000.00',
                count: 1,
              },
            ],
            incomeByCategory: [],
          },
        ],
      });

      categoriesService.list.mockResolvedValue({
        view: 'flat',
        categories: [
          {
            id: CAT_FOOD,
            name: 'Food',
            icon: null,
            color: null,
            isSystem: true,
            parentCategoryId: null,
            createdAt: NOW,
            updatedAt: NOW,
          },
          {
            id: CAT_GROCERIES,
            name: 'Groceries',
            icon: null,
            color: null,
            isSystem: true,
            parentCategoryId: CAT_FOOD,
            createdAt: NOW,
            updatedAt: NOW,
          },
        ],
      });

      transactionsService.list.mockResolvedValue({
        transactions: [
          {
            id: 'tx-1',
            financialAccountId: ACC_SAVINGS,
            categoryId: CAT_GROCERIES,
            transferTransactionId: null,
            amount: '2500.00',
            currency: 'INR',
            type: 'debit',
            status: 'posted',
            payee: 'BigBasket',
            description: 'Weekly groceries',
            note: null,
            referenceId: null,
            date: '2026-12-05',
            createdAt: NOW,
            updatedAt: NOW,
          },
        ],
        pagination: { page: 1, limit: 50, total: 1, totalPages: 1 },
      });

      const result = await service.executeTool(USER_A, 'get_category_expenses', {
        month: '2026-12',
        categoryName: 'food',
      });

      expect(result).toMatchObject({
        month: '2026-12',
        categoryFilter: 'food',
        currencies: [
          {
            currency: 'INR',
            totalMonthlyExpenses: '10000.00 INR',
            categories: [
              {
                categoryName: 'Groceries',
                total: '4000.00 INR',
                transactionCount: 2,
                shareOfExpensesPct: 40,
              },
            ],
          },
        ],
        matchingTransactions: [
          {
            date: '2026-12-05',
            amount: '2500.00 INR',
            categoryName: 'Groceries',
            payee: 'BigBasket',
          },
        ],
      });
    });

    it('executes get_budget_status and formats amounts with currency including eventBudgets', async () => {
      budgetsService.getSummary.mockResolvedValue({
        month: '2026-12',
        currencies: [
          {
            currency: 'INR',
            overallBudget: {
              id: 'b-1',
              categoryId: null,
              categoryName: null,
              categoryIcon: null,
              categoryColor: null,
              periodType: 'monthly',
              name: null,
              month: '2026-12',
              startDate: null,
              endDate: null,
              currency: 'INR',
              limit: '50000.00',
              spent: '42000.00',
              remaining: '8000.00',
              percentUsed: 84,
              status: 'warning',
              createdAt: NOW,
              updatedAt: NOW,
            },
            totalCategoryBudgeted: '15000.00',
            totalSpent: '42000.00',
            onTrackCount: 0,
            warningCount: 1,
            exceededCount: 0,
            budgets: [
              {
                id: 'b-1',
                categoryId: null,
                categoryName: null,
                categoryIcon: null,
                categoryColor: null,
                periodType: 'monthly',
                name: null,
                month: '2026-12',
                startDate: null,
                endDate: null,
                currency: 'INR',
                limit: '50000.00',
                spent: '42000.00',
                remaining: '8000.00',
                percentUsed: 84,
                status: 'warning',
                createdAt: NOW,
                updatedAt: NOW,
              },
            ],
          },
        ],
        eventBudgets: [
          {
            id: 'b-event-1',
            categoryId: CAT_FOOD,
            categoryName: 'Wedding',
            categoryIcon: null,
            categoryColor: null,
            periodType: 'custom',
            name: 'Wedding 2026',
            month: null,
            startDate: '2026-11-01',
            endDate: '2027-01-31',
            currency: 'INR',
            limit: '500000.00',
            spent: '125000.00',
            remaining: '375000.00',
            percentUsed: 25,
            status: 'on_track',
            createdAt: NOW,
            updatedAt: NOW,
          },
        ],
      });

      const result = await service.executeTool(USER_A, 'get_budget_status', { month: '2026-12' });
      expect(budgetsService.getSummary).toHaveBeenCalledWith(USER_A, { month: '2026-12' });
      expect(result).toMatchObject({
        month: '2026-12',
        currencies: [
          {
            currency: 'INR',
            overallBudget: {
              limit: '50000.00 INR',
              spent: '42000.00 INR',
              remaining: '8000.00 INR',
              percentUsed: 84,
              status: 'warning',
            },
            warningCount: 1,
          },
        ],
        eventBudgets: [
          {
            name: 'Wedding 2026',
            startDate: '2026-11-01',
            endDate: '2027-01-31',
            scope: 'category',
            categoryName: 'Wedding',
            currency: 'INR',
            limit: '500000.00 INR',
            spent: '125000.00 INR',
            remaining: '375000.00 INR',
            percentUsed: 25,
            status: 'on_track',
          },
        ],
      });
    });

    it('executes get_loans_and_emis and filters by status', async () => {
      loansService.getSummary.mockResolvedValue({
        currencies: [
          {
            currency: 'INR',
            totalOutstandingDebt: '300000.00',
            totalPrincipal: '500000.00',
            totalPaidPrincipal: '200000.00',
            totalMonthlyEmi: '12500.00',
            activeLoanCount: 1,
          },
        ],
        upcomingDues: [
          {
            loanId: 'loan-1',
            financialAccountId: ACC_SAVINGS,
            accountName: 'Home Loan',
            currency: 'INR',
            emiAmount: '12500.00',
            nextDueDate: '2027-01-05',
            outstandingBalance: '300000.00',
          },
        ],
      });

      loansService.list.mockResolvedValue([
        {
          id: 'loan-1',
          financialAccountId: ACC_SAVINGS,
          accountName: 'Home Loan',
          institution: 'HDFC',
          currency: 'INR',
          accountBalance: '-300000.00',
          isActive: true,
          principalAmount: '500000.00',
          interestRate: '8.50',
          emiAmount: '12500.00',
          tenureMonths: 60,
          startDate: '2025-01-05',
          nextDueDate: '2027-01-05',
          outstandingBalance: '300000.00',
          paidPrincipal: '200000.00',
          repaymentProgressPct: 40,
          createdAt: NOW,
          updatedAt: NOW,
        },
      ]);

      const result = await service.executeTool(USER_A, 'get_loans_and_emis', { status: 'active' });
      expect(loansService.getSummary).toHaveBeenCalledWith(USER_A);
      expect(loansService.list).toHaveBeenCalledWith(USER_A, { includeInactive: false });
      expect(result).toMatchObject({
        statusFilter: 'active',
        activeSummaryByCurrency: [
          {
            currency: 'INR',
            totalOutstandingDebt: '300000.00 INR',
            totalMonthlyEmi: '12500.00 INR',
          },
        ],
        loans: [
          {
            accountName: 'Home Loan',
            outstandingBalance: '300000.00 INR',
            emiAmount: '12500.00 INR',
          },
        ],
      });
    });

    it('executes get_accounts_and_net_worth', async () => {
      accountsService.getSummary.mockResolvedValue({
        totalActiveAccounts: 2,
        currencies: [
          {
            currency: 'INR',
            totalAssets: '150000.00',
            totalLiabilities: '20000.00',
            netWorth: '130000.00',
            accountCount: 2,
            assetCount: 1,
            liabilityCount: 1,
            byType: {},
          },
        ],
      });
      accountsService.list.mockResolvedValue([
        {
          id: ACC_SAVINGS,
          name: 'Main Savings',
          type: 'savings_account',
          currency: 'INR',
          balance: '150000.00',
          creditLimit: null,
          institutionName: 'HDFC',
          isActive: true,
          createdAt: NOW,
          updatedAt: NOW,
        },
      ]);

      const result = await service.executeTool(USER_A, 'get_accounts_and_net_worth', {
        includeInactive: true,
      });

      expect(accountsService.getSummary).toHaveBeenCalledWith(USER_A);
      expect(accountsService.list).toHaveBeenCalledWith(USER_A, { includeInactive: true });
      expect(result).toMatchObject({
        totalActiveAccounts: 2,
        netWorthByCurrency: [
          {
            currency: 'INR',
            totalAssets: '150000.00 INR',
            totalLiabilities: '20000.00 INR',
            netWorth: '130000.00 INR',
          },
        ],
        accounts: [{ name: 'Main Savings', balance: '150000.00 INR' }],
      });
    });

    it('executes get_recent_transactions with limit cap and enriched account/category names', async () => {
      transactionsService.list.mockResolvedValue({
        transactions: [
          {
            id: 'tx-1',
            financialAccountId: ACC_SAVINGS,
            categoryId: CAT_FOOD,
            transferTransactionId: null,
            amount: '450.00',
            currency: 'INR',
            type: 'debit',
            status: 'posted',
            payee: 'Blue Tokai',
            description: 'Coffee',
            note: null,
            referenceId: null,
            date: '2026-12-09',
            createdAt: NOW,
            updatedAt: NOW,
          },
        ],
        pagination: { page: 1, limit: 20, total: 1, totalPages: 1 },
      });
      accountsService.list.mockResolvedValue([
        {
          id: ACC_SAVINGS,
          name: 'Main Savings',
          type: 'savings_account',
          currency: 'INR',
          balance: '50000.00',
          creditLimit: null,
          institutionName: null,
          isActive: true,
          createdAt: NOW,
          updatedAt: NOW,
        },
      ]);
      categoriesService.list.mockResolvedValue({
        view: 'flat',
        categories: [
          {
            id: CAT_FOOD,
            name: 'Food',
            icon: null,
            color: null,
            isSystem: true,
            parentCategoryId: null,
            createdAt: NOW,
            updatedAt: NOW,
          },
        ],
      });

      const result = await service.executeTool(USER_A, 'get_recent_transactions', {
        limit: 99,
        type: 'expense',
        search: 'Coffee',
      });

      expect(transactionsService.list).toHaveBeenCalledWith(
        USER_A,
        expect.objectContaining({
          type: 'debit',
          includeTransfers: false,
          search: 'Coffee',
          page: 1,
          limit: 20,
        }),
      );
      expect(result).toMatchObject({
        count: 1,
        transactions: [
          {
            date: '2026-12-09',
            kind: 'expense',
            amount: '450.00 INR',
            accountName: 'Main Savings',
            categoryName: 'Food',
            payee: 'Blue Tokai',
          },
        ],
      });
    });

    it('catches domain service errors and returns a structured error object', async () => {
      accountsService.getSummary.mockRejectedValue(new Error('DB connection lost'));
      accountsService.list.mockResolvedValue([]);

      const result = await service.executeTool(USER_A, 'get_accounts_and_net_worth', {});
      expect(result).toEqual({
        error: 'Failed to execute tool "get_accounts_and_net_worth"',
      });
    });
  });
});
