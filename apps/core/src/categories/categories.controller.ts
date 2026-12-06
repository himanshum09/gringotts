import { toTransactionCategoryId } from '@fin-folio/db';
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
  categoryIdParamSchema,
  createCategorySchema,
  listCategoriesQuerySchema,
  updateCategorySchema,
  type CreateCategoryInput,
  type ListCategoriesQuery,
  type UpdateCategoryInput,
} from './categories.schemas';
import { CategoriesService } from './categories.service';
import type { CategoryResponse, ListCategoriesResponse } from './categories.types';

@Controller('categories')
@UseGuards(SessionAuthGuard)
export class CategoriesController {
  constructor(private readonly categoriesService: CategoriesService) {}

  @Get()
  async list(
    @CurrentUser() user: AuthenticatedUser,
    @Query(new ZodValidationPipe(listCategoriesQuerySchema)) query: ListCategoriesQuery,
  ): Promise<ListCategoriesResponse> {
    return this.categoriesService.list(user.id, query);
  }

  @Get(':id')
  async getById(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ZodValidationPipe(categoryIdParamSchema)) id: string,
  ): Promise<{ category: CategoryResponse }> {
    const category = await this.categoriesService.getById(user.id, toTransactionCategoryId(id));
    return { category };
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  async create(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(createCategorySchema)) body: CreateCategoryInput,
  ): Promise<{ category: CategoryResponse }> {
    const category = await this.categoriesService.create(user.id, body);
    return { category };
  }

  @Patch(':id')
  @HttpCode(HttpStatus.OK)
  async update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ZodValidationPipe(categoryIdParamSchema)) id: string,
    @Body(new ZodValidationPipe(updateCategorySchema)) body: UpdateCategoryInput,
  ): Promise<{ category: CategoryResponse }> {
    const category = await this.categoriesService.update(
      user.id,
      toTransactionCategoryId(id),
      body,
    );
    return { category };
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ZodValidationPipe(categoryIdParamSchema)) id: string,
  ): Promise<void> {
    await this.categoriesService.remove(user.id, toTransactionCategoryId(id));
  }
}
