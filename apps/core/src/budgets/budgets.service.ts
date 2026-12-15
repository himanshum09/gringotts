import {
  toTransactionCategoryId,
  type BudgetId,
  type TransactionCategoryId,
  type UserId,
} from '@fin-folio/db';
import { LoggerFactory, type LoggerService } from '@fin-folio/o11y/nestjs';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { CategoriesRepository } from '../categories/categories.repository';
import type { CategoryRecord } from '../categories/categories.types';
import { formatCentsToDecimal, parseDecimalToCents } from '../common/money.utils';
import { TransactionsRepository } from '../transactions/transactions.repository';
import type { MonthlyTransactionRow } from '../transactions/transactions.types';
import { BudgetsRepository } from './budgets.repository';
import type { CreateBudgetInput, ListBudgetsQuery, UpdateBudgetInput } from './budgets.schemas';
import type {
  BudgetProgressItem,
  BudgetRecord,
  BudgetStatus,
  BudgetSummaryResponse,
  CurrencyBudgetSummary,
  ListBudgetsResponse,
} from './budgets.types';

const PG_UNIQUE_VIOLATION = '23505';
const DUPLICATE_BUDGET_MESSAGE = 'A budget already exists for this month, currency, and category';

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

function getRecordDateWindow(record: BudgetRecord): { fromDate: string; toDate: string } {
  if (record.periodType === 'custom' && record.startDate && record.endDate) {
    return {
      fromDate: record.startDate,
      toDate: record.endDate,
    };
  }
  return getMonthDateRange(record.month!);
}

export function computeBudgetStatus(spentCents: bigint, limitCents: bigint): BudgetStatus {
  if (spentCents > limitCents) {
    return 'exceeded';
  }
  if (spentCents * 100n >= limitCents * 80n) {
    return 'warning';
  }
  return 'on_track';
}

export function computePercentUsed(spentCents: bigint, limitCents: bigint): number {
  const scaled = spentCents * 10000n;
  const half = limitCents / 2n;
  const roundedBasisPoints = (scaled + half) / limitCents;
  return Number(roundedBasisPoints) / 100;
}

export function computeBudgetProgress(
  record: BudgetRecord,
  spentCents: bigint,
): BudgetProgressItem {
  const limitCents = parseDecimalToCents(record.amount);
  const remainingCents = limitCents - spentCents;

  return {
    id: record.id,
    categoryId: record.categoryId,
    categoryName: record.categoryName,
    categoryIcon: record.categoryIcon,
    categoryColor: record.categoryColor,
    periodType: record.periodType,
    name: record.name,
    month: record.month,
    startDate: record.startDate,
    endDate: record.endDate,
    currency: record.currency,
    limit: formatCentsToDecimal(limitCents),
    spent: formatCentsToDecimal(spentCents),
    remaining: formatCentsToDecimal(remainingCents),
    percentUsed: computePercentUsed(spentCents, limitCents),
    status: computeBudgetStatus(spentCents, limitCents),
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  };
}

export function buildDescendantCategoryMap(
  categories: CategoryRecord[],
): Map<TransactionCategoryId, Set<TransactionCategoryId>> {
  const childrenByParent = new Map<TransactionCategoryId, TransactionCategoryId[]>();

  for (const cat of categories) {
    if (cat.parentCategoryId !== null) {
      const children = childrenByParent.get(cat.parentCategoryId) ?? [];
      children.push(cat.id);
      childrenByParent.set(cat.parentCategoryId, children);
    }
  }

  const descendantMap = new Map<TransactionCategoryId, Set<TransactionCategoryId>>();

  for (const cat of categories) {
    const descendants = new Set<TransactionCategoryId>();
    const stack: TransactionCategoryId[] = [cat.id];

    while (stack.length > 0) {
      const current = stack.pop()!;
      if (descendants.has(current)) {
        continue;
      }
      descendants.add(current);
      const children = childrenByParent.get(current);
      if (children) {
        for (const childId of children) {
          if (!descendants.has(childId)) {
            stack.push(childId);
          }
        }
      }
    }

    descendantMap.set(cat.id, descendants);
  }

  return descendantMap;
}

