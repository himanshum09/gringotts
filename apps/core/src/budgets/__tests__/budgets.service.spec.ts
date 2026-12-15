import { toBudgetId, toTransactionCategoryId, toUserId } from '@fin-folio/db';
import { LoggerFactory } from '@fin-folio/o11y/nestjs';
import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { CategoriesRepository } from '../../categories/categories.repository';
import type { CategoryRecord } from '../../categories/categories.types';
import { TransactionsRepository } from '../../transactions/transactions.repository';
import type { MonthlyTransactionRow } from '../../transactions/transactions.types';
import { BudgetsRepository } from '../budgets.repository';
import {
  budgetIdParamSchema,
  createBudgetSchema,
  listBudgetsQuerySchema,
  updateBudgetSchema,
} from '../budgets.schemas';
import {
  BudgetsService,
  buildDescendantCategoryMap,
  computeBudgetProgress,
  computeBudgetStatus,
  computePercentUsed,
} from '../budgets.service';
import type { BudgetRecord } from '../budgets.types';

const USER_A = toUserId('01950000-0000-7000-8000-000000000001');
const USER_B = toUserId('01950000-0000-7000-8000-000000000002');
const CAT_FOOD = toTransactionCategoryId('01950000-0000-7000-8000-000000000101');
const CAT_RESTAURANTS = toTransactionCategoryId('01950000-0000-7000-8000-000000000102');
const CAT_COFFEE = toTransactionCategoryId('01950000-0000-7000-8000-000000000103');
const CAT_RENT = toTransactionCategoryId('01950000-0000-7000-8000-000000000104');
const CAT_OTHER_USER = toTransactionCategoryId('01950000-0000-7000-8000-000000000199');
const BUDGET_OVERALL = toBudgetId('01950000-0000-7000-8000-000000000201');
const BUDGET_FOOD = toBudgetId('01950000-0000-7000-8000-000000000202');
const BUDGET_RENT = toBudgetId('01950000-0000-7000-8000-000000000203');
const BUDGET_USD = toBudgetId('01950000-0000-7000-8000-000000000204');
const BUDGET_WEDDING = toBudgetId('01950000-0000-7000-8000-000000000205');
const BUDGET_TRIP = toBudgetId('01950000-0000-7000-8000-000000000206');

const NOW = new Date('2026-12-07T10:00:00.000Z');

function makeBudget(overrides: Partial<BudgetRecord> = {}): BudgetRecord {
  return {
    id: BUDGET_OVERALL,
    userIdentityId: USER_A,
    categoryId: null,
    categoryName: null,
    categoryIcon: null,
    categoryColor: null,
    periodType: 'monthly',
    name: null,
    month: '2026-12',
    startDate: null,
    endDate: null,
    amount: '1000.00',
    currency: 'INR',
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  };
}

function makeCustomBudget(overrides: Partial<BudgetRecord> = {}): BudgetRecord {
  return {
    id: BUDGET_WEDDING,
    userIdentityId: USER_A,
    categoryId: CAT_FOOD,
    categoryName: 'Food',
    categoryIcon: '🍔',
    categoryColor: '#FF6B6B',
    periodType: 'custom',
    name: 'Wedding',
    month: null,
    startDate: '2026-11-01',
    endDate: '2027-01-31',
    amount: '500000.00',
    currency: 'INR',
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  };
}

function makeCategory(overrides: Partial<CategoryRecord> = {}): CategoryRecord {
  return {
    id: CAT_FOOD,
    userIdentityId: null,
    name: 'Food',
    icon: '🍔',
    color: '#FF6B6B',
    isSystem: true,
    parentCategoryId: null,
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  };
}

function makeTxRow(overrides: Partial<MonthlyTransactionRow> = {}): MonthlyTransactionRow {
  return {
    amount: '100.00',
    currency: 'INR',
    type: 'debit',
    date: '2026-12-10',
    categoryId: CAT_FOOD,
    categoryName: 'Food',
    categoryIcon: '🍔',
    categoryColor: '#FF6B6B',
    ...overrides,
  };
}

