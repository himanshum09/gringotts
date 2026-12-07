import { toLoanDetailId } from '@fin-folio/db';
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
  createLoanSchema,
  listLoansQuerySchema,
  loanIdParamSchema,
  updateLoanSchema,
  type CreateLoanInput,
  type ListLoansQuery,
  type UpdateLoanInput,
} from './loans.schemas';
import { LoansService } from './loans.service';
import type { LoanItem, LoanSummaryResponse } from './loans.types';

@Controller('loans')
@UseGuards(SessionAuthGuard)
export class LoansController {
  constructor(private readonly loansService: LoansService) {}

  @Get()
  async list(
    @CurrentUser() user: AuthenticatedUser,
    @Query(new ZodValidationPipe(listLoansQuerySchema)) query: ListLoansQuery,
  ): Promise<{ loans: LoanItem[] }> {
    const loans = await this.loansService.list(user.id, query);
    return { loans };
  }

  @Get('summary')
  async getSummary(@CurrentUser() user: AuthenticatedUser): Promise<LoanSummaryResponse> {
    return this.loansService.getSummary(user.id);
  }

  @Get(':id')
  async getById(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ZodValidationPipe(loanIdParamSchema)) id: string,
  ): Promise<{ loan: LoanItem }> {
    const loan = await this.loansService.getById(user.id, toLoanDetailId(id));
    return { loan };
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  async create(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(createLoanSchema)) body: CreateLoanInput,
  ): Promise<{ loan: LoanItem }> {
    const loan = await this.loansService.create(user.id, body);
    return { loan };
  }

  @Patch(':id')
  @HttpCode(HttpStatus.OK)
  async update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ZodValidationPipe(loanIdParamSchema)) id: string,
    @Body(new ZodValidationPipe(updateLoanSchema)) body: UpdateLoanInput,
  ): Promise<{ loan: LoanItem }> {
    const loan = await this.loansService.update(user.id, toLoanDetailId(id), body);
    return { loan };
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ZodValidationPipe(loanIdParamSchema)) id: string,
  ): Promise<void> {
    await this.loansService.remove(user.id, toLoanDetailId(id));
  }
}