function sortBudgetItems(items: BudgetProgressItem[]): BudgetProgressItem[] {
  return [...items].sort((a, b) => {
    const aIsOverall = a.categoryId === null ? 0 : 1;
    const bIsOverall = b.categoryId === null ? 0 : 1;
    if (aIsOverall !== bIsOverall) {
      return aIsOverall - bIsOverall;
    }

    const currencyCmp = a.currency.localeCompare(b.currency);
    if (currencyCmp !== 0) {
      return currencyCmp;
    }

    return (a.categoryName ?? '').localeCompare(b.categoryName ?? '');
  });
}

@Injectable()
export class BudgetsService {
  private readonly logger: LoggerService;

  constructor(
    private readonly budgetsRepository: BudgetsRepository,
    private readonly transactionsRepository: TransactionsRepository,
    private readonly categoriesRepository: CategoriesRepository,
    loggerFactory: LoggerFactory,
  ) {
    this.logger = loggerFactory.create(BudgetsService.name);
  }

  async list(userId: UserId, query: ListBudgetsQuery): Promise<ListBudgetsResponse> {
    const periodType = query.periodType ?? 'monthly';

    if (periodType === 'custom') {
      const records = await this.budgetsRepository.findCustomByUser(userId, query.currency);
      if (records.length === 0) {
        return { month: null, budgets: [] };
      }

      const { progressItems } = await this.enrichWithProgress(userId, records, query.currency);
      return { month: null, budgets: progressItems };
    }

    const month = query.month ?? getCurrentUtcMonth();

    if (periodType === 'all') {
      const [monthlyRecords, customRecords] = await Promise.all([
        this.budgetsRepository.findByUserAndMonth(userId, month, query.currency),
        this.budgetsRepository.findCustomByUser(userId, query.currency),
      ]);

      const allRecords = [...monthlyRecords, ...customRecords];
      if (allRecords.length === 0) {
        return { month, budgets: [] };
      }

      const { progressItems } = await this.enrichWithProgress(userId, allRecords, query.currency);
      const monthlyItems = sortBudgetItems(
        progressItems.filter(item => item.periodType === 'monthly'),
      );
      const customItems = progressItems.filter(item => item.periodType === 'custom');

      return {
        month,
        budgets: [...monthlyItems, ...customItems],
      };
    }

    const records = await this.budgetsRepository.findByUserAndMonth(userId, month, query.currency);

    if (records.length === 0) {
      return { month, budgets: [] };
    }

    const { progressItems } = await this.enrichWithProgress(userId, records, query.currency);

    return {
      month,
      budgets: sortBudgetItems(progressItems),
    };
  }

