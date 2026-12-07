import { toFinancialAccountId, type LoanDetailId, type UserId } from '@fin-folio/db';
import { LoggerFactory, type LoggerService } from '@fin-folio/o11y/nestjs';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AccountsRepository } from '../accounts/accounts.repository';
import { formatCentsToDecimal, parseDecimalToCents } from '../common/money.utils';
import { LoansRepository, type UpdateLoanRecord } from './loans.repository';
import type { CreateLoanInput, ListLoansQuery, UpdateLoanInput } from './loans.schemas';
import type {
  CurrencyLoanSummary,
  LoanItem,
  LoanRecord,
  LoanSummaryResponse,
  UpcomingLoanDue,
} from './loans.types';

const PG_UNIQUE_VIOLATION = '23505';
const DUPLICATE_LOAN_MESSAGE = 'Loan details already exist for this financial account';

function isPgUniqueViolation(err: unknown): boolean {
  if (typeof err !== 'object' || err === null) return false;
  const directCode = (err as { code?: unknown }).code;
  if (directCode === PG_UNIQUE_VIOLATION) return true;
  const cause = (err as { cause?: unknown }).cause;
  return (
    typeof cause === 'object' &&
    cause !== null &&
    (cause as { code?: unknown }).code === PG_UNIQUE_VIOLATION
  );
}

export function computeRepaymentProgressPct(paidCents: bigint, principalCents: bigint): number {
  if (principalCents <= 0n || paidCents <= 0n) {
    return 0;
  }
  const scaled = paidCents * 10000n;
  const half = principalCents / 2n;
  const roundedBasisPoints = (scaled + half) / principalCents;
  const pct = Number(roundedBasisPoints) / 100;
  return Math.min(100, Math.max(0, pct));
}

export function computeLoanProgress(record: LoanRecord): LoanItem {
  const balanceCents = parseDecimalToCents(record.accountBalance);
  const principalCents = parseDecimalToCents(record.principalAmount);
  const emiCents = parseDecimalToCents(record.emiAmount);
  const interestRateCents = parseDecimalToCents(record.interestRate);

  const outstandingCents = balanceCents < 0n ? -balanceCents : 0n;
  const rawPaidCents = principalCents - outstandingCents;
  const paidCents = rawPaidCents > 0n ? rawPaidCents : 0n;

  return {
    id: record.id,
    financialAccountId: record.financialAccountId,
    accountName: record.accountName,
    institution: record.institution,
    currency: record.currency,
    accountBalance: formatCentsToDecimal(balanceCents),
    isActive: record.isActive,
    principalAmount: formatCentsToDecimal(principalCents),
    interestRate: formatCentsToDecimal(interestRateCents),
    emiAmount: formatCentsToDecimal(emiCents),
    tenureMonths: record.tenureMonths,
    startDate: record.startDate,
    nextDueDate: record.nextDueDate,
    outstandingBalance: formatCentsToDecimal(outstandingCents),
    paidPrincipal: formatCentsToDecimal(paidCents),
    repaymentProgressPct: computeRepaymentProgressPct(paidCents, principalCents),
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  };
}

@Injectable()
export class LoansService {
  private readonly logger: LoggerService;

  constructor(
    private readonly loansRepository: LoansRepository,
    private readonly accountsRepository: AccountsRepository,
    loggerFactory: LoggerFactory,
  ) {
    this.logger = loggerFactory.create(LoansService.name);
  }

  async list(userId: UserId, query: ListLoansQuery): Promise<LoanItem[]> {
    const records = await this.loansRepository.findManyByUser(userId, query.includeInactive);
    return records.map(computeLoanProgress);
  }

