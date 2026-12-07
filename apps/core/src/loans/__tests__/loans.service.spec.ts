import { toFinancialAccountId, toLoanDetailId, toUserId } from '@fin-folio/db';
import { LoggerFactory } from '@fin-folio/o11y/nestjs';
import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AccountsRepository } from '../../accounts/accounts.repository';
import type { AccountRecord } from '../../accounts/accounts.types';
import { LoansRepository } from '../loans.repository';
import {
  createLoanSchema,
  listLoansQuerySchema,
  loanIdParamSchema,
  updateLoanSchema,
} from '../loans.schemas';
import { LoansService, computeLoanProgress, computeRepaymentProgressPct } from '../loans.service';
import type { LoanRecord } from '../loans.types';

const USER_A = toUserId('01950000-0000-7000-8000-000000000001');
const USER_B = toUserId('01950000-0000-7000-8000-000000000002');
const ACC_HOME_LOAN = toFinancialAccountId('01950000-0000-7000-8000-000000000101');
const ACC_CAR_LOAN = toFinancialAccountId('01950000-0000-7000-8000-000000000102');
const ACC_USD_LOAN = toFinancialAccountId('01950000-0000-7000-8000-000000000103');
const ACC_SAVINGS = toFinancialAccountId('01950000-0000-7000-8000-000000000104');
const LOAN_HOME = toLoanDetailId('01950000-0000-7000-8000-000000000201');
const LOAN_CAR = toLoanDetailId('01950000-0000-7000-8000-000000000202');
const LOAN_USD = toLoanDetailId('01950000-0000-7000-8000-000000000203');

const NOW = new Date('2026-12-07T10:00:00.000Z');

function makeAccount(overrides: Partial<AccountRecord> = {}): AccountRecord {
  return {
    id: ACC_HOME_LOAN,
    userIdentityId: USER_A,
    name: 'Home Loan',
    type: 'loan',
    currency: 'INR',
    creditLimit: null,
    balance: '-300000.00',
    institutionName: 'HDFC Bank',
    isActive: true,
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  };
}

function makeLoanRecord(overrides: Partial<LoanRecord> = {}): LoanRecord {
  return {
    id: LOAN_HOME,
    financialAccountId: ACC_HOME_LOAN,
    userIdentityId: USER_A,
    accountName: 'Home Loan',
    institution: 'HDFC Bank',
    currency: 'INR',
    accountBalance: '-300000.00',
    isActive: true,
    principalAmount: '500000.00',
    interestRate: '8.50',
    emiAmount: '12500.00',
    tenureMonths: 60,
    startDate: '2025-01-05',
    nextDueDate: '2027-01-05',
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  };
}