  async getSummary(userId: UserId, query: ListBudgetsQuery): Promise<BudgetSummaryResponse> {
    const month = query.month ?? getCurrentUtcMonth();
    const [monthlyRecords, customRecords] = await Promise.all([
      this.budgetsRepository.findByUserAndMonth(userId, month, query.currency),
      this.budgetsRepository.findCustomByUser(userId, query.currency),
    ]);

    const [monthlyEnriched, customEnriched] = await Promise.all([
      monthlyRecords.length > 0
        ? this.enrichWithProgress(userId, monthlyRecords, query.currency)
        : Promise.resolve({
            progressItems: [] as BudgetProgressItem[],
            totalSpentByCurrency: new Map<string, bigint>(),
          }),
      customRecords.length > 0
        ? this.enrichWithProgress(userId, customRecords, query.currency)
        : Promise.resolve({
            progressItems: [] as BudgetProgressItem[],
            totalSpentByCurrency: new Map<string, bigint>(),
          }),
    ]);

    const { progressItems, totalSpentByCurrency } = monthlyEnriched;

    const byCurrency = new Map<string, BudgetProgressItem[]>();
    for (const item of progressItems) {
      const list = byCurrency.get(item.currency) ?? [];
      list.push(item);
      byCurrency.set(item.currency, list);
    }

    const currencies: CurrencyBudgetSummary[] = Array.from(byCurrency.entries())
      .sort(([currencyA], [currencyB]) => currencyA.localeCompare(currencyB))
      .map(([currency, items]) => {
        const sorted = sortBudgetItems(items);
        let overallBudget: BudgetProgressItem | null = null;
        let totalCategoryBudgetedCents = 0n;
        let onTrackCount = 0;
        let warningCount = 0;
        let exceededCount = 0;

        for (const item of sorted) {
          if (item.categoryId === null) {
            overallBudget = item;
          } else {
            totalCategoryBudgetedCents += parseDecimalToCents(item.limit);
          }

          if (item.status === 'on_track') {
            onTrackCount += 1;
          } else if (item.status === 'warning') {
            warningCount += 1;
          } else {
            exceededCount += 1;
          }
        }

        const totalSpentCents = totalSpentByCurrency.get(currency) ?? 0n;

        return {
          currency,
          overallBudget,
          totalCategoryBudgeted: formatCentsToDecimal(totalCategoryBudgetedCents),
          totalSpent: formatCentsToDecimal(totalSpentCents),
          onTrackCount,
          warningCount,
          exceededCount,
          budgets: sorted,
        };
      });

    return {
      month,
      currencies,
      eventBudgets: customEnriched.progressItems,
    };
  }

  async getById(userId: UserId, id: BudgetId): Promise<BudgetProgressItem> {
    const record = await this.budgetsRepository.findByIdAndUser(id, userId);

    if (!record) {
      throw new NotFoundException('Budget not found');
    }

    const { progressItems } = await this.enrichWithProgress(userId, [record], record.currency);

    return progressItems[0]!;
  }

  async create(userId: UserId, input: CreateBudgetInput): Promise<BudgetProgressItem> {
    const categoryId =
      input.categoryId !== undefined && input.categoryId !== null
        ? toTransactionCategoryId(input.categoryId)
        : null;

    if (categoryId !== null) {
      const category = await this.categoriesRepository.findById(categoryId);
      if (!category || (!category.isSystem && category.userIdentityId !== userId)) {
        throw new BadRequestException('Category not found');
      }
    }

    const periodType = input.periodType;

    let created: BudgetRecord;
    try {
      created = await this.budgetsRepository.create({
        userIdentityId: userId,
        categoryId,
        periodType,
        name: periodType === 'custom' ? (input.name ?? null) : null,
        month: periodType === 'monthly' ? (input.month ?? null) : null,
        startDate: periodType === 'custom' ? (input.startDate ?? null) : null,
        endDate: periodType === 'custom' ? (input.endDate ?? null) : null,
        amount: input.amount,
        currency: input.currency,
      });
    } catch (err: unknown) {
      if (isPgUniqueViolation(err)) {
        throw new ConflictException(DUPLICATE_BUDGET_MESSAGE);
      }
      throw err;
    }

    this.logger.info('Created budget', {
      userId,
      budgetId: created.id,
      periodType: created.periodType,
      month: created.month,
      startDate: created.startDate,
      endDate: created.endDate,
      currency: created.currency,
      categoryId: created.categoryId,
    });

    const { progressItems } = await this.enrichWithProgress(userId, [created], created.currency);

    return progressItems[0]!;
  }