  async getSummary(userId: UserId): Promise<LoanSummaryResponse> {
    const records = await this.loansRepository.findManyByUser(userId, false);
    const items = records.map(computeLoanProgress);

    const byCurrency = new Map<
      string,
      {
        totalOutstandingCents: bigint;
        totalPrincipalCents: bigint;
        totalPaidCents: bigint;
        totalMonthlyEmiCents: bigint;
        activeLoanCount: number;
      }
    >();

    for (const item of items) {
      const acc = byCurrency.get(item.currency) ?? {
        totalOutstandingCents: 0n,
        totalPrincipalCents: 0n,
        totalPaidCents: 0n,
        totalMonthlyEmiCents: 0n,
        activeLoanCount: 0,
      };

      acc.totalOutstandingCents += parseDecimalToCents(item.outstandingBalance);
      acc.totalPrincipalCents += parseDecimalToCents(item.principalAmount);
      acc.totalPaidCents += parseDecimalToCents(item.paidPrincipal);
      acc.totalMonthlyEmiCents += parseDecimalToCents(item.emiAmount);
      acc.activeLoanCount += 1;

      byCurrency.set(item.currency, acc);
    }

    const currencies: CurrencyLoanSummary[] = Array.from(byCurrency.entries())
      .sort(([currencyA], [currencyB]) => currencyA.localeCompare(currencyB))
      .map(([currency, acc]) => ({
        currency,
        totalOutstandingDebt: formatCentsToDecimal(acc.totalOutstandingCents),
        totalPrincipal: formatCentsToDecimal(acc.totalPrincipalCents),
        totalPaidPrincipal: formatCentsToDecimal(acc.totalPaidCents),
        totalMonthlyEmi: formatCentsToDecimal(acc.totalMonthlyEmiCents),
        activeLoanCount: acc.activeLoanCount,
      }));

    const upcomingDues: UpcomingLoanDue[] = [...items]
      .sort((a, b) => {
        const dueCmp = a.nextDueDate.localeCompare(b.nextDueDate);
        return dueCmp !== 0 ? dueCmp : a.id.localeCompare(b.id);
      })
      .map(item => ({
        loanId: item.id,
        financialAccountId: item.financialAccountId,
        accountName: item.accountName,
        currency: item.currency,
        emiAmount: item.emiAmount,
        nextDueDate: item.nextDueDate,
        outstandingBalance: item.outstandingBalance,
      }));

    return { currencies, upcomingDues };
  }

  async getById(userId: UserId, id: LoanDetailId): Promise<LoanItem> {
    const record = await this.loansRepository.findByIdAndUser(id, userId);

    if (!record) {
      throw new NotFoundException('Loan not found');
    }

    return computeLoanProgress(record);
  }

  async create(userId: UserId, input: CreateLoanInput): Promise<LoanItem> {
    const financialAccountId = toFinancialAccountId(input.financialAccountId);
    const account = await this.accountsRepository.findByIdAndUser(financialAccountId, userId);

    if (!account) {
      throw new NotFoundException('Financial account not found');
    }

    if (account.type !== 'loan') {
      throw new BadRequestException('Loan details can only be attached to accounts of type "loan"');
    }

    const existing = await this.loansRepository.findByFinancialAccountId(financialAccountId);
    if (existing) {
      throw new ConflictException(DUPLICATE_LOAN_MESSAGE);
    }

    let created: LoanRecord;
    try {
      created = await this.loansRepository.create({
        financialAccountId,
        userIdentityId: userId,
        principalAmount: input.principalAmount,
        interestRate: input.interestRate,
        emiAmount: input.emiAmount,
        tenureMonths: input.tenureMonths,
        startDate: input.startDate,
        nextDueDate: input.nextDueDate,
      });
    } catch (err: unknown) {
      if (isPgUniqueViolation(err)) {
        throw new ConflictException(DUPLICATE_LOAN_MESSAGE);
      }
      throw err;
    }

    this.logger.info('Created loan details', {
      userId,
      loanId: created.id,
      financialAccountId: created.financialAccountId,
      currency: created.currency,
    });

    return computeLoanProgress(created);
  }

  async update(userId: UserId, id: LoanDetailId, input: UpdateLoanInput): Promise<LoanItem> {
    const existing = await this.loansRepository.findByIdAndUser(id, userId);

    if (!existing) {
      throw new NotFoundException('Loan not found');
    }

    const mergedStartDate = input.startDate ?? existing.startDate;
    const mergedNextDueDate = input.nextDueDate ?? existing.nextDueDate;

    if (mergedNextDueDate < mergedStartDate) {
      throw new BadRequestException('nextDueDate must be on or after startDate');
    }

    const updateData: UpdateLoanRecord = {};
    if (input.principalAmount !== undefined) updateData.principalAmount = input.principalAmount;
    if (input.interestRate !== undefined) updateData.interestRate = input.interestRate;
    if (input.emiAmount !== undefined) updateData.emiAmount = input.emiAmount;
    if (input.tenureMonths !== undefined) updateData.tenureMonths = input.tenureMonths;
    if (input.startDate !== undefined) updateData.startDate = input.startDate;
    if (input.nextDueDate !== undefined) updateData.nextDueDate = input.nextDueDate;

    const updated = await this.loansRepository.updateByIdAndUser(id, userId, updateData);

    if (!updated) {
      throw new NotFoundException('Loan not found');
    }

    this.logger.debug('Updated loan details', {
      userId,
      loanId: updated.id,
    });

    return computeLoanProgress(updated);
  }

  async remove(userId: UserId, id: LoanDetailId): Promise<void> {
    const deleted = await this.loansRepository.deleteByIdAndUser(id, userId);

    if (!deleted) {
      throw new NotFoundException('Loan not found');
    }

    this.logger.info('Deleted loan details', {
      userId,
      loanId: deleted.id,
    });
  }
}
