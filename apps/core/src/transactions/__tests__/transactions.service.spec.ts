import {
  toFinancialAccountId,
  toTransactionCategoryId,
  toTransactionId,
  toUserId,
} from '@fin-folio/db';
import { LoggerFactory } from '@fin-folio/o11y/nestjs';
import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AccountsRepository } from '../../accounts/accounts.repository';
import type { AccountRecord } from '../../accounts/accounts.types';
import { CategoriesRepository } from '../../categories/categories.repository';
import type { CategoryRecord } from '../../categories/categories.types';
import type { DbExecutor } from '../../common/db.types';
import { TransactionsRepository } from '../transactions.repository';
import {
  createTransactionSchema,
  createTransferSchema,
  isValidCalendarDate,
  listTransactionsQuerySchema,
  monthlySummaryQuerySchema,
  transactionIdParamSchema,
  updateTransactionSchema,
} from '../transactions.schemas';
import {
  computeBalanceEffectCents,
  computeSavingsRate,
  TransactionsService,
} from '../transactions.service';
import type { TransactionRecord } from '../transactions.types';

const USER_A = toUserId('01950000-0000-7000-8000-000000000001');
const USER_B = toUserId('01950000-0000-7000-8000-000000000002');
const ACCOUNT_1 = toFinancialAccountId('01950000-0000-7000-8000-000000000101');
const ACCOUNT_2 = toFinancialAccountId('01950000-0000-7000-8000-000000000102');
const CATEGORY_SYS = toTransactionCategoryId('01950000-0000-7000-8000-000000000201');
const CATEGORY_OTHER_USER = toTransactionCategoryId('01950000-0000-7000-8000-000000000202');
const TX_1 = toTransactionId('01950000-0000-7000-8000-000000000301');
const TX_2 = toTransactionId('01950000-0000-7000-8000-000000000302');

const NOW = new Date('2026-12-06T12:00:00.000Z');

function makeAccount(overrides: Partial<AccountRecord> = {}): AccountRecord {
  return {
    id: ACCOUNT_1,
    userIdentityId: USER_A,
    name: 'HDFC Savings',
    type: 'savings_account',
    currency: 'INR',
    creditLimit: null,
    balance: '10000.00',
    institutionName: 'HDFC Bank',
    isActive: true,
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  };
}

function makeCategory(overrides: Partial<CategoryRecord> = {}): CategoryRecord {
  return {
    id: CATEGORY_SYS,
    userIdentityId: null,
    name: 'Food & Dining',
    icon: 'utensils',
    color: '#F59E0B',
    isSystem: true,
    parentCategoryId: null,
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  };
}

function makeTransaction(overrides: Partial<TransactionRecord> = {}): TransactionRecord {
  return {
    id: TX_1,
    financialAccountId: ACCOUNT_1,
    userIdentityId: USER_A,
    categoryId: CATEGORY_SYS,
    transferTransactionId: null,
    amount: '250.00',
    currency: 'INR',
    type: 'debit',
    status: 'posted',
    payee: 'Swiggy',
    description: 'Dinner order',
    note: null,
    referenceId: null,
    date: '2026-12-06',
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  };
}

function createLoggerFactoryMock(): LoggerFactory {
  return {
    create: jest.fn(() => ({
      debug: jest.fn(),
      info: jest.fn(),
      warn: jest.fn(),
      error: jest.fn(),
    })),
  } as unknown as LoggerFactory;
}

async function buildTransactionsService() {
  const fakeTx = {} as DbExecutor;
  const txRepoMock = {
    fakeTx,
    transaction: jest.fn(async <T>(fn: (tx: DbExecutor) => Promise<T>): Promise<T> => fn(fakeTx)),
    findPaginatedByUser: jest.fn(),
    findByIdAndUser: jest.fn(),
    create: jest.fn(),
    updateByIdAndUser: jest.fn(),
    deleteByIdAndUser: jest.fn(),
    findPostedNonTransferByMonth: jest.fn(),
  };

  const accountsRepoMock = {
    findByIdAndUser: jest.fn(),
    adjustBalanceByIdAndUser: jest.fn(),
  };

  const categoriesRepoMock = {
    findById: jest.fn(),
  };

  const moduleRef = await Test.createTestingModule({
    providers: [
      TransactionsService,
      { provide: TransactionsRepository, useValue: txRepoMock },
      { provide: AccountsRepository, useValue: accountsRepoMock },
      { provide: CategoriesRepository, useValue: categoriesRepoMock },
      { provide: LoggerFactory, useValue: createLoggerFactoryMock() },
    ],
  }).compile();

  return {
    service: moduleRef.get(TransactionsService),
    txRepoMock,
    accountsRepoMock,
    categoriesRepoMock,
  };
}