describe('LoansService & helpers', () => {
  let service: LoansService;
  let loansRepository: {
    findManyByUser: jest.Mock;
    findByIdAndUser: jest.Mock;
    findByFinancialAccountId: jest.Mock;
    create: jest.Mock;
    updateByIdAndUser: jest.Mock;
    deleteByIdAndUser: jest.Mock;
  };
  let accountsRepository: {
    findByIdAndUser: jest.Mock;
  };

  beforeEach(async () => {
    loansRepository = {
      findManyByUser: jest.fn(),
      findByIdAndUser: jest.fn(),
      findByFinancialAccountId: jest.fn(),
      create: jest.fn(),
      updateByIdAndUser: jest.fn(),
      deleteByIdAndUser: jest.fn(),
    };

    accountsRepository = {
      findByIdAndUser: jest.fn(),
    };

    const mockLogger = {
      info: jest.fn(),
      debug: jest.fn(),
      warn: jest.fn(),
      error: jest.fn(),
    };

    const moduleRef = await Test.createTestingModule({
      providers: [
        LoansService,
        { provide: LoansRepository, useValue: loansRepository },
        { provide: AccountsRepository, useValue: accountsRepository },
        { provide: LoggerFactory, useValue: { create: () => mockLogger } },
      ],
    }).compile();

    service = moduleRef.get(LoansService);
  });

  describe('BigInt cent progress calculations', () => {
    it('computes outstandingBalance, paidPrincipal, and repaymentProgressPct accurately', () => {
      const item = computeLoanProgress(
        makeLoanRecord({
          principalAmount: '500000.00',
          accountBalance: '-300000.00',
        }),
      );

      expect(item.outstandingBalance).toBe('300000.00');
      expect(item.paidPrincipal).toBe('200000.00');
      expect(item.repaymentProgressPct).toBe(40);
    });

    it('treats non-negative account balance as 0.00 outstanding and 100% repaid', () => {
      const zeroBal = computeLoanProgress(
        makeLoanRecord({
          principalAmount: '100000.00',
          accountBalance: '0.00',
        }),
      );
      expect(zeroBal.outstandingBalance).toBe('0.00');
      expect(zeroBal.paidPrincipal).toBe('100000.00');
      expect(zeroBal.repaymentProgressPct).toBe(100);

      const positiveBal = computeLoanProgress(
        makeLoanRecord({
          principalAmount: '100000.00',
          accountBalance: '500.00',
        }),
      );
      expect(positiveBal.outstandingBalance).toBe('0.00');
      expect(positiveBal.paidPrincipal).toBe('100000.00');
      expect(positiveBal.repaymentProgressPct).toBe(100);
    });

    it('clamps paidPrincipal to 0.00 when outstanding balance exceeds principal', () => {
      const item = computeLoanProgress(
        makeLoanRecord({
          principalAmount: '100000.00',
          accountBalance: '-120000.00',
        }),
      );

      expect(item.outstandingBalance).toBe('120000.00');
      expect(item.paidPrincipal).toBe('0.00');
      expect(item.repaymentProgressPct).toBe(0);
    });

    it('rounds repaymentProgressPct to 2 decimals using BigInt math without float drift', () => {
      expect(computeRepaymentProgressPct(10000n, 30000n)).toBe(33.33);
      expect(computeRepaymentProgressPct(20000n, 30000n)).toBe(66.67);
      expect(computeRepaymentProgressPct(50000n, 30000n)).toBe(100);
    });
  });

  describe('Zod schemas', () => {
    it('validates and normalizes createLoanSchema inputs', () => {
      const parsed = createLoanSchema.parse({
        financialAccountId: ACC_HOME_LOAN,
        principalAmount: '500000',
        interestRate: '8.5',
        emiAmount: '12500.5',
        tenureMonths: 60,
        startDate: '2025-01-05',
        nextDueDate: '2027-01-05',
      });

      expect(parsed).toEqual({
        financialAccountId: ACC_HOME_LOAN,
        principalAmount: '500000.00',
        interestRate: '8.50',
        emiAmount: '12500.50',
        tenureMonths: 60,
        startDate: '2025-01-05',
        nextDueDate: '2027-01-05',
      });
    });

    it('rejects invalid calendar dates, out-of-range interest rate, and nextDueDate < startDate', () => {
      expect(
        createLoanSchema.safeParse({
          financialAccountId: ACC_HOME_LOAN,
          principalAmount: '10000.00',
          interestRate: '101.00',
          emiAmount: '500.00',
          tenureMonths: 24,
          startDate: '2026-01-01',
          nextDueDate: '2026-02-01',
        }).success,
      ).toBe(false);

      expect(
        createLoanSchema.safeParse({
          financialAccountId: ACC_HOME_LOAN,
          principalAmount: '10000.00',
          interestRate: '5.00',
          emiAmount: '500.00',
          tenureMonths: 24,
          startDate: '2026-02-30',
          nextDueDate: '2026-03-01',
        }).success,
      ).toBe(false);

      expect(
        createLoanSchema.safeParse({
          financialAccountId: ACC_HOME_LOAN,
          principalAmount: '10000.00',
          interestRate: '5.00',
          emiAmount: '500.00',
          tenureMonths: 24,
          startDate: '2026-05-10',
          nextDueDate: '2026-05-01',
        }).success,
      ).toBe(false);
    });

    it('rejects empty PATCH body and rejects changing financialAccountId via .strict()', () => {
      expect(updateLoanSchema.safeParse({}).success).toBe(false);
      expect(
        updateLoanSchema.safeParse({
          financialAccountId: ACC_CAR_LOAN,
          emiAmount: '1000.00',
        }).success,
      ).toBe(false);
    });

    it('parses listLoansQuerySchema and loanIdParamSchema', () => {
      expect(listLoansQuerySchema.parse({})).toEqual({ includeInactive: false });
      expect(listLoansQuerySchema.parse({ includeInactive: 'true' })).toEqual({
        includeInactive: true,
      });
      expect(loanIdParamSchema.safeParse(LOAN_HOME).success).toBe(true);
      expect(loanIdParamSchema.safeParse('not-a-uuid').success).toBe(false);
    });
  });

  describe('create', () => {
    it('creates loan details for a valid loan account', async () => {
      const record = makeLoanRecord();
      accountsRepository.findByIdAndUser.mockResolvedValue(makeAccount());
      loansRepository.findByFinancialAccountId.mockResolvedValue(null);
      loansRepository.create.mockResolvedValue(record);

      const result = await service.create(USER_A, {
        financialAccountId: ACC_HOME_LOAN,
        principalAmount: '500000.00',
        interestRate: '8.50',
        emiAmount: '12500.00',
        tenureMonths: 60,
        startDate: '2025-01-05',
        nextDueDate: '2027-01-05',
      });

      expect(result.id).toBe(LOAN_HOME);
      expect(result.outstandingBalance).toBe('300000.00');
      expect(result.paidPrincipal).toBe('200000.00');
      expect(result.repaymentProgressPct).toBe(40);
    });

    it('throws 404 when financialAccount does not exist or belongs to another user', async () => {
      accountsRepository.findByIdAndUser.mockResolvedValue(null);

      await expect(
        service.create(USER_B, {
          financialAccountId: ACC_HOME_LOAN,
          principalAmount: '500000.00',
          interestRate: '8.50',
          emiAmount: '12500.00',
          tenureMonths: 60,
          startDate: '2025-01-05',
          nextDueDate: '2027-01-05',
        }),
      ).rejects.toThrow(NotFoundException);
    });

    it('throws 400 when financialAccount type is not loan', async () => {
      accountsRepository.findByIdAndUser.mockResolvedValue(
        makeAccount({ id: ACC_SAVINGS, type: 'savings_account', name: 'Savings' }),
      );

      await expect(
        service.create(USER_A, {
          financialAccountId: ACC_SAVINGS,
          principalAmount: '10000.00',
          interestRate: '5.00',
          emiAmount: '500.00',
          tenureMonths: 24,
          startDate: '2026-01-01',
          nextDueDate: '2026-02-01',
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('throws 409 on duplicate loan details (pre-check and Postgres 23505)', async () => {
      accountsRepository.findByIdAndUser.mockResolvedValue(makeAccount());
      loansRepository.findByFinancialAccountId.mockResolvedValue({ id: LOAN_HOME });

      await expect(
        service.create(USER_A, {
          financialAccountId: ACC_HOME_LOAN,
          principalAmount: '500000.00',
          interestRate: '8.50',
          emiAmount: '12500.00',
          tenureMonths: 60,
          startDate: '2025-01-05',
          nextDueDate: '2027-01-05',
        }),
      ).rejects.toThrow(ConflictException);

      // Simulate race condition triggering Postgres unique constraint 23505
      loansRepository.findByFinancialAccountId.mockResolvedValue(null);
      loansRepository.create.mockRejectedValue({ cause: { code: '23505' } });

      await expect(
        service.create(USER_A, {
          financialAccountId: ACC_HOME_LOAN,
          principalAmount: '500000.00',
          interestRate: '8.50',
          emiAmount: '12500.00',
          tenureMonths: 60,
          startDate: '2025-01-05',
          nextDueDate: '2027-01-05',
        }),
      ).rejects.toThrow(ConflictException);
    });
  });

  describe('getById, update, remove', () => {
    it('returns 404 for cross-user or missing loan on getById, update, and remove', async () => {
      loansRepository.findByIdAndUser.mockResolvedValue(null);
      loansRepository.deleteByIdAndUser.mockResolvedValue(null);

      await expect(service.getById(USER_B, LOAN_HOME)).rejects.toThrow(NotFoundException);
      await expect(service.update(USER_B, LOAN_HOME, { emiAmount: '1000.00' })).rejects.toThrow(
        NotFoundException,
      );
      await expect(service.remove(USER_B, LOAN_HOME)).rejects.toThrow(NotFoundException);
    });

    it('validates nextDueDate >= startDate against merged existing values on update', async () => {
      loansRepository.findByIdAndUser.mockResolvedValue(
        makeLoanRecord({ startDate: '2026-01-10', nextDueDate: '2026-06-10' }),
      );

      // Moving startDate after existing nextDueDate -> 400
      await expect(service.update(USER_A, LOAN_HOME, { startDate: '2026-07-01' })).rejects.toThrow(
        BadRequestException,
      );

      // Moving nextDueDate before existing startDate -> 400
      await expect(
        service.update(USER_A, LOAN_HOME, { nextDueDate: '2026-01-01' }),
      ).rejects.toThrow(BadRequestException);
    });

    it('updates loan details and deletes loan details cleanly', async () => {
      const existing = makeLoanRecord();
      const updated = makeLoanRecord({ emiAmount: '15000.00', nextDueDate: '2027-02-05' });
      loansRepository.findByIdAndUser.mockResolvedValue(existing);
      loansRepository.updateByIdAndUser.mockResolvedValue(updated);
      loansRepository.deleteByIdAndUser.mockResolvedValue({ id: LOAN_HOME });

      const res = await service.update(USER_A, LOAN_HOME, {
        emiAmount: '15000.00',
        nextDueDate: '2027-02-05',
      });
      expect(res.emiAmount).toBe('15000.00');
      expect(res.nextDueDate).toBe('2027-02-05');

      await expect(service.remove(USER_A, LOAN_HOME)).resolves.toBeUndefined();
    });
  });

  describe('getSummary', () => {
    it('aggregates active loans by currency using BigInt cents and sorts upcomingDues ascending', async () => {
      loansRepository.findManyByUser.mockResolvedValue([
        makeLoanRecord({
          id: LOAN_HOME,
          financialAccountId: ACC_HOME_LOAN,
          accountName: 'Home Loan',
          currency: 'INR',
          principalAmount: '500000.00',
          accountBalance: '-300000.00',
          emiAmount: '12500.50',
          nextDueDate: '2027-01-15',
        }),
        makeLoanRecord({
          id: LOAN_CAR,
          financialAccountId: ACC_CAR_LOAN,
          accountName: 'Car Loan',
          currency: 'INR',
          principalAmount: '200000.00',
          accountBalance: '-50000.25',
          emiAmount: '7500.75',
          nextDueDate: '2027-01-05',
        }),
        makeLoanRecord({
          id: LOAN_USD,
          financialAccountId: ACC_USD_LOAN,
          accountName: 'Education Loan',
          currency: 'USD',
          principalAmount: '10000.00',
          accountBalance: '-4000.00',
          emiAmount: '350.00',
          nextDueDate: '2027-01-10',
        }),
      ]);

      const summary = await service.getSummary(USER_A);

      expect(loansRepository.findManyByUser).toHaveBeenCalledWith(USER_A, false);
      expect(summary.currencies).toEqual([
        {
          currency: 'INR',
          totalOutstandingDebt: '350000.25',
          totalPrincipal: '700000.00',
          totalPaidPrincipal: '349999.75',
          totalMonthlyEmi: '20001.25',
          activeLoanCount: 2,
        },
        {
          currency: 'USD',
          totalOutstandingDebt: '4000.00',
          totalPrincipal: '10000.00',
          totalPaidPrincipal: '6000.00',
          totalMonthlyEmi: '350.00',
          activeLoanCount: 1,
        },
      ]);

      expect(summary.upcomingDues).toEqual([
        {
          loanId: LOAN_CAR,
          financialAccountId: ACC_CAR_LOAN,
          accountName: 'Car Loan',
          currency: 'INR',
          emiAmount: '7500.75',
          nextDueDate: '2027-01-05',
          outstandingBalance: '50000.25',
        },
        {
          loanId: LOAN_USD,
          financialAccountId: ACC_USD_LOAN,
          accountName: 'Education Loan',
          currency: 'USD',
          emiAmount: '350.00',
          nextDueDate: '2027-01-10',
          outstandingBalance: '4000.00',
        },
        {
          loanId: LOAN_HOME,
          financialAccountId: ACC_HOME_LOAN,
          accountName: 'Home Loan',
          currency: 'INR',
          emiAmount: '12500.50',
          nextDueDate: '2027-01-15',
          outstandingBalance: '300000.00',
        },
      ]);
    });
  });
});
