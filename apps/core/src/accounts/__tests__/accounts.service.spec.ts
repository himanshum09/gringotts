import { toFinancialAccountId, toUserId, type FinancialAccountType } from '@fin-folio/db';
import { LoggerFactory } from '@fin-folio/o11y/nestjs';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { DbExecutor } from '../../common/db.types';
import { formatCentsToDecimal, normalizeDecimal, parseDecimalToCents } from '../accounts.money';
import { AccountsRepository } from '../accounts.repository';
import {
  accountIdParamSchema,
  createAccountSchema,
  listAccountsQuerySchema,
  updateAccountSchema,
} from '../accounts.schemas';
import { AccountsService } from '../accounts.service';
import type { AccountRecord } from '../accounts.types';

const USER_A = toUserId('01950000-0000-7000-8000-000000000001');
const ACCOUNT_1 = toFinancialAccountId('01950000-0000-7000-8000-000000000101');
const ACCOUNT_2 = toFinancialAccountId('01950000-0000-7000-8000-000000000102');
const ACCOUNT_3 = toFinancialAccountId('01950000-0000-7000-8000-000000000103');
const ACCOUNT_4 = toFinancialAccountId('01950000-0000-7000-8000-000000000104');

const NOW = new Date('2026-12-06T12:00:00.000Z');