describe('Transactions schemas & helpers', () => {
  it('validates real calendar dates and rejects impossible dates', () => {
    expect(isValidCalendarDate('2026-12-06')).toBe(true);
    expect(isValidCalendarDate('2024-02-29')).toBe(true); // leap year
    expect(isValidCalendarDate('2026-02-29')).toBe(false); // non-leap year
    expect(isValidCalendarDate('2026-02-30')).toBe(false);
    expect(isValidCalendarDate('2026-04-31')).toBe(false);
    expect(isValidCalendarDate('2026-13-01')).toBe(false);
  });

  it('parses and normalizes createTransactionSchema', () => {
    const parsed = createTransactionSchema.parse({
      financialAccountId: ACCOUNT_1,
      amount: '150.5',
      currency: 'inr',
      type: 'debit',
      payee: '  Swiggy  ',
      note: '   ',
      date: '2026-12-06',
    });

    expect(parsed.amount).toBe('150.50');
    expect(parsed.currency).toBe('INR');
    expect(parsed.status).toBe('posted');
    expect(parsed.payee).toBe('Swiggy');
    expect(parsed.note).toBeNull();

    expect(() =>
      createTransactionSchema.parse({
        financialAccountId: ACCOUNT_1,
        amount: '0',
        type: 'debit',
        date: '2026-12-06',
      }),
    ).toThrow();

    expect(() =>
      createTransactionSchema.parse({
        financialAccountId: ACCOUNT_1,
        amount: '50.00',
        type: 'debit',
        date: '2026-02-30',
      }),
    ).toThrow();
  });

  it('rejects same-account transfers in createTransferSchema', () => {
    expect(() =>
      createTransferSchema.parse({
        fromAccountId: ACCOUNT_1,
        toAccountId: ACCOUNT_1,
        amount: '100',
        date: '2026-12-06',
      }),
    ).toThrow();
  });

  it('enforces strict fields and at-least-one-field on updateTransactionSchema', () => {
    expect(() => updateTransactionSchema.parse({})).toThrow();
    expect(() => updateTransactionSchema.parse({ unknownField: true })).toThrow();
    expect(updateTransactionSchema.parse({ note: '  Updated  ' })).toEqual({ note: 'Updated' });
  });

  it('validates listTransactionsQuerySchema, monthlySummaryQuerySchema, and param schema', () => {
    const listParsed = listTransactionsQuerySchema.parse({
      includeTransfers: 'false',
      page: '2',
      limit: '10',
      search: '  coffee ',
    });
    expect(listParsed.includeTransfers).toBe(false);
    expect(listParsed.page).toBe(2);
    expect(listParsed.limit).toBe(10);
    expect(listParsed.search).toBe('coffee');

    expect(() =>
      listTransactionsQuerySchema.parse({
        fromDate: '2026-12-10',
        toDate: '2026-12-01',
      }),
    ).toThrow();

    expect(monthlySummaryQuerySchema.parse({ month: '2026-12', currency: 'usd' })).toEqual({
      month: '2026-12',
      currency: 'USD',
    });
    expect(() => monthlySummaryQuerySchema.parse({ month: '2026-13' })).toThrow();
    expect(() => transactionIdParamSchema.parse('not-a-uuid')).toThrow();
  });

  it('computes exact BigInt balance effects for type and status combinations', () => {
    expect(computeBalanceEffectCents('credit', 'posted', '100.50')).toBe(10050n);
    expect(computeBalanceEffectCents('debit', 'posted', '100.50')).toBe(-10050n);
    expect(computeBalanceEffectCents('credit', 'pending', '100.50')).toBe(0n);
    expect(computeBalanceEffectCents('debit', 'pending', '100.50')).toBe(0n);
    expect(computeBalanceEffectCents('credit', 'cancelled', '100.50')).toBe(0n);
    expect(computeBalanceEffectCents('debit', 'cancelled', '100.50')).toBe(0n);
  });

  it('computes rounded savings rates with null when income is zero', () => {
    expect(computeSavingsRate(0n, 0n)).toBeNull();
    expect(computeSavingsRate(50000n, 100000n)).toBe(50);
    expect(computeSavingsRate(10000n, 30000n)).toBe(33.33);
    expect(computeSavingsRate(-5000n, 20000n)).toBe(-25);
  });
});