describe('budgets.schemas', () => {
  it('validates and normalizes createBudgetSchema for monthly budgets', () => {
    const parsed = createBudgetSchema.parse({
      month: '2026-12',
      amount: '5000.5',
      currency: 'inr',
    });
    expect(parsed).toEqual({
      periodType: 'monthly',
      month: '2026-12',
      amount: '5000.50',
      currency: 'INR',
    });

    const withCategory = createBudgetSchema.parse({
      categoryId: CAT_FOOD,
      month: '2026-01',
      amount: '1200',
      currency: 'USD',
    });
    expect(withCategory.periodType).toBe('monthly');
    expect(withCategory.categoryId).toBe(CAT_FOOD);
    expect(withCategory.amount).toBe('1200.00');
  });

  it('validates createBudgetSchema for custom/event budgets and enforces date/name rules', () => {
    const parsed = createBudgetSchema.parse({
      periodType: 'custom',
      name: '  Wedding 2026  ',
      categoryId: CAT_FOOD,
      startDate: '2026-11-01',
      endDate: '2027-01-31',
      amount: '500000',
      currency: 'inr',
    });
    expect(parsed).toEqual({
      periodType: 'custom',
      name: 'Wedding 2026',
      categoryId: CAT_FOOD,
      startDate: '2026-11-01',
      endDate: '2027-01-31',
      amount: '500000.00',
      currency: 'INR',
    });

    // Reject endDate < startDate
    expect(
      createBudgetSchema.safeParse({
        periodType: 'custom',
        name: 'Goa Trip',
        startDate: '2026-12-20',
        endDate: '2026-12-10',
        amount: '50000',
        currency: 'INR',
      }).success,
    ).toBe(false);

    // Reject missing name or month on custom
    expect(
      createBudgetSchema.safeParse({
        periodType: 'custom',
        name: '   ',
        startDate: '2026-12-01',
        endDate: '2026-12-31',
        amount: '50000',
        currency: 'INR',
      }).success,
    ).toBe(false);
    expect(
      createBudgetSchema.safeParse({
        periodType: 'custom',
        name: 'Wedding',
        month: '2026-12',
        startDate: '2026-12-01',
        endDate: '2026-12-31',
        amount: '50000',
        currency: 'INR',
      }).success,
    ).toBe(false);

    // Reject startDate/endDate/name on monthly
    expect(
      createBudgetSchema.safeParse({
        periodType: 'monthly',
        month: '2026-12',
        name: 'Should Fail',
        amount: '1000',
        currency: 'INR',
      }).success,
    ).toBe(false);

    // Reject invalid calendar date
    expect(
      createBudgetSchema.safeParse({
        periodType: 'custom',
        name: 'Leap Test',
        startDate: '2026-02-30',
        endDate: '2026-03-01',
        amount: '1000',
        currency: 'INR',
      }).success,
    ).toBe(false);
  });

  it('rejects invalid month, non-positive amount, and bad currency in createBudgetSchema', () => {
    expect(
      createBudgetSchema.safeParse({ month: '2026-13', amount: '100', currency: 'INR' }).success,
    ).toBe(false);
    expect(
      createBudgetSchema.safeParse({ month: '2026-00', amount: '100', currency: 'INR' }).success,
    ).toBe(false);
    expect(
      createBudgetSchema.safeParse({ month: '2026-12', amount: '0', currency: 'INR' }).success,
    ).toBe(false);
    expect(
      createBudgetSchema.safeParse({ month: '2026-12', amount: '-50.00', currency: 'INR' }).success,
    ).toBe(false);
    expect(
      createBudgetSchema.safeParse({ month: '2026-12', amount: '100', currency: 'US' }).success,
    ).toBe(false);
  });

  it('enforces strict updateBudgetSchema allowing amount, name, startDate, endDate', () => {
    expect(updateBudgetSchema.parse({ amount: '2500' })).toEqual({ amount: '2500.00' });
    expect(
      updateBudgetSchema.parse({
        name: '  Updated Event  ',
        startDate: '2026-11-01',
        endDate: '2027-02-01',
      }),
    ).toEqual({
      name: 'Updated Event',
      startDate: '2026-11-01',
      endDate: '2027-02-01',
    });
    expect(updateBudgetSchema.safeParse({}).success).toBe(false);
    expect(updateBudgetSchema.safeParse({ amount: '2500', month: '2026-11' }).success).toBe(false);
    expect(updateBudgetSchema.safeParse({ amount: '0.00' }).success).toBe(false);
    expect(
      updateBudgetSchema.safeParse({ startDate: '2026-12-20', endDate: '2026-12-10' }).success,
    ).toBe(false);
  });

  it('validates listBudgetsQuerySchema and budgetIdParamSchema', () => {
    expect(
      listBudgetsQuerySchema.parse({ month: '2026-05', currency: 'eur', periodType: 'custom' }),
    ).toEqual({
      month: '2026-05',
      currency: 'EUR',
      periodType: 'custom',
    });
    expect(listBudgetsQuerySchema.parse({})).toEqual({});
    expect(budgetIdParamSchema.safeParse(BUDGET_OVERALL).success).toBe(true);
    expect(budgetIdParamSchema.safeParse('not-a-uuid').success).toBe(false);
  });
});

