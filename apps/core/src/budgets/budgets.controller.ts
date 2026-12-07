import { toBudgetId } from '@fin-folio/db';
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
  budgetIdParamSchema,
  createBudgetSchema,
  listBudgetsQuerySchema,
  updateBudgetSchema,
  type CreateBudgetInput,
  type ListBudgetsQuery,
  type UpdateBudgetInput,
} from './budgets.schemas';
import { BudgetsService } from './budgets.service';
import type {
  BudgetProgressItem,
  BudgetSummaryResponse,
  ListBudgetsResponse,
} from './budgets.types';

@Controller('budgets')
@UseGuards(SessionAuthGuard)
export class BudgetsController {
  constructor(private readonly budgetsService: BudgetsService) {}

  @Get()
  async list(
    @CurrentUser() user: AuthenticatedUser,
    @Query(new ZodValidationPipe(listBudgetsQuerySchema)) query: ListBudgetsQuery,
  ): Promise<ListBudgetsResponse> {
    return this.budgetsService.list(user.id, query);
  }

  @Get('summary')
  async getSummary(
    @CurrentUser() user: AuthenticatedUser,
    @Query(new ZodValidationPipe(listBudgetsQuerySchema)) query: ListBudgetsQuery,
  ): Promise<BudgetSummaryResponse> {
    return this.budgetsService.getSummary(user.id, query);
  }

  @Get(':id')
  async getById(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ZodValidationPipe(budgetIdParamSchema)) id: string,
  ): Promise<{ budget: BudgetProgressItem }> {
    const budget = await this.budgetsService.getById(user.id, toBudgetId(id));
    return { budget };
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  async create(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(createBudgetSchema)) body: CreateBudgetInput,
  ): Promise<{ budget: BudgetProgressItem }> {
    const budget = await this.budgetsService.create(user.id, body);
    return { budget };
  }

  @Patch(':id')
  @HttpCode(HttpStatus.OK)
  async update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ZodValidationPipe(budgetIdParamSchema)) id: string,
    @Body(new ZodValidationPipe(updateBudgetSchema)) body: UpdateBudgetInput,
  ): Promise<{ budget: BudgetProgressItem }> {
    const budget = await this.budgetsService.update(user.id, toBudgetId(id), body);
    return { budget };
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ZodValidationPipe(budgetIdParamSchema)) id: string,
  ): Promise<void> {
    await this.budgetsService.remove(user.id, toBudgetId(id));
  }
}