  async update(
    userId: UserId,
    id: BudgetId,
    input: UpdateBudgetInput,
  ): Promise<BudgetProgressItem> {
    const existing = await this.budgetsRepository.findByIdAndUser(id, userId);

    if (!existing) {
      throw new NotFoundException('Budget not found');
    }

    if (existing.periodType === 'monthly') {
      if (
        input.name !== undefined ||
        input.startDate !== undefined ||
        input.endDate !== undefined
      ) {
        throw new BadRequestException('Monthly budgets only support updating amount');
      }
    } else {
      const nextStartDate = input.startDate ?? existing.startDate;
      const nextEndDate = input.endDate ?? existing.endDate;
      if (nextStartDate && nextEndDate && nextEndDate < nextStartDate) {
        throw new BadRequestException('End date must be on or after start date');
      }
    }

    const updated = await this.budgetsRepository.updateByIdAndUser(id, userId, {
      amount: input.amount,
      name: input.name,
      startDate: input.startDate,
      endDate: input.endDate,
    });

    if (!updated) {
      throw new NotFoundException('Budget not found');
    }

    this.logger.debug('Updated budget', {
      userId,
      budgetId: updated.id,
      amount: updated.amount,
    });

    const { progressItems } = await this.enrichWithProgress(userId, [updated], updated.currency);

    return progressItems[0]!;
  }

  async remove(userId: UserId, id: BudgetId): Promise<void> {
    const deleted = await this.budgetsRepository.deleteByIdAndUser(id, userId);

    if (!deleted) {
      throw new NotFoundException('Budget not found');
    }

    this.logger.info('Deleted budget', {
      userId,
      budgetId: deleted.id,
    });
  }

  private async enrichWithProgress(
    userId: UserId,
    records: BudgetRecord[],
    currency?: string,
  ): Promise<{
    progressItems: BudgetProgressItem[];
    totalSpentByCurrency: Map<string, bigint>;
  }> {
    if (records.length === 0) {
      return {
        progressItems: [],
        totalSpentByCurrency: new Map<string, bigint>(),
      };
    }

    const windows = records.map(getRecordDateWindow);
    let minFromDate = windows[0]!.fromDate;
    let maxToDate = windows[0]!.toDate;
    for (const win of windows) {
      if (win.fromDate < minFromDate) minFromDate = win.fromDate;
      if (win.toDate > maxToDate) maxToDate = win.toDate;
    }

    const hasCategoryBudget = records.some(record => record.categoryId !== null);

    const [txRows, categories] = await Promise.all([
      this.transactionsRepository.findPostedNonTransferByMonth(userId, {
        fromDate: minFromDate,
        toDate: maxToDate,
        currency,
      }),
      hasCategoryBudget
        ? this.categoriesRepository.findVisibleByUser(userId, 'all')
        : Promise.resolve<CategoryRecord[]>([]),
    ]);

    const debitRows = txRows.filter((row): row is MonthlyTransactionRow => row.type === 'debit');
    const descendantMap = hasCategoryBudget
      ? buildDescendantCategoryMap(categories)
      : new Map<TransactionCategoryId, Set<TransactionCategoryId>>();

    const totalSpentByCurrency = new Map<string, bigint>();
    const debitByCurrency = new Map<string, MonthlyTransactionRow[]>();

    for (const row of debitRows) {
      const amountCents = parseDecimalToCents(row.amount);
      totalSpentByCurrency.set(
        row.currency,
        (totalSpentByCurrency.get(row.currency) ?? 0n) + amountCents,
      );

      const list = debitByCurrency.get(row.currency) ?? [];
      list.push(row);
      debitByCurrency.set(row.currency, list);
    }

    const progressItems = records.map((record, index) => {
      const window = windows[index]!;
      const currencyDebits = debitByCurrency.get(record.currency) ?? [];

      if (record.categoryId === null) {
        let spentCents = 0n;
        for (const row of currencyDebits) {
          if (row.date >= window.fromDate && row.date <= window.toDate) {
            spentCents += parseDecimalToCents(row.amount);
          }
        }
        return computeBudgetProgress(record, spentCents);
      }

      const allowedIds =
        descendantMap.get(record.categoryId) ?? new Set<TransactionCategoryId>([record.categoryId]);

      let spentCents = 0n;
      for (const row of currencyDebits) {
        if (
          row.date >= window.fromDate &&
          row.date <= window.toDate &&
          row.categoryId !== null &&
          allowedIds.has(row.categoryId)
        ) {
          spentCents += parseDecimalToCents(row.amount);
        }
      }

      return computeBudgetProgress(record, spentCents);
    });

    return { progressItems, totalSpentByCurrency };
  }
}