describe('TransactionsService', () => {
  describe('create', () => {
    it('creates a posted debit transaction, defaults currency, and decrements balance', async () => {
      const { service, txRepoMock, accountsRepoMock, categoriesRepoMock } =
        await buildTransactionsService();
      const account = makeAccount({ currency: 'INR' });
      const created = makeTransaction({ amount: '250.50', type: 'debit', status: 'posted' });

      accountsRepoMock.findByIdAndUser.mockResolvedValue(account);
      categoriesRepoMock.findById.mockResolvedValue(makeCategory());
      txRepoMock.create.mockResolvedValue(created);
      accountsRepoMock.adjustBalanceByIdAndUser.mockResolvedValue(
        makeAccount({ balance: '9749.50' }),
      );

      const result = await service.create(USER_A, {
        financialAccountId: ACCOUNT_1,
        categoryId: CATEGORY_SYS,
        amount: '250.50',
        type: 'debit',
        status: 'posted',
        date: '2026-12-06',
      });

      expect(result.id).toBe(TX_1);
      expect(txRepoMock.create).toHaveBeenCalledWith(
        expect.objectContaining({
          currency: 'INR',
          userIdentityId: USER_A,
          financialAccountId: ACCOUNT_1,
        }),
        txRepoMock.fakeTx,
      );
      expect(accountsRepoMock.adjustBalanceByIdAndUser).toHaveBeenCalledWith(
        ACCOUNT_1,
        USER_A,
        '-250.50',
        txRepoMock.fakeTx,
      );
    });

    it('does not adjust account balance for pending transactions', async () => {
      const { service, txRepoMock, accountsRepoMock } = await buildTransactionsService();
      accountsRepoMock.findByIdAndUser.mockResolvedValue(makeAccount());
      txRepoMock.create.mockResolvedValue(makeTransaction({ status: 'pending', categoryId: null }));

      await service.create(USER_A, {
        financialAccountId: ACCOUNT_1,
        amount: '250.00',
        type: 'debit',
        status: 'pending',
        date: '2026-12-06',
      });

      expect(accountsRepoMock.adjustBalanceByIdAndUser).not.toHaveBeenCalled();
    });

    it('throws BadRequestException when creating on an archived account', async () => {
      const { service, accountsRepoMock } = await buildTransactionsService();
      accountsRepoMock.findByIdAndUser.mockResolvedValue(makeAccount({ isActive: false }));

      await expect(
        service.create(USER_A, {
          financialAccountId: ACCOUNT_1,
          amount: '100.00',
          type: 'debit',
          status: 'posted',
          date: '2026-12-06',
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('throws BadRequestException when category belongs to another user', async () => {
      const { service, accountsRepoMock, categoriesRepoMock } = await buildTransactionsService();
      accountsRepoMock.findByIdAndUser.mockResolvedValue(makeAccount());
      categoriesRepoMock.findById.mockResolvedValue(
        makeCategory({ id: CATEGORY_OTHER_USER, isSystem: false, userIdentityId: USER_B }),
      );

      await expect(
        service.create(USER_A, {
          financialAccountId: ACCOUNT_1,
          categoryId: CATEGORY_OTHER_USER,
          amount: '100.00',
          type: 'debit',
          status: 'posted',
          date: '2026-12-06',
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('maps Postgres unique violation (23505) on referenceId to ConflictException', async () => {
      const { service, txRepoMock, accountsRepoMock } = await buildTransactionsService();
      accountsRepoMock.findByIdAndUser.mockResolvedValue(makeAccount());
      txRepoMock.create.mockRejectedValue({ cause: { code: '23505' } });

      await expect(
        service.create(USER_A, {
          financialAccountId: ACCOUNT_1,
          amount: '100.00',
          type: 'debit',
          status: 'posted',
          referenceId: 'BANK-REF-1',
          date: '2026-12-06',
        }),
      ).rejects.toThrow(ConflictException);
    });
  });

  describe('createTransfer', () => {
    it('rejects same-account and mismatched-currency transfers', async () => {
      const { service, accountsRepoMock } = await buildTransactionsService();

      await expect(
        service.createTransfer(USER_A, {
          fromAccountId: ACCOUNT_1,
          toAccountId: ACCOUNT_1,
          amount: '500.00',
          date: '2026-12-06',
          status: 'posted',
        }),
      ).rejects.toThrow(BadRequestException);

      accountsRepoMock.findByIdAndUser
        .mockResolvedValueOnce(makeAccount({ id: ACCOUNT_1, currency: 'INR' }))
        .mockResolvedValueOnce(makeAccount({ id: ACCOUNT_2, currency: 'USD' }));

      await expect(
        service.createTransfer(USER_A, {
          fromAccountId: ACCOUNT_1,
          toAccountId: ACCOUNT_2,
          amount: '500.00',
          date: '2026-12-06',
          status: 'posted',
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('creates reciprocally linked transfer legs and adjusts both account balances', async () => {
      const { service, txRepoMock, accountsRepoMock } = await buildTransactionsService();
      accountsRepoMock.findByIdAndUser
        .mockResolvedValueOnce(makeAccount({ id: ACCOUNT_1, currency: 'INR' }))
        .mockResolvedValueOnce(makeAccount({ id: ACCOUNT_2, currency: 'INR' }));

      const debitUnlinked = makeTransaction({
        id: TX_1,
        financialAccountId: ACCOUNT_1,
        type: 'debit',
        amount: '1000.00',
        transferTransactionId: null,
      });
      const creditLinked = makeTransaction({
        id: TX_2,
        financialAccountId: ACCOUNT_2,
        type: 'credit',
        amount: '1000.00',
        transferTransactionId: TX_1,
      });
      const debitLinked = { ...debitUnlinked, transferTransactionId: TX_2 };

      txRepoMock.create.mockResolvedValueOnce(debitUnlinked).mockResolvedValueOnce(creditLinked);
      txRepoMock.updateByIdAndUser.mockResolvedValueOnce(debitLinked);
      accountsRepoMock.adjustBalanceByIdAndUser.mockResolvedValue(makeAccount());

      const result = await service.createTransfer(USER_A, {
        fromAccountId: ACCOUNT_1,
        toAccountId: ACCOUNT_2,
        amount: '1000.00',
        date: '2026-12-06',
        status: 'posted',
      });

      expect(result.debitTransaction.transferTransactionId).toBe(TX_2);
      expect(result.creditTransaction.transferTransactionId).toBe(TX_1);
      expect(accountsRepoMock.adjustBalanceByIdAndUser).toHaveBeenNthCalledWith(
        1,
        ACCOUNT_1,
        USER_A,
        '-1000.00',
        txRepoMock.fakeTx,
      );
      expect(accountsRepoMock.adjustBalanceByIdAndUser).toHaveBeenNthCalledWith(
        2,
        ACCOUNT_2,
        USER_A,
        '1000.00',
        txRepoMock.fakeTx,
      );
    });
  });

  describe('update', () => {
    it('moves a posted transaction across accounts and adjusts both balances', async () => {
      const { service, txRepoMock, accountsRepoMock } = await buildTransactionsService();
      const existing = makeTransaction({
        id: TX_1,
        financialAccountId: ACCOUNT_1,
        type: 'debit',
        status: 'posted',
        amount: '300.00',
      });
      const updated = { ...existing, financialAccountId: ACCOUNT_2, amount: '400.00' };

      txRepoMock.findByIdAndUser.mockResolvedValue(existing);
      accountsRepoMock.findByIdAndUser.mockResolvedValue(makeAccount({ id: ACCOUNT_2 }));
      txRepoMock.updateByIdAndUser.mockResolvedValue(updated);
      accountsRepoMock.adjustBalanceByIdAndUser.mockResolvedValue(makeAccount());

      await service.update(USER_A, TX_1, {
        financialAccountId: ACCOUNT_2,
        amount: '400.00',
      });

      expect(accountsRepoMock.adjustBalanceByIdAndUser).toHaveBeenNthCalledWith(
        1,
        ACCOUNT_1,
        USER_A,
        '300.00',
        txRepoMock.fakeTx,
      );
      expect(accountsRepoMock.adjustBalanceByIdAndUser).toHaveBeenNthCalledWith(
        2,
        ACCOUNT_2,
        USER_A,
        '-400.00',
        txRepoMock.fakeTx,
      );
    });

    it('handles pending -> posted status transition delta', async () => {
      const { service, txRepoMock, accountsRepoMock } = await buildTransactionsService();
      const existing = makeTransaction({ status: 'pending', type: 'credit', amount: '500.00' });
      const updated = { ...existing, status: 'posted' as const };

      txRepoMock.findByIdAndUser.mockResolvedValue(existing);
      txRepoMock.updateByIdAndUser.mockResolvedValue(updated);
      accountsRepoMock.adjustBalanceByIdAndUser.mockResolvedValue(makeAccount());

      await service.update(USER_A, TX_1, { status: 'posted' });

      expect(accountsRepoMock.adjustBalanceByIdAndUser).toHaveBeenCalledWith(
        ACCOUNT_1,
        USER_A,
        '500.00',
        txRepoMock.fakeTx,
      );
    });

    it('rejects immutable fields on transfer edits and syncs both legs on valid transfer edits', async () => {
      const { service, txRepoMock, accountsRepoMock } = await buildTransactionsService();
      const debitLeg = makeTransaction({
        id: TX_1,
        financialAccountId: ACCOUNT_1,
        type: 'debit',
        amount: '500.00',
        transferTransactionId: TX_2,
      });
      const creditLeg = makeTransaction({
        id: TX_2,
        financialAccountId: ACCOUNT_2,
        type: 'credit',
        amount: '500.00',
        transferTransactionId: TX_1,
      });

      txRepoMock.findByIdAndUser.mockResolvedValueOnce(debitLeg);
      await expect(service.update(USER_A, TX_1, { type: 'credit' })).rejects.toThrow(
        BadRequestException,
      );

      txRepoMock.findByIdAndUser.mockResolvedValueOnce(debitLeg).mockResolvedValueOnce(creditLeg);
      txRepoMock.updateByIdAndUser
        .mockResolvedValueOnce({ ...debitLeg, amount: '700.00' })
        .mockResolvedValueOnce({ ...creditLeg, amount: '700.00' });
      accountsRepoMock.adjustBalanceByIdAndUser.mockResolvedValue(makeAccount());

      const res = await service.update(USER_A, TX_1, { amount: '700.00' });
      expect(res.transaction.amount).toBe('700.00');
      expect(res.counterpartTransaction?.amount).toBe('700.00');
      expect(accountsRepoMock.adjustBalanceByIdAndUser).toHaveBeenNthCalledWith(
        1,
        ACCOUNT_1,
        USER_A,
        '-200.00',
        txRepoMock.fakeTx,
      );
      expect(accountsRepoMock.adjustBalanceByIdAndUser).toHaveBeenNthCalledWith(
        2,
        ACCOUNT_2,
        USER_A,
        '200.00',
        txRepoMock.fakeTx,
      );
    });
  });

  describe('remove', () => {
    it('deletes a normal posted transaction and reverses its balance effect', async () => {
      const { service, txRepoMock, accountsRepoMock } = await buildTransactionsService();
      const existing = makeTransaction({ type: 'debit', status: 'posted', amount: '125.00' });

      txRepoMock.findByIdAndUser.mockResolvedValue(existing);
      txRepoMock.deleteByIdAndUser.mockResolvedValue(existing);
      accountsRepoMock.adjustBalanceByIdAndUser.mockResolvedValue(makeAccount());

      await service.remove(USER_A, TX_1);

      expect(txRepoMock.deleteByIdAndUser).toHaveBeenCalledWith(TX_1, USER_A, txRepoMock.fakeTx);
      expect(accountsRepoMock.adjustBalanceByIdAndUser).toHaveBeenCalledWith(
        ACCOUNT_1,
        USER_A,
        '125.00',
        txRepoMock.fakeTx,
      );
    });

    it('deletes both transfer legs and reverses both account balances', async () => {
      const { service, txRepoMock, accountsRepoMock } = await buildTransactionsService();
      const debitLeg = makeTransaction({
        id: TX_1,
        financialAccountId: ACCOUNT_1,
        type: 'debit',
        amount: '400.00',
        transferTransactionId: TX_2,
      });
      const creditLeg = makeTransaction({
        id: TX_2,
        financialAccountId: ACCOUNT_2,
        type: 'credit',
        amount: '400.00',
        transferTransactionId: TX_1,
      });

      txRepoMock.findByIdAndUser.mockResolvedValueOnce(debitLeg).mockResolvedValueOnce(creditLeg);
      txRepoMock.deleteByIdAndUser.mockResolvedValueOnce(debitLeg).mockResolvedValueOnce(creditLeg);
      accountsRepoMock.adjustBalanceByIdAndUser.mockResolvedValue(makeAccount());

      await service.remove(USER_A, TX_1);

      expect(txRepoMock.deleteByIdAndUser).toHaveBeenCalledTimes(2);
      expect(accountsRepoMock.adjustBalanceByIdAndUser).toHaveBeenNthCalledWith(
        1,
        ACCOUNT_1,
        USER_A,
        '400.00',
        txRepoMock.fakeTx,
      );
      expect(accountsRepoMock.adjustBalanceByIdAndUser).toHaveBeenNthCalledWith(
        2,
        ACCOUNT_2,
        USER_A,
        '-400.00',
        txRepoMock.fakeTx,
      );
    });
  });

  describe('getMonthlySummary', () => {
    it('aggregates multi-currency income, expenses, savings rate, and uncategorized rows', async () => {
      const { service, txRepoMock } = await buildTransactionsService();
      txRepoMock.findPostedNonTransferByMonth.mockResolvedValue([
        {
          amount: '100000.00',
          currency: 'INR',
          type: 'credit',
          categoryId: CATEGORY_SYS,
          categoryName: 'Salary',
          categoryIcon: 'briefcase',
          categoryColor: '#10B981',
        },
        {
          amount: '15000.50',
          currency: 'INR',
          type: 'debit',
          categoryId: CATEGORY_SYS,
          categoryName: 'Food & Dining',
          categoryIcon: 'utensils',
          categoryColor: '#F59E0B',
        },
        {
          amount: '5000.00',
          currency: 'INR',
          type: 'debit',
          categoryId: null,
          categoryName: null,
          categoryIcon: null,
          categoryColor: null,
        },
        {
          amount: '250.00',
          currency: 'USD',
          type: 'debit',
          categoryId: null,
          categoryName: null,
          categoryIcon: null,
          categoryColor: null,
        },
      ]);

      const summary = await service.getMonthlySummary(USER_A, { month: '2026-02' });

      expect(summary.month).toBe('2026-02');
      expect(summary.fromDate).toBe('2026-02-01');
      expect(summary.toDate).toBe('2026-02-28');
      expect(summary.currencies).toEqual([
        {
          currency: 'INR',
          totalIncome: '100000.00',
          totalExpenses: '20000.50',
          netSavings: '79999.50',
          savingsRate: 80,
          transactionCount: 3,
          expensesByCategory: [
            {
              categoryId: CATEGORY_SYS,
              categoryName: 'Food & Dining',
              categoryIcon: 'utensils',
              categoryColor: '#F59E0B',
              total: '15000.50',
              count: 1,
            },
            {
              categoryId: null,
              categoryName: 'Uncategorized',
              categoryIcon: null,
              categoryColor: null,
              total: '5000.00',
              count: 1,
            },
          ],
          incomeByCategory: [
            {
              categoryId: CATEGORY_SYS,
              categoryName: 'Salary',
              categoryIcon: 'briefcase',
              categoryColor: '#10B981',
              total: '100000.00',
              count: 1,
            },
          ],
        },
        {
          currency: 'USD',
          totalIncome: '0.00',
          totalExpenses: '250.00',
          netSavings: '-250.00',
          savingsRate: null,
          transactionCount: 1,
          expensesByCategory: [
            {
              categoryId: null,
              categoryName: 'Uncategorized',
              categoryIcon: null,
              categoryColor: null,
              total: '250.00',
              count: 1,
            },
          ],
          incomeByCategory: [],
        },
      ]);
    });

    it('returns empty currencies array for an empty month and 404 for unknown accountId', async () => {
      const { service, txRepoMock, accountsRepoMock } = await buildTransactionsService();
      txRepoMock.findPostedNonTransferByMonth.mockResolvedValue([]);

      const empty = await service.getMonthlySummary(USER_A, { month: '2026-01' });
      expect(empty.currencies).toEqual([]);

      accountsRepoMock.findByIdAndUser.mockResolvedValue(null);
      await expect(
        service.getMonthlySummary(USER_A, { month: '2026-01', accountId: ACCOUNT_1 }),
      ).rejects.toThrow(NotFoundException);
    });
  });
});