describe('budget progress helpers', () => {
  it('computes on_track, warning (80% threshold), and exceeded statuses accurately', () => {
    expect(computeBudgetStatus(0n, 100000n)).toBe('on_track');
    expect(computeBudgetStatus(79999n, 100000n)).toBe('on_track');
    expect(computeBudgetStatus(80000n, 100000n)).toBe('warning');
    expect(computeBudgetStatus(100000n, 100000n)).toBe('warning');
    expect(computeBudgetStatus(100001n, 100000n)).toBe('exceeded');
  });

  it('rounds percentUsed to 2 decimal places using exact BigInt arithmetic', () => {
    expect(computePercentUsed(0n, 10000n)).toBe(0);
    expect(computePercentUsed(3333n, 10000n)).toBe(33.33);
    expect(computePercentUsed(100n, 300n)).toBe(33.33);
    expect(computePercentUsed(200n, 300n)).toBe(66.67);
    expect(computePercentUsed(12500n, 10000n)).toBe(125);
  });

  it('formats negative remaining when exceeded', () => {
    const progress = computeBudgetProgress(makeBudget({ amount: '100.00' }), 12550n);
    expect(progress.limit).toBe('100.00');
    expect(progress.spent).toBe('125.50');
    expect(progress.remaining).toBe('-25.50');
    expect(progress.percentUsed).toBe(125.5);
    expect(progress.status).toBe('exceeded');
  });

  it('builds descendant category sets recursively', () => {
    const categories = [
      makeCategory({ id: CAT_FOOD, name: 'Food', parentCategoryId: null }),
      makeCategory({ id: CAT_RESTAURANTS, name: 'Restaurants', parentCategoryId: CAT_FOOD }),
      makeCategory({ id: CAT_COFFEE, name: 'Coffee', parentCategoryId: CAT_RESTAURANTS }),
      makeCategory({ id: CAT_RENT, name: 'Rent', parentCategoryId: null }),
    ];

    const map = buildDescendantCategoryMap(categories);
    expect(map.get(CAT_FOOD)).toEqual(new Set([CAT_FOOD, CAT_RESTAURANTS, CAT_COFFEE]));
    expect(map.get(CAT_RESTAURANTS)).toEqual(new Set([CAT_RESTAURANTS, CAT_COFFEE]));
    expect(map.get(CAT_COFFEE)).toEqual(new Set([CAT_COFFEE]));
    expect(map.get(CAT_RENT)).toEqual(new Set([CAT_RENT]));
  });
});

