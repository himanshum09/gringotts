import { toTransactionId } from '@fin-folio/db';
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
  createTransactionSchema,
  createTransferSchema,
  listTransactionsQuerySchema,
  monthlySummaryQuerySchema,
  transactionIdParamSchema,
  updateTransactionSchema,
  type CreateTransactionInput,
  type CreateTransferInput,
  type ListTransactionsQuery,
  type MonthlySummaryQuery,
  type UpdateTransactionInput,
} from './transactions.schemas';
import { TransactionsService } from './transactions.service';
import type {
  CreateTransferResponse,
  MonthlySummaryResponse,
  PaginatedTransactionsResponse,
  TransactionResponse,
  UpdateTransactionResponse,
} from './transactions.types';

@Controller('transactions')
@UseGuards(SessionAuthGuard)
export class TransactionsController {
  constructor(private readonly transactionsService: TransactionsService) {}

  @Get()
  async list(
    @CurrentUser() user: AuthenticatedUser,
    @Query(new ZodValidationPipe(listTransactionsQuerySchema)) query: ListTransactionsQuery,
  ): Promise<PaginatedTransactionsResponse> {
    return this.transactionsService.list(user.id, query);
  }

  @Get('summary/monthly')
  async getMonthlySummary(
    @CurrentUser() user: AuthenticatedUser,
    @Query(new ZodValidationPipe(monthlySummaryQuerySchema)) query: MonthlySummaryQuery,
  ): Promise<MonthlySummaryResponse> {
    return this.transactionsService.getMonthlySummary(user.id, query);
  }

  @Post('transfers')
  @HttpCode(HttpStatus.CREATED)
  async createTransfer(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(createTransferSchema)) body: CreateTransferInput,
  ): Promise<CreateTransferResponse> {
    return this.transactionsService.createTransfer(user.id, body);
  }

  @Get(':id')
  async getById(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ZodValidationPipe(transactionIdParamSchema)) id: string,
  ): Promise<{ transaction: TransactionResponse }> {
    const transaction = await this.transactionsService.getById(user.id, toTransactionId(id));
    return { transaction };
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  async create(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(createTransactionSchema)) body: CreateTransactionInput,
  ): Promise<{ transaction: TransactionResponse }> {
    const transaction = await this.transactionsService.create(user.id, body);
    return { transaction };
  }

  @Patch(':id')
  @HttpCode(HttpStatus.OK)
  async update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ZodValidationPipe(transactionIdParamSchema)) id: string,
    @Body(new ZodValidationPipe(updateTransactionSchema)) body: UpdateTransactionInput,
  ): Promise<UpdateTransactionResponse> {
    return this.transactionsService.update(user.id, toTransactionId(id), body);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ZodValidationPipe(transactionIdParamSchema)) id: string,
  ): Promise<void> {
    await this.transactionsService.remove(user.id, toTransactionId(id));
  }
}