function makeAccountRecord(overrides: Partial<AccountRecord> = {}): AccountRecord {
  return {
    id: ACCOUNT_1,
    userIdentityId: USER_A,
    name: 'Primary Savings',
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

function createAccountsRepositoryMock() {
  const fakeTx = {} as DbExecutor;

  return {
    fakeTx,
    transaction: jest.fn(async <T>(fn: (tx: DbExecutor) => Promise<T>): Promise<T> => fn(fakeTx)),
    findManyByUser: jest.fn(),
    findByIdAndUser: jest.fn(),
    create: jest.fn(),
    updateByIdAndUser: jest.fn(),
    archiveByIdAndUser: jest.fn(),
  };
}

async function buildAccountsService() {
  const repoMock = createAccountsRepositoryMock();
  const moduleRef = await Test.createTestingModule({
    providers: [
      AccountsService,
      { provide: AccountsRepository, useValue: repoMock },
      { provide: LoggerFactory, useValue: createLoggerFactoryMock() },
    ],
  }).compile();

  return {
    service: moduleRef.get(AccountsService),
    repoMock,
  };
}

describe('accounts.money', () => {
  it('parses, formats, and normalizes monetary decimal strings without float drift', () => {
    expect(parseDecimalToCents('100')).toBe(10000n);
    expect(parseDecimalToCents('-50.5')).toBe(-5050n);
    expect(parseDecimalToCents('-0.05')).toBe(-5n);
    expect(parseDecimalToCents('-0.00')).toBe(0n);

    expect(formatCentsToDecimal(0n)).toBe('0.00');
    expect(formatCentsToDecimal(5n)).toBe('0.05');
    expect(formatCentsToDecimal(-5n)).toBe('-0.05');
    expect(formatCentsToDecimal(-5050n)).toBe('-50.50');

    expect(normalizeDecimal('100')).toBe('100.00');
    expect(normalizeDecimal('-50.5')).toBe('-50.50');
    expect(normalizeDecimal('-0.0')).toBe('0.00');
    expect(normalizeDecimal('9007199254740993.15')).toBe('9007199254740993.15');
  });
});

describe('accounts.schemas', () => {
  it('normalizes createAccountSchema inputs and rejects creditLimit on non-credit_card', () => {
    const parsed = createAccountSchema.parse({
      name: '  Salary Account  ',
      type: 'savings_account',
      currency: 'inr',
      balance: '2500.5',
      institutionName: '   ',
    });

    expect(parsed).toEqual({
      name: 'Salary Account',
      type: 'savings_account',
      currency: 'INR',
      balance: '2500.50',
      institutionName: null,
    });

    const invalidCreditLimit = createAccountSchema.safeParse({
      name: 'Wallet',
      type: 'wallet',
      currency: 'USD',
      creditLimit: '500',
    });
    expect(invalidCreditLimit.success).toBe(false);

    const zeroCreditLimit = createAccountSchema.safeParse({
      name: 'Visa Card',
      type: 'credit_card',
      currency: 'USD',
      creditLimit: '0.00',
    });
    expect(zeroCreditLimit.success).toBe(false);
  });

  it('rejects empty body or immutable fields in updateAccountSchema', () => {
    expect(updateAccountSchema.safeParse({}).success).toBe(false);
    expect(updateAccountSchema.safeParse({ balance: '999.00' }).success).toBe(false);
    expect(updateAccountSchema.safeParse({ type: 'loan' }).success).toBe(false);
    expect(updateAccountSchema.safeParse({ currency: 'USD' }).success).toBe(false);

    expect(updateAccountSchema.parse({ name: '  New Name ', creditLimit: '25000' })).toEqual({
      name: 'New Name',
      creditLimit: '25000.00',
    });
  });

  it('parses listAccountsQuerySchema and accountIdParamSchema', () => {
    expect(listAccountsQuerySchema.parse({})).toEqual({ includeInactive: false });
    expect(listAccountsQuerySchema.parse({ includeInactive: 'true', type: 'credit_card' })).toEqual(
      {
        includeInactive: true,
        type: 'credit_card',
      },
    );
    expect(accountIdParamSchema.safeParse('not-a-uuid').success).toBe(false);
    expect(accountIdParamSchema.safeParse(ACCOUNT_1).success).toBe(true);
  });
});

describe('AccountsService', () => {
  describe('list', () => {
    it('forwards filters to repository and strips internal userIdentityId', async () => {
      const { service, repoMock } = await buildAccountsService();
      repoMock.findManyByUser.mockResolvedValue([makeAccountRecord()]);

      const result = await service.list(USER_A, {
        includeInactive: true,
        type: 'savings_account',
      });

      expect(repoMock.findManyByUser).toHaveBeenCalledWith(USER_A, {
        includeInactive: true,
        type: 'savings_account',
      });
      expect(result).toHaveLength(1);
      expect(result[0]?.id).toBe(ACCOUNT_1);
      expect('userIdentityId' in (result[0] as object)).toBe(false);
    });
  });

  describe('getById', () => {
    it('returns the account when owned by the user', async () => {
      const { service, repoMock } = await buildAccountsService();
      repoMock.findByIdAndUser.mockResolvedValue(makeAccountRecord());

      const result = await service.getById(USER_A, ACCOUNT_1);

      expect(repoMock.findByIdAndUser).toHaveBeenCalledWith(ACCOUNT_1, USER_A);
      expect(result.id).toBe(ACCOUNT_1);
    });

    it('throws NotFoundException when account does not exist or is owned by another user', async () => {
      const { service, repoMock } = await buildAccountsService();
      repoMock.findByIdAndUser.mockResolvedValue(null);

      await expect(service.getById(USER_A, ACCOUNT_1)).rejects.toThrow(NotFoundException);
    });
  });

  describe('create', () => {
    it('creates a credit_card account with creditLimit', async () => {
      const { service, repoMock } = await buildAccountsService();
      const created = makeAccountRecord({
        type: 'credit_card',
        balance: '-1250.50',
        creditLimit: '50000.00',
      });
      repoMock.create.mockResolvedValue(created);

      const result = await service.create(USER_A, {
        name: 'Millennia Card',
        type: 'credit_card',
        currency: 'INR',
        balance: '-1250.50',
        creditLimit: '50000.00',
        institutionName: 'HDFC Bank',
      });

      expect(repoMock.create).toHaveBeenCalledWith({
        userIdentityId: USER_A,
        name: 'Millennia Card',
        type: 'credit_card',
        currency: 'INR',
        balance: '-1250.50',
        creditLimit: '50000.00',
        institutionName: 'HDFC Bank',
      });
      expect(result.creditLimit).toBe('50000.00');
    });

    it('rejects creditLimit on non-credit_card accounts with BadRequestException', async () => {
      const { service, repoMock } = await buildAccountsService();

      await expect(
        service.create(USER_A, {
          name: 'Savings',
          type: 'savings_account',
          currency: 'INR',
          balance: '0.00',
          creditLimit: '1000.00',
        }),
      ).rejects.toThrow(BadRequestException);

      expect(repoMock.create).not.toHaveBeenCalled();
    });
  });

  describe('update', () => {
    it('throws NotFoundException if account is not found or not owned', async () => {
      const { service, repoMock } = await buildAccountsService();
      repoMock.findByIdAndUser.mockResolvedValue(null);

      await expect(service.update(USER_A, ACCOUNT_1, { name: 'Renamed' })).rejects.toThrow(
        NotFoundException,
      );
      expect(repoMock.updateByIdAndUser).not.toHaveBeenCalled();
    });

    it('rejects setting a non-null creditLimit on a non-credit_card account', async () => {
      const { service, repoMock } = await buildAccountsService();
      repoMock.findByIdAndUser.mockResolvedValue(makeAccountRecord({ type: 'savings_account' }));

      await expect(service.update(USER_A, ACCOUNT_1, { creditLimit: '10000.00' })).rejects.toThrow(
        BadRequestException,
      );
      expect(repoMock.updateByIdAndUser).not.toHaveBeenCalled();
    });

    it('updates allowed fields on an owned credit_card account', async () => {
      const { service, repoMock } = await buildAccountsService();
      const existing = makeAccountRecord({ type: 'credit_card', creditLimit: '50000.00' });
      const updated = { ...existing, name: 'Regalia Card', creditLimit: '100000.00' };
      repoMock.findByIdAndUser.mockResolvedValue(existing);
      repoMock.updateByIdAndUser.mockResolvedValue(updated);

      const result = await service.update(USER_A, ACCOUNT_1, {
        name: 'Regalia Card',
        creditLimit: '100000.00',
      });

      expect(repoMock.updateByIdAndUser).toHaveBeenCalledWith(ACCOUNT_1, USER_A, {
        name: 'Regalia Card',
        creditLimit: '100000.00',
      });
      expect(result.name).toBe('Regalia Card');
      expect(result.creditLimit).toBe('100000.00');
    });
  });

  describe('archive', () => {
    it('soft-archives an owned account', async () => {
      const { service, repoMock } = await buildAccountsService();
      repoMock.archiveByIdAndUser.mockResolvedValue(makeAccountRecord({ isActive: false }));

      const result = await service.archive(USER_A, ACCOUNT_1);

      expect(repoMock.archiveByIdAndUser).toHaveBeenCalledWith(ACCOUNT_1, USER_A);
      expect(result.isActive).toBe(false);
    });

    it('throws NotFoundException when archiving an unowned or missing account', async () => {
      const { service, repoMock } = await buildAccountsService();
      repoMock.archiveByIdAndUser.mockResolvedValue(null);

      await expect(service.archive(USER_A, ACCOUNT_1)).rejects.toThrow(NotFoundException);
    });
  });

  describe('getSummary', () => {
    it('returns an empty summary when user has no active accounts', async () => {
      const { service, repoMock } = await buildAccountsService();
      repoMock.findManyByUser.mockResolvedValue([]);

      const summary = await service.getSummary(USER_A);

      expect(repoMock.findManyByUser).toHaveBeenCalledWith(USER_A, { includeInactive: false });
      expect(summary).toEqual({
        currencies: [],
        totalActiveAccounts: 0,
      });
    });

    it('computes exact multi-currency net worth using BigInt cents without precision loss', async () => {
      const { service, repoMock } = await buildAccountsService();
      const accounts: AccountRecord[] = [
        // USD accounts (deliberately returned first to verify alphabetical sorting INR before USD)
        makeAccountRecord({
          id: ACCOUNT_4,
          name: 'US Brokerage',
          type: 'investment',
          currency: 'USD',
          balance: '9007199254740993.10',
        }),
        makeAccountRecord({
          id: toFinancialAccountId('01950000-0000-7000-8000-000000000105'),
          name: 'US Wallet',
          type: 'wallet',
          currency: 'USD',
          balance: '0.20',
        }),
        // INR accounts: assets + liabilities
        makeAccountRecord({
          id: ACCOUNT_1,
          name: 'HDFC Savings',
          type: 'savings_account',
          currency: 'INR',
          balance: '100000.10',
        }),
        makeAccountRecord({
          id: ACCOUNT_2,
          name: 'ICICI Current',
          type: 'current_account',
          currency: 'INR',
          balance: '25000.20',
        }),
        makeAccountRecord({
          id: ACCOUNT_3,
          name: 'HDFC Credit Card',
          type: 'credit_card',
          currency: 'INR',
          balance: '-12000.55',
          creditLimit: '150000.00',
        }),
        makeAccountRecord({
          id: toFinancialAccountId('01950000-0000-7000-8000-000000000106'),
          name: 'Home Loan',
          type: 'loan' as FinancialAccountType,
          currency: 'INR',
          balance: '-50000.00',
        }),
      ];

      repoMock.findManyByUser.mockResolvedValue(accounts);

      const summary = await service.getSummary(USER_A);

      expect(summary.totalActiveAccounts).toBe(6);
      expect(summary.currencies).toEqual([
        {
          currency: 'INR',
          totalAssets: '125000.30',
          totalLiabilities: '62000.55',
          netWorth: '62999.75',
          accountCount: 4,
          assetCount: 2,
          liabilityCount: 2,
          byType: {
            savings_account: { totalBalance: '100000.10', count: 1 },
            current_account: { totalBalance: '25000.20', count: 1 },
            credit_card: { totalBalance: '-12000.55', count: 1 },
            loan: { totalBalance: '-50000.00', count: 1 },
          },
        },
        {
          currency: 'USD',
          totalAssets: '9007199254740993.30',
          totalLiabilities: '0.00',
          netWorth: '9007199254740993.30',
          accountCount: 2,
          assetCount: 2,
          liabilityCount: 0,
          byType: {
            investment: { totalBalance: '9007199254740993.10', count: 1 },
            wallet: { totalBalance: '0.20', count: 1 },
          },
        },
      ]);
    });
  });
});