describe('BudgetsService', () => {
  let service: BudgetsService;
  let budgetsRepo: {
    transaction: jest.Mock;
    findByUserAndMonth: jest.Mock;
    findCustomByUser: jest.Mock;
    findByIdAndUser: jest.Mock;
    create: jest.Mock;
    updateByIdAndUser: jest.Mock;
    deleteByIdAndUser: jest.Mock;
  };
  let transactionsRepo: {
    findPostedNonTransferByMonth: jest.Mock;
  };
  let categoriesRepo: {
    findById: jest.Mock;
    findVisibleByUser: jest.Mock;
  };

  beforeEach(async () => {
    const mockLogger = {
      info: jest.fn(),
      debug: jest.fn(),
      warn: jest.fn(),
      error: jest.fn(),
    };

    budgetsRepo = {
      transaction: jest.fn(),
      findByUserAndMonth: jest.fn().mockResolvedValue([]),
      findCustomByUser: jest.fn().mockResolvedValue([]),
      findByIdAndUser: jest.fn(),
      create: jest.fn(),
      updateByIdAndUser: jest.fn(),
      deleteByIdAndUser: jest.fn(),
    };
    transactionsRepo = {
      findPostedNonTransferByMonth: jest.fn(),
    };
    categoriesRepo = {
      findById: jest.fn(),
      findVisibleByUser: jest.fn(),
    };

    const moduleRef = await Test.createTestingModule({
      providers: [
        BudgetsService,
        { provide: BudgetsRepository, useValue: budgetsRepo },
        { provide: TransactionsRepository, useValue: transactionsRepo },
        { provide: CategoriesRepository, useValue: categoriesRepo },
        {
          provide: LoggerFactory,
          useValue: {
            create: jest.fn().mockReturnValue(mockLogger),
          },
        },
      ],
    }).compile();

    service = moduleRef.get(BudgetsService);
  });

  it('lists budgets with overall first, rolls up subcategory expenses, and ignores credits', async () => {
    const foodBudget = makeBudget({
      id: BUDGET_FOOD,
      categoryId: CAT_FOOD,
      categoryName: 'Food',
      categoryIcon: '🍔',
      categoryColor: '#FF6B6B',
      amount: '500.00',
    });
    const overallBudget = makeBudget({
      id: BUDGET_OVERALL,
      categoryId: null,
      amount: '1000.00',
    });

    budgetsRepo.findByUserAndMonth.mockResolvedValue([foodBudget, overallBudget]);
    categoriesRepo.findVisibleByUser.mockResolvedValue([
      makeCategory({ id: CAT_FOOD, name: 'Food', parentCategoryId: null }),
      makeCategory({ id: CAT_RESTAURANTS, name: 'Restaurants', parentCategoryId: CAT_FOOD }),
      makeCategory({ id: CAT_RENT, name: 'Rent', parentCategoryId: null }),
    ]);
    transactionsRepo.findPostedNonTransferByMonth.mockResolvedValue([
      makeTxRow({ amount: '200.00', type: 'debit', categoryId: CAT_FOOD }),
      makeTxRow({ amount: '250.00', type: 'debit', categoryId: CAT_RESTAURANTS }),
      makeTxRow({ amount: '400.00', type: 'debit', categoryId: CAT_RENT }),
      // Credit (income) must be excluded from spent
      makeTxRow({ amount: '5000.00', type: 'credit', categoryId: null }),
    ]);

    const res = await service.list(USER_A, { month: '2026-12' });

    expect(res.month).toBe('2026-12');
    expect(res.budgets).toHaveLength(2);
    // Overall comes first
    expect(res.budgets[0]).toMatchObject({
      id: BUDGET_OVERALL,
      categoryId: null,
      limit: '1000.00',
      spent: '850.00',
      remaining: '150.00',
      percentUsed: 85,
      status: 'warning',
    });
    // Food includes Food (200) + Restaurants subcategory (250) = 450
    expect(res.budgets[1]).toMatchObject({
      id: BUDGET_FOOD,
      categoryId: CAT_FOOD,
      limit: '500.00',
      spent: '450.00',
      remaining: '50.00',
      percentUsed: 90,
      status: 'warning',
    });
    expect(transactionsRepo.findPostedNonTransferByMonth).toHaveBeenCalledWith(USER_A, {
      fromDate: '2026-12-01',
      toDate: '2026-12-31',
      currency: undefined,
    });
  });

  it('builds multi-currency summary with status counts and totalCategoryBudgeted', async () => {
    budgetsRepo.findByUserAndMonth.mockResolvedValue([
      makeBudget({ id: BUDGET_OVERALL, currency: 'INR', categoryId: null, amount: '1000.00' }),
      makeBudget({
        id: BUDGET_FOOD,
        currency: 'INR',
        categoryId: CAT_FOOD,
        categoryName: 'Food',
        amount: '300.00',
      }),
      makeBudget({
        id: BUDGET_RENT,
        currency: 'INR',
        categoryId: CAT_RENT,
        categoryName: 'Rent',
        amount: '500.00',
      }),
      makeBudget({
        id: BUDGET_USD,
        currency: 'USD',
        categoryId: CAT_FOOD,
        categoryName: 'Food',
        amount: '100.00',
      }),
    ]);
    categoriesRepo.findVisibleByUser.mockResolvedValue([
      makeCategory({ id: CAT_FOOD, name: 'Food' }),
      makeCategory({ id: CAT_RENT, name: 'Rent' }),
    ]);
    transactionsRepo.findPostedNonTransferByMonth.mockResolvedValue([
      makeTxRow({ amount: '350.00', currency: 'INR', type: 'debit', categoryId: CAT_FOOD }), // exceeded (>300)
      makeTxRow({ amount: '400.00', currency: 'INR', type: 'debit', categoryId: CAT_RENT }), // warning (80%)
      makeTxRow({ amount: '20.00', currency: 'USD', type: 'debit', categoryId: CAT_FOOD }), // on_track (20%)
    ]);

    const summary = await service.getSummary(USER_A, { month: '2026-12' });

    expect(summary.month).toBe('2026-12');
    expect(summary.currencies).toHaveLength(2);
    expect(summary.currencies[0]).toMatchObject({
      currency: 'INR',
      totalCategoryBudgeted: '800.00',
      totalSpent: '750.00',
      onTrackCount: 1, // overall: 750/1000 = 75%
      warningCount: 1, // rent: 400/500 = 80%
      exceededCount: 1, // food: 350/300 = 116.67%
    });
    expect(summary.currencies[0]?.overallBudget?.id).toBe(BUDGET_OVERALL);

    expect(summary.currencies[1]).toMatchObject({
      currency: 'USD',
      overallBudget: null,
      totalCategoryBudgeted: '100.00',
      totalSpent: '20.00',
      onTrackCount: 1,
      warningCount: 0,
      exceededCount: 0,
    });
  });

  it('creates a budget and rejects invisible or missing category with 400', async () => {
    categoriesRepo.findById.mockResolvedValue(
      makeCategory({ id: CAT_OTHER_USER, isSystem: false, userIdentityId: USER_B }),
    );

    await expect(
      service.create(USER_A, {
        periodType: 'monthly',
        categoryId: CAT_OTHER_USER,
        month: '2026-12',
        amount: '500.00',
        currency: 'INR',
      }),
    ).rejects.toThrow(BadRequestException);
    expect(budgetsRepo.create).not.toHaveBeenCalled();
  });

  it('maps Postgres 23505 unique violation on create to 409 ConflictException', async () => {
    budgetsRepo.create.mockRejectedValue({ cause: { code: '23505' } });

    await expect(
      service.create(USER_A, {
        periodType: 'monthly',
        month: '2026-12',
        amount: '5000.00',
        currency: 'INR',
      }),
    ).rejects.toThrow(ConflictException);
  });

  it('throws 404 NotFoundException on getById, update, and remove when missing or owned by another user', async () => {
    budgetsRepo.findByIdAndUser.mockResolvedValue(null);
    budgetsRepo.updateByIdAndUser.mockResolvedValue(null);
    budgetsRepo.deleteByIdAndUser.mockResolvedValue(null);

    await expect(service.getById(USER_A, BUDGET_OVERALL)).rejects.toThrow(NotFoundException);
    await expect(service.update(USER_A, BUDGET_OVERALL, { amount: '2000.00' })).rejects.toThrow(
      NotFoundException,
    );
    await expect(service.remove(USER_A, BUDGET_OVERALL)).rejects.toThrow(NotFoundException);
  });

  it('updates and deletes a monthly budget and rejects event-only fields on monthly budget', async () => {
    const existingRecord = makeBudget({ amount: '1000.00' });
    const updatedRecord = makeBudget({ amount: '2000.00' });
    budgetsRepo.findByIdAndUser.mockResolvedValue(existingRecord);
    budgetsRepo.updateByIdAndUser.mockResolvedValue(updatedRecord);
    transactionsRepo.findPostedNonTransferByMonth.mockResolvedValue([
      makeTxRow({ amount: '500.00', type: 'debit', currency: 'INR', date: '2026-12-10' }),
    ]);

    await expect(
      service.update(USER_A, BUDGET_OVERALL, { name: 'Not allowed on monthly' }),
    ).rejects.toThrow(BadRequestException);

    const updated = await service.update(USER_A, BUDGET_OVERALL, { amount: '2000.00' });
    expect(updated.limit).toBe('2000.00');
    expect(updated.spent).toBe('500.00');
    expect(updated.remaining).toBe('1500.00');
    expect(updated.status).toBe('on_track');

    budgetsRepo.deleteByIdAndUser.mockResolvedValue(updatedRecord);
    await expect(service.remove(USER_A, BUDGET_OVERALL)).resolves.toBeUndefined();
  });

  it('lists custom/event budgets with date-window filtering and subcategory roll-up in 1 DB query', async () => {
    const weddingBudget = makeCustomBudget({
      id: BUDGET_WEDDING,
      name: 'Wedding',
      categoryId: CAT_FOOD,
      categoryName: 'Food',
      startDate: '2026-11-01',
      endDate: '2027-01-31',
      amount: '1000.00',
    });
    const tripBudget = makeCustomBudget({
      id: BUDGET_TRIP,
      name: 'Goa Trip',
      categoryId: null,
      categoryName: null,
      categoryIcon: null,
      categoryColor: null,
      startDate: '2026-12-10',
      endDate: '2026-12-20',
      amount: '500.00',
    });

    budgetsRepo.findCustomByUser.mockResolvedValue([weddingBudget, tripBudget]);
    categoriesRepo.findVisibleByUser.mockResolvedValue([
      makeCategory({ id: CAT_FOOD, name: 'Food', parentCategoryId: null }),
      makeCategory({ id: CAT_RESTAURANTS, name: 'Restaurants', parentCategoryId: CAT_FOOD }),
      makeCategory({ id: CAT_RENT, name: 'Rent', parentCategoryId: null }),
    ]);
    transactionsRepo.findPostedNonTransferByMonth.mockResolvedValue([
      // Inside wedding window (Nov 1 - Jan 31), subcategory of Food
      makeTxRow({ amount: '300.00', date: '2026-11-15', categoryId: CAT_RESTAURANTS }),
      // Inside both wedding & trip windows, Food
      makeTxRow({ amount: '200.00', date: '2026-12-15', categoryId: CAT_FOOD }),
      // Inside both windows, Rent (counts for overall tripBudget, NOT for Food weddingBudget)
      makeTxRow({ amount: '150.00', date: '2026-12-16', categoryId: CAT_RENT }),
      // Outside trip window, inside wedding window
      makeTxRow({ amount: '400.00', date: '2027-01-20', categoryId: CAT_FOOD }),
      // Outside all windows
      makeTxRow({ amount: '999.00', date: '2027-02-05', categoryId: CAT_FOOD }),
    ]);

    const res = await service.list(USER_A, { periodType: 'custom' });

    expect(res.month).toBeNull();
    expect(res.budgets).toHaveLength(2);
    // Single bounding query across all custom budgets
    expect(transactionsRepo.findPostedNonTransferByMonth).toHaveBeenCalledTimes(1);
    expect(transactionsRepo.findPostedNonTransferByMonth).toHaveBeenCalledWith(USER_A, {
      fromDate: '2026-11-01',
      toDate: '2027-01-31',
      currency: undefined,
    });

    // Wedding: 300 (Nov 15, Restaurants) + 200 (Dec 15, Food) + 400 (Jan 20, Food) = 900 / 1000 (90% warning)
    expect(res.budgets[0]).toMatchObject({
      id: BUDGET_WEDDING,
      periodType: 'custom',
      name: 'Wedding',
      month: null,
      startDate: '2026-11-01',
      endDate: '2027-01-31',
      spent: '900.00',
      remaining: '100.00',
      percentUsed: 90,
      status: 'warning',
    });

    // Goa Trip (overall, Dec 10 - Dec 20): 200 + 150 = 350 / 500 (70% on_track)
    expect(res.budgets[1]).toMatchObject({
      id: BUDGET_TRIP,
      periodType: 'custom',
      name: 'Goa Trip',
      spent: '350.00',
      remaining: '150.00',
      percentUsed: 70,
      status: 'on_track',
    });
  });

  it('includes eventBudgets in getSummary alongside monthly currencies', async () => {
    const weddingBudget = makeCustomBudget({
      id: BUDGET_WEDDING,
      name: 'Wedding',
      categoryId: null,
      categoryName: null,
      startDate: '2026-11-01',
      endDate: '2027-01-31',
      amount: '1000.00',
    });
    budgetsRepo.findByUserAndMonth.mockResolvedValue([]);
    budgetsRepo.findCustomByUser.mockResolvedValue([weddingBudget]);
    transactionsRepo.findPostedNonTransferByMonth.mockResolvedValue([
      makeTxRow({ amount: '250.00', date: '2026-11-20', categoryId: CAT_FOOD }),
    ]);

    const summary = await service.getSummary(USER_A, { month: '2026-12' });

    expect(summary.month).toBe('2026-12');
    expect(summary.currencies).toEqual([]);
    expect(summary.eventBudgets).toHaveLength(1);
    expect(summary.eventBudgets[0]).toMatchObject({
      id: BUDGET_WEDDING,
      name: 'Wedding',
      spent: '250.00',
      remaining: '750.00',
      percentUsed: 25,
      status: 'on_track',
    });
  });

  it('updates custom budget name/dates/amount and rejects merged endDate < startDate', async () => {
    const existingCustom = makeCustomBudget({
      startDate: '2026-11-01',
      endDate: '2027-01-31',
    });
    budgetsRepo.findByIdAndUser.mockResolvedValue(existingCustom);

    // Merged endDate (2026-10-15) < existing startDate (2026-11-01) -> 400
    await expect(service.update(USER_A, BUDGET_WEDDING, { endDate: '2026-10-15' })).rejects.toThrow(
      BadRequestException,
    );

    const updatedCustom = makeCustomBudget({
      name: 'Dream Wedding',
      endDate: '2027-02-28',
      amount: '600000.00',
    });
    budgetsRepo.updateByIdAndUser.mockResolvedValue(updatedCustom);
    categoriesRepo.findVisibleByUser.mockResolvedValue([makeCategory({ id: CAT_FOOD })]);
    transactionsRepo.findPostedNonTransferByMonth.mockResolvedValue([]);

    const result = await service.update(USER_A, BUDGET_WEDDING, {
      name: 'Dream Wedding',
      endDate: '2027-02-28',
      amount: '600000.00',
    });

    expect(result.name).toBe('Dream Wedding');
    expect(result.endDate).toBe('2027-02-28');
    expect(result.limit).toBe('600000.00');
  });
});
