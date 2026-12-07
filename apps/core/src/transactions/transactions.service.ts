import {
  toFinancialAccountId,
  toTransactionCategoryId,
  type FinancialAccountId,
  type TransactionCategoryId,
  type TransactionId,
  type TransactionStatus,
  type TransactionType,
  type UserId,
} from '@fin-folio/db';
import { LoggerFactory, type LoggerService } from '@fin-folio/o11y/nestjs';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { AccountsRepository } from '../accounts/accounts.repository';
import { CategoriesRepository } from '../categories/categories.repository';
import type { DbExecutor } from '../common/db.types';
import { formatCentsToDecimal, parseDecimalToCents } from '../common/money.utils';
import { TransactionsRepository, type UpdateTransactionRecord } from './transactions.repository';
import type {
  CreateTransactionInput,
  CreateTransferInput,
  ListTransactionsQuery,
  MonthlySummaryQuery,
  UpdateTransactionInput,
} from './transactions.schemas';
import type {
  CategorySummaryItem,
  CreateTransferResponse,
  CurrencyMonthlySummary,
  MonthlySummaryResponse,
  PaginatedTransactionsResponse,
  TransactionRecord,
  TransactionResponse,
  UpdateTransactionResponse,
} from './transactions.types';

const PG_UNIQUE_VIOLATION = '23505';
const DUPLICATE_REFERENCE_MESSAGE =
  'A transaction with this reference ID already exists for this account';
const TRANSFER_IMMUTABLE_FIELDS_MESSAGE =
  'Cannot change account, type, currency, or reference ID on a transfer; delete and recreate the transfer instead';
const UNCATEGORIZED_KEY = '__uncategorized__';
const UNCATEGORIZED_NAME = 'Uncategorized';

export function computeBalanceEffectCents(
  type: TransactionType,
  status: TransactionStatus,
  amount: string,
): bigint {
  if (status !== 'posted') {
    return 0n;
  }

  const cents = parseDecimalToCents(amount);
  return type === 'credit' ? cents : -cents;
}

export function computeSavingsRate(
  netSavingsCents: bigint,
  totalIncomeCents: bigint,
): number | null {
  if (totalIncomeCents === 0n) {
    return null;
  }

  // Round (netSavingsCents / totalIncomeCents) * 100 to 2 decimal places using exact BigInt arithmetic
  const scaled = netSavingsCents * 10000n;
  const half = totalIncomeCents / 2n;
  const roundedBasisPoints =
    scaled >= 0n ? (scaled + half) / totalIncomeCents : (scaled - half) / totalIncomeCents;

  return Number(roundedBasisPoints) / 100;
}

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

