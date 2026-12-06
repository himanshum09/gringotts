import type { FinancialAccountId, FinancialAccountType, UserId } from '@fin-folio/db';
import { LoggerFactory, type LoggerService } from '@fin-folio/o11y/nestjs';
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { formatCentsToDecimal, parseDecimalToCents } from './accounts.money';
import { AccountsRepository, type UpdateAccountRecord } from './accounts.repository';
import type { CreateAccountInput, ListAccountsQuery, UpdateAccountInput } from './accounts.schemas';
import type {
  AccountRecord,
  AccountResponse,
  AccountTypeTotal,
  CurrencyNetWorthSummary,
  NetWorthSummaryResponse,
} from './accounts.types';

const LIABILITY_ACCOUNT_TYPES: ReadonlySet<FinancialAccountType> = new Set(['credit_card', 'loan']);

function toAccountResponse(record: AccountRecord): AccountResponse {
  return {
    id: record.id,
    name: record.name,
    type: record.type,
    currency: record.currency,
    creditLimit: record.creditLimit,
    balance: record.balance,
    institutionName: record.institutionName,
    isActive: record.isActive,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  };
}

interface CurrencyAccumulator {
  assetsCents: bigint;
  liabilitiesCents: bigint;
  accountCount: number;
  assetCount: number;
  liabilityCount: number;
  byType: Map<FinancialAccountType, { totalCents: bigint; count: number }>;
}

@Injectable()
export class AccountsService {
  private readonly logger: LoggerService;

  constructor(
    private readonly accountsRepository: AccountsRepository,
    loggerFactory: LoggerFactory,
  ) {
    this.logger = loggerFactory.create(AccountsService.name);
  }

  async list(userId: UserId, query: ListAccountsQuery): Promise<AccountResponse[]> {
    const accounts = await this.accountsRepository.findManyByUser(userId, {
      includeInactive: query.includeInactive,
      type: query.type,
    });

    return accounts.map(toAccountResponse);
  }

  async getById(userId: UserId, id: FinancialAccountId): Promise<AccountResponse> {
    const account = await this.accountsRepository.findByIdAndUser(id, userId);

    if (!account) {
      throw new NotFoundException('Account not found');
    }

    return toAccountResponse(account);
  }

  async create(userId: UserId, input: CreateAccountInput): Promise<AccountResponse> {
    if (
      input.creditLimit !== undefined &&
      input.creditLimit !== null &&
      input.type !== 'credit_card'
    ) {
      throw new BadRequestException('creditLimit is only allowed for credit_card accounts');
    }

    const created = await this.accountsRepository.create({
      userIdentityId: userId,
      name: input.name,
      type: input.type,
      currency: input.currency,
      balance: input.balance,
      creditLimit: input.creditLimit ?? null,
      institutionName: input.institutionName ?? null,
    });

    this.logger.info('Created financial account', {
      userId,
      accountId: created.id,
      type: created.type,
      currency: created.currency,
    });

    return toAccountResponse(created);
  }

  async update(
    userId: UserId,
    id: FinancialAccountId,
    input: UpdateAccountInput,
  ): Promise<AccountResponse> {
    const existing = await this.accountsRepository.findByIdAndUser(id, userId);

    if (!existing) {
      throw new NotFoundException('Account not found');
    }

    if (
      input.creditLimit !== undefined &&
      input.creditLimit !== null &&
      existing.type !== 'credit_card'
    ) {
      throw new BadRequestException('creditLimit is only allowed for credit_card accounts');
    }

    const patch: UpdateAccountRecord = {};
    if (input.name !== undefined) patch.name = input.name;
    if (input.institutionName !== undefined) patch.institutionName = input.institutionName;
    if (input.creditLimit !== undefined) patch.creditLimit = input.creditLimit;
    if (input.isActive !== undefined) patch.isActive = input.isActive;

    const updated = await this.accountsRepository.updateByIdAndUser(id, userId, patch);

    if (!updated) {
      throw new NotFoundException('Account not found');
    }

    this.logger.debug('Updated financial account', {
      userId,
      accountId: updated.id,
    });

    return toAccountResponse(updated);
  }

  async archive(userId: UserId, id: FinancialAccountId): Promise<AccountResponse> {
    const archived = await this.accountsRepository.archiveByIdAndUser(id, userId);

    if (!archived) {
      throw new NotFoundException('Account not found');
    }

    this.logger.info('Archived financial account', {
      userId,
      accountId: archived.id,
    });

    return toAccountResponse(archived);
  }

  async getSummary(userId: UserId): Promise<NetWorthSummaryResponse> {
    const activeAccounts = await this.accountsRepository.findManyByUser(userId, {
      includeInactive: false,
    });

    const byCurrency = new Map<string, CurrencyAccumulator>();

    for (const account of activeAccounts) {
      let bucket = byCurrency.get(account.currency);
      if (!bucket) {
        bucket = {
          assetsCents: 0n,
          liabilitiesCents: 0n,
          accountCount: 0,
          assetCount: 0,
          liabilityCount: 0,
          byType: new Map(),
        };
        byCurrency.set(account.currency, bucket);
      }

      const balanceCents = parseDecimalToCents(account.balance);
      bucket.accountCount += 1;

      if (LIABILITY_ACCOUNT_TYPES.has(account.type)) {
        bucket.liabilitiesCents += -balanceCents;
        bucket.liabilityCount += 1;
      } else {
        bucket.assetsCents += balanceCents;
        bucket.assetCount += 1;
      }

      const typeBucket = bucket.byType.get(account.type);
      if (typeBucket) {
        typeBucket.totalCents += balanceCents;
        typeBucket.count += 1;
      } else {
        bucket.byType.set(account.type, { totalCents: balanceCents, count: 1 });
      }
    }

    const currencies: CurrencyNetWorthSummary[] = Array.from(byCurrency.entries())
      .sort(([currencyA], [currencyB]) => currencyA.localeCompare(currencyB))
      .map(([currency, bucket]) => {
        const byType: Partial<Record<FinancialAccountType, AccountTypeTotal>> = {};
        for (const [type, typeBucket] of bucket.byType.entries()) {
          byType[type] = {
            totalBalance: formatCentsToDecimal(typeBucket.totalCents),
            count: typeBucket.count,
          };
        }

        const netWorthCents = bucket.assetsCents - bucket.liabilitiesCents;

        return {
          currency,
          totalAssets: formatCentsToDecimal(bucket.assetsCents),
          totalLiabilities: formatCentsToDecimal(bucket.liabilitiesCents),
          netWorth: formatCentsToDecimal(netWorthCents),
          accountCount: bucket.accountCount,
          assetCount: bucket.assetCount,
          liabilityCount: bucket.liabilityCount,
          byType,
        };
      });

    return {
      currencies,
      totalActiveAccounts: activeAccounts.length,
    };
  }
}
