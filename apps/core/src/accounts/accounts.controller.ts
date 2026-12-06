import { toFinancialAccountId } from '@fin-folio/db';
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser, SessionAuthGuard, type AuthenticatedUser } from '../auth';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import {
  accountIdParamSchema,
  createAccountSchema,
  listAccountsQuerySchema,
  updateAccountSchema,
  type CreateAccountInput,
  type ListAccountsQuery,
  type UpdateAccountInput,
} from './accounts.schemas';
import { AccountsService } from './accounts.service';
import type { AccountResponse, NetWorthSummaryResponse } from './accounts.types';

@Controller('accounts')
@UseGuards(SessionAuthGuard)
export class AccountsController {
  constructor(private readonly accountsService: AccountsService) {}

  @Get()
  async list(
    @CurrentUser() user: AuthenticatedUser,
    @Query(new ZodValidationPipe(listAccountsQuerySchema)) query: ListAccountsQuery,
  ): Promise<{ accounts: AccountResponse[] }> {
    const accounts = await this.accountsService.list(user.id, query);
    return { accounts };
  }

  @Get('summary')
  async getSummary(@CurrentUser() user: AuthenticatedUser): Promise<NetWorthSummaryResponse> {
    return this.accountsService.getSummary(user.id);
  }

  @Get(':id')
  async getById(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ZodValidationPipe(accountIdParamSchema)) id: string,
  ): Promise<{ account: AccountResponse }> {
    const account = await this.accountsService.getById(user.id, toFinancialAccountId(id));
    return { account };
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  async create(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(createAccountSchema)) body: CreateAccountInput,
  ): Promise<{ account: AccountResponse }> {
    const account = await this.accountsService.create(user.id, body);
    return { account };
  }

  @Patch(':id')
  @HttpCode(HttpStatus.OK)
  async update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ZodValidationPipe(accountIdParamSchema)) id: string,
    @Body(new ZodValidationPipe(updateAccountSchema)) body: UpdateAccountInput,
  ): Promise<{ account: AccountResponse }> {
    const account = await this.accountsService.update(user.id, toFinancialAccountId(id), body);
    return { account };
  }

  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  async archive(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ZodValidationPipe(accountIdParamSchema)) id: string,
  ): Promise<{ account: AccountResponse }> {
    const account = await this.accountsService.archive(user.id, toFinancialAccountId(id));
    return { account };
  }
}