function toTransactionResponse(record: TransactionRecord): TransactionResponse {
  return {
    id: record.id,
    financialAccountId: record.financialAccountId,
    categoryId: record.categoryId,
    transferTransactionId: record.transferTransactionId,
    amount: record.amount,
    currency: record.currency,
    type: record.type,
    status: record.status,
    payee: record.payee,
    description: record.description,
    note: record.note,
    referenceId: record.referenceId,
    date: record.date,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  };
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

interface CategoryBucket {
  categoryId: TransactionCategoryId | null;
  categoryName: string;
  categoryIcon: string | null;
  categoryColor: string | null;
  totalCents: bigint;
  count: number;
}

interface CurrencyMonthlyAccumulator {
  totalIncomeCents: bigint;
  totalExpensesCents: bigint;
  transactionCount: number;
  expensesByCategory: Map<string, CategoryBucket>;
  incomeByCategory: Map<string, CategoryBucket>;
}

function sortCategoryBuckets(buckets: Map<string, CategoryBucket>): CategorySummaryItem[] {
  return Array.from(buckets.values())
    .sort((a, b) => {
      if (b.totalCents !== a.totalCents) {
        return b.totalCents > a.totalCents ? 1 : -1;
      }
      return a.categoryName.localeCompare(b.categoryName);
    })
    .map(bucket => ({
      categoryId: bucket.categoryId,
      categoryName: bucket.categoryName,
      categoryIcon: bucket.categoryIcon,
      categoryColor: bucket.categoryColor,
      total: formatCentsToDecimal(bucket.totalCents),
      count: bucket.count,
    }));
}

@Injectable()
export class TransactionsService {
  private readonly logger: LoggerService;

  constructor(
    private readonly transactionsRepository: TransactionsRepository,
    private readonly accountsRepository: AccountsRepository,
    private readonly categoriesRepository: CategoriesRepository,
    loggerFactory: LoggerFactory,
  ) {
    this.logger = loggerFactory.create(TransactionsService.name);
  }

  async list(userId: UserId, query: ListTransactionsQuery): Promise<PaginatedTransactionsResponse> {
    const { items, total } = await this.transactionsRepository.findPaginatedByUser(userId, {
      accountId: query.accountId ? toFinancialAccountId(query.accountId) : undefined,
      categoryId: query.categoryId ? toTransactionCategoryId(query.categoryId) : undefined,
      type: query.type,
      status: query.status,
      fromDate: query.fromDate,
      toDate: query.toDate,
      includeTransfers: query.includeTransfers,
      search: query.search,
      page: query.page,
      limit: query.limit,
    });

    const totalPages = total === 0 ? 0 : Math.ceil(total / query.limit);

    return {
      transactions: items.map(toTransactionResponse),
      pagination: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages,
      },
    };
  }

  async getById(userId: UserId, id: TransactionId): Promise<TransactionResponse> {
    const record = await this.transactionsRepository.findByIdAndUser(id, userId);

    if (!record) {
      throw new NotFoundException('Transaction not found');
    }

    return toTransactionResponse(record);
  }

  async create(userId: UserId, input: CreateTransactionInput): Promise<TransactionResponse> {
    const accountId = toFinancialAccountId(input.financialAccountId);
    const categoryId =
      input.categoryId !== undefined && input.categoryId !== null
        ? toTransactionCategoryId(input.categoryId)
        : null;

    const created = await this.transactionsRepository.transaction(async tx => {
      const account = await this.accountsRepository.findByIdAndUser(accountId, userId, tx);
      if (!account) {
        throw new NotFoundException('Account not found');
      }
      if (!account.isActive) {
        throw new BadRequestException('Cannot add transactions to an archived account');
      }

      if (categoryId !== null) {
        await this.assertCategoryVisible(userId, categoryId, tx);
      }

      let record: TransactionRecord;
      try {
        record = await this.transactionsRepository.create(
          {
            financialAccountId: account.id,
            userIdentityId: userId,
            categoryId,
            transferTransactionId: null,
            amount: input.amount,
            currency: input.currency ?? account.currency,
            type: input.type,
            status: input.status,
            payee: input.payee ?? null,
            description: input.description ?? null,
            note: input.note ?? null,
            referenceId: input.referenceId ?? null,
            date: input.date,
          },
          tx,
        );
      } catch (err: unknown) {
        if (isPgUniqueViolation(err)) {
          throw new ConflictException(DUPLICATE_REFERENCE_MESSAGE);
        }
        throw err;
      }

      const deltaCents = computeBalanceEffectCents(record.type, record.status, record.amount);
      if (deltaCents !== 0n) {
        await this.adjustAccountBalance(account.id, userId, deltaCents, tx);
      }

      return record;
    });

    this.logger.info('Created transaction', {
      userId,
      transactionId: created.id,
      accountId: created.financialAccountId,
      type: created.type,
      status: created.status,
    });

    return toTransactionResponse(created);
  }

  async createTransfer(
    userId: UserId,
    input: CreateTransferInput,
  ): Promise<CreateTransferResponse> {
    if (input.fromAccountId === input.toAccountId) {
      throw new BadRequestException('Source and destination accounts must be different');
    }

    const fromAccountId = toFinancialAccountId(input.fromAccountId);
    const toAccountId = toFinancialAccountId(input.toAccountId);
    const categoryId =
      input.categoryId !== undefined && input.categoryId !== null
        ? toTransactionCategoryId(input.categoryId)
        : null;

    const result = await this.transactionsRepository.transaction(async tx => {
      const [fromAccount, toAccount] = await Promise.all([
        this.accountsRepository.findByIdAndUser(fromAccountId, userId, tx),
        this.accountsRepository.findByIdAndUser(toAccountId, userId, tx),
      ]);

      if (!fromAccount) {
        throw new NotFoundException('Source account not found');
      }
      if (!toAccount) {
        throw new NotFoundException('Destination account not found');
      }
      if (!fromAccount.isActive || !toAccount.isActive) {
        throw new BadRequestException('Cannot transfer using an archived account');
      }
      if (fromAccount.currency !== toAccount.currency) {
        throw new BadRequestException('Transfer accounts must have the same currency');
      }

      if (categoryId !== null) {
        await this.assertCategoryVisible(userId, categoryId, tx);
      }

      const debitLeg = await this.transactionsRepository.create(
        {
          financialAccountId: fromAccount.id,
          userIdentityId: userId,
          categoryId,
          transferTransactionId: null,
          amount: input.amount,
          currency: fromAccount.currency,
          type: 'debit',
          status: input.status,
          payee: input.payee ?? null,
          description: input.description ?? null,
          note: input.note ?? null,
          referenceId: null,
          date: input.date,
        },
        tx,
      );

      const creditLeg = await this.transactionsRepository.create(
        {
          financialAccountId: toAccount.id,
          userIdentityId: userId,
          categoryId,
          transferTransactionId: debitLeg.id,
          amount: input.amount,
          currency: toAccount.currency,
          type: 'credit',
          status: input.status,
          payee: input.payee ?? null,
          description: input.description ?? null,
          note: input.note ?? null,
          referenceId: null,
          date: input.date,
        },
        tx,
      );

      const linkedDebitLeg = await this.transactionsRepository.updateByIdAndUser(
        debitLeg.id,
        userId,
        { transferTransactionId: creditLeg.id },
        tx,
      );

      if (!linkedDebitLeg) {
        throw new InternalServerErrorException('Failed to link transfer legs');
      }

      const fromDeltaCents = computeBalanceEffectCents('debit', input.status, input.amount);
      const toDeltaCents = computeBalanceEffectCents('credit', input.status, input.amount);

      if (fromDeltaCents !== 0n) {
        await this.adjustAccountBalance(fromAccount.id, userId, fromDeltaCents, tx);
      }
      if (toDeltaCents !== 0n) {
        await this.adjustAccountBalance(toAccount.id, userId, toDeltaCents, tx);
      }

      return {
        debitTransaction: linkedDebitLeg,
        creditTransaction: creditLeg,
      };
    });

    this.logger.info('Created paired transfer', {
      userId,
      debitTransactionId: result.debitTransaction.id,
      creditTransactionId: result.creditTransaction.id,
      fromAccountId,
      toAccountId,
      status: input.status,
    });

    return {
      debitTransaction: toTransactionResponse(result.debitTransaction),
      creditTransaction: toTransactionResponse(result.creditTransaction),
    };
  }

  async update(
    userId: UserId,
    id: TransactionId,
    input: UpdateTransactionInput,
  ): Promise<UpdateTransactionResponse> {
    const result = await this.transactionsRepository.transaction(async tx => {
      const existing = await this.transactionsRepository.findByIdAndUser(id, userId, tx);
      if (!existing) {
        throw new NotFoundException('Transaction not found');
      }

      if (existing.transferTransactionId !== null) {
        return this.updateTransferPair(userId, existing, input, tx);
      }

      return this.updateNormalTransaction(userId, existing, input, tx);
    });

    this.logger.debug('Updated transaction', {
      userId,
      transactionId: result.transaction.id,
      counterpartTransactionId: result.counterpartTransaction?.id,
    });

    return result;
  }

  async remove(userId: UserId, id: TransactionId): Promise<void> {
    const deletedIds = await this.transactionsRepository.transaction(async tx => {
      const existing = await this.transactionsRepository.findByIdAndUser(id, userId, tx);
      if (!existing) {
        throw new NotFoundException('Transaction not found');
      }

      if (existing.transferTransactionId !== null) {
        const counterpart = await this.transactionsRepository.findByIdAndUser(
          existing.transferTransactionId,
          userId,
          tx,
        );

        await this.transactionsRepository.deleteByIdAndUser(existing.id, userId, tx);
        const existingEffect = computeBalanceEffectCents(
          existing.type,
          existing.status,
          existing.amount,
        );
        if (existingEffect !== 0n) {
          await this.adjustAccountBalance(existing.financialAccountId, userId, -existingEffect, tx);
        }

        if (counterpart) {
          await this.transactionsRepository.deleteByIdAndUser(counterpart.id, userId, tx);
          const counterpartEffect = computeBalanceEffectCents(
            counterpart.type,
            counterpart.status,
            counterpart.amount,
          );
          if (counterpartEffect !== 0n) {
            await this.adjustAccountBalance(
              counterpart.financialAccountId,
              userId,
              -counterpartEffect,
              tx,
            );
          }
          return [existing.id, counterpart.id];
        }

        return [existing.id];
      }

      await this.transactionsRepository.deleteByIdAndUser(existing.id, userId, tx);
      const oldEffect = computeBalanceEffectCents(existing.type, existing.status, existing.amount);
      if (oldEffect !== 0n) {
        await this.adjustAccountBalance(existing.financialAccountId, userId, -oldEffect, tx);
      }

      return [existing.id];
    });

    this.logger.info('Deleted transaction', {
      userId,
      transactionIds: deletedIds,
    });
  }

  async getMonthlySummary(
    userId: UserId,
    query: MonthlySummaryQuery,
  ): Promise<MonthlySummaryResponse> {
    const month = query.month ?? getCurrentUtcMonth();
    const { fromDate, toDate } = getMonthDateRange(month);

    let accountId: FinancialAccountId | undefined;
    if (query.accountId !== undefined) {
      accountId = toFinancialAccountId(query.accountId);
      const account = await this.accountsRepository.findByIdAndUser(accountId, userId);
      if (!account) {
        throw new NotFoundException('Account not found');
      }
    }

    const rows = await this.transactionsRepository.findPostedNonTransferByMonth(userId, {
      fromDate,
      toDate,
      accountId,
      currency: query.currency,
    });

    const byCurrency = new Map<string, CurrencyMonthlyAccumulator>();

    for (const row of rows) {
      let bucket = byCurrency.get(row.currency);
      if (!bucket) {
        bucket = {
          totalIncomeCents: 0n,
          totalExpensesCents: 0n,
          transactionCount: 0,
          expensesByCategory: new Map(),
          incomeByCategory: new Map(),
        };
        byCurrency.set(row.currency, bucket);
      }

      const amountCents = parseDecimalToCents(row.amount);
      bucket.transactionCount += 1;

      const categoryKey = row.categoryId ?? UNCATEGORIZED_KEY;
      const targetMap = row.type === 'credit' ? bucket.incomeByCategory : bucket.expensesByCategory;

      if (row.type === 'credit') {
        bucket.totalIncomeCents += amountCents;
      } else {
        bucket.totalExpensesCents += amountCents;
      }

      const existingCategory = targetMap.get(categoryKey);
      if (existingCategory) {
        existingCategory.totalCents += amountCents;
        existingCategory.count += 1;
      } else {
        targetMap.set(categoryKey, {
          categoryId: row.categoryId,
          categoryName: row.categoryName ?? UNCATEGORIZED_NAME,
          categoryIcon: row.categoryIcon,
          categoryColor: row.categoryColor,
          totalCents: amountCents,
          count: 1,
        });
      }
    }

    const currencies: CurrencyMonthlySummary[] = Array.from(byCurrency.entries())
      .sort(([currencyA], [currencyB]) => currencyA.localeCompare(currencyB))
      .map(([currency, bucket]) => {
        const netSavingsCents = bucket.totalIncomeCents - bucket.totalExpensesCents;

        return {
          currency,
          totalIncome: formatCentsToDecimal(bucket.totalIncomeCents),
          totalExpenses: formatCentsToDecimal(bucket.totalExpensesCents),
          netSavings: formatCentsToDecimal(netSavingsCents),
          savingsRate: computeSavingsRate(netSavingsCents, bucket.totalIncomeCents),
          transactionCount: bucket.transactionCount,
          expensesByCategory: sortCategoryBuckets(bucket.expensesByCategory),
          incomeByCategory: sortCategoryBuckets(bucket.incomeByCategory),
        };
      });

    return {
      month,
      fromDate,
      toDate,
      currencies,
    };
  }

  private async updateTransferPair(
    userId: UserId,
    existing: TransactionRecord,
    input: UpdateTransactionInput,
    tx: DbExecutor,
  ): Promise<UpdateTransactionResponse> {
    if (
      input.type !== undefined ||
      input.financialAccountId !== undefined ||
      input.currency !== undefined ||
      input.referenceId !== undefined
    ) {
      throw new BadRequestException(TRANSFER_IMMUTABLE_FIELDS_MESSAGE);
    }

    const counterpart = existing.transferTransactionId
      ? await this.transactionsRepository.findByIdAndUser(
          existing.transferTransactionId,
          userId,
          tx,
        )
      : null;

    let resolvedCategoryId: TransactionCategoryId | null | undefined;
    if (input.categoryId !== undefined) {
      if (input.categoryId === null) {
        resolvedCategoryId = null;
      } else {
        const categoryId = toTransactionCategoryId(input.categoryId);
        await this.assertCategoryVisible(userId, categoryId, tx);
        resolvedCategoryId = categoryId;
      }
    }

    const sharedPatch: UpdateTransactionRecord = {};
    if (input.amount !== undefined) sharedPatch.amount = input.amount;
    if (input.date !== undefined) sharedPatch.date = input.date;
    if (input.status !== undefined) sharedPatch.status = input.status;
    if (resolvedCategoryId !== undefined) sharedPatch.categoryId = resolvedCategoryId;
    if (input.payee !== undefined) sharedPatch.payee = input.payee;
    if (input.description !== undefined) sharedPatch.description = input.description;
    if (input.note !== undefined) sharedPatch.note = input.note;

    const updatedExisting = await this.transactionsRepository.updateByIdAndUser(
      existing.id,
      userId,
      sharedPatch,
      tx,
    );

    if (!updatedExisting) {
      throw new NotFoundException('Transaction not found');
    }

    const existingDelta =
      computeBalanceEffectCents(
        updatedExisting.type,
        updatedExisting.status,
        updatedExisting.amount,
      ) - computeBalanceEffectCents(existing.type, existing.status, existing.amount);

    if (existingDelta !== 0n) {
      await this.adjustAccountBalance(existing.financialAccountId, userId, existingDelta, tx);
    }

    let updatedCounterpart: TransactionRecord | null = null;
    if (counterpart) {
      updatedCounterpart = await this.transactionsRepository.updateByIdAndUser(
        counterpart.id,
        userId,
        sharedPatch,
        tx,
      );

      if (updatedCounterpart) {
        const counterpartDelta =
          computeBalanceEffectCents(
            updatedCounterpart.type,
            updatedCounterpart.status,
            updatedCounterpart.amount,
          ) - computeBalanceEffectCents(counterpart.type, counterpart.status, counterpart.amount);

        if (counterpartDelta !== 0n) {
          await this.adjustAccountBalance(
            counterpart.financialAccountId,
            userId,
            counterpartDelta,
            tx,
          );
        }
      }
    }

    return {
      transaction: toTransactionResponse(updatedExisting),
      counterpartTransaction: updatedCounterpart
        ? toTransactionResponse(updatedCounterpart)
        : undefined,
    };
  }

  private async updateNormalTransaction(
    userId: UserId,
    existing: TransactionRecord,
    input: UpdateTransactionInput,
    tx: DbExecutor,
  ): Promise<UpdateTransactionResponse> {
    let targetAccountId: FinancialAccountId | undefined;
    if (input.financialAccountId !== undefined) {
      const nextAccountId = toFinancialAccountId(input.financialAccountId);
      if (nextAccountId !== existing.financialAccountId) {
        const targetAccount = await this.accountsRepository.findByIdAndUser(
          nextAccountId,
          userId,
          tx,
        );
        if (!targetAccount) {
          throw new NotFoundException('Account not found');
        }
        if (!targetAccount.isActive) {
          throw new BadRequestException('Cannot move transactions to an archived account');
        }
        targetAccountId = nextAccountId;
      }
    }

    let resolvedCategoryId: TransactionCategoryId | null | undefined;
    if (input.categoryId !== undefined) {
      if (input.categoryId === null) {
        resolvedCategoryId = null;
      } else {
        const categoryId = toTransactionCategoryId(input.categoryId);
        await this.assertCategoryVisible(userId, categoryId, tx);
        resolvedCategoryId = categoryId;
      }
    }

    const patch: UpdateTransactionRecord = {};
    if (targetAccountId !== undefined) patch.financialAccountId = targetAccountId;
    if (resolvedCategoryId !== undefined) patch.categoryId = resolvedCategoryId;
    if (input.amount !== undefined) patch.amount = input.amount;
    if (input.currency !== undefined) patch.currency = input.currency;
    if (input.type !== undefined) patch.type = input.type;
    if (input.status !== undefined) patch.status = input.status;
    if (input.payee !== undefined) patch.payee = input.payee;
    if (input.description !== undefined) patch.description = input.description;
    if (input.note !== undefined) patch.note = input.note;
    if (input.referenceId !== undefined) patch.referenceId = input.referenceId;
    if (input.date !== undefined) patch.date = input.date;

    let updated: TransactionRecord | null;
    try {
      updated = await this.transactionsRepository.updateByIdAndUser(existing.id, userId, patch, tx);
    } catch (err: unknown) {
      if (isPgUniqueViolation(err)) {
        throw new ConflictException(DUPLICATE_REFERENCE_MESSAGE);
      }
      throw err;
    }

    if (!updated) {
      throw new NotFoundException('Transaction not found');
    }

    const oldEffect = computeBalanceEffectCents(existing.type, existing.status, existing.amount);
    const newEffect = computeBalanceEffectCents(updated.type, updated.status, updated.amount);

    if (updated.financialAccountId === existing.financialAccountId) {
      const delta = newEffect - oldEffect;
      if (delta !== 0n) {
        await this.adjustAccountBalance(existing.financialAccountId, userId, delta, tx);
      }
    } else {
      if (oldEffect !== 0n) {
        await this.adjustAccountBalance(existing.financialAccountId, userId, -oldEffect, tx);
      }
      if (newEffect !== 0n) {
        await this.adjustAccountBalance(updated.financialAccountId, userId, newEffect, tx);
      }
    }

    return { transaction: toTransactionResponse(updated) };
  }

  private async assertCategoryVisible(
    userId: UserId,
    categoryId: TransactionCategoryId,
    tx: DbExecutor,
  ): Promise<void> {
    const category = await this.categoriesRepository.findById(categoryId, tx);
    if (!category || (!category.isSystem && category.userIdentityId !== userId)) {
      throw new BadRequestException('Category not found');
    }
  }

  private async adjustAccountBalance(
    accountId: FinancialAccountId,
    userId: UserId,
    deltaCents: bigint,
    tx: DbExecutor,
  ): Promise<void> {
    const updatedAccount = await this.accountsRepository.adjustBalanceByIdAndUser(
      accountId,
      userId,
      formatCentsToDecimal(deltaCents),
      tx,
    );

    if (!updatedAccount) {
      throw new InternalServerErrorException('Failed to update account balance');
    }
  }
}
