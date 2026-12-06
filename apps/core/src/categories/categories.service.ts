import { toTransactionCategoryId, type TransactionCategoryId, type UserId } from '@fin-folio/db';
import { LoggerFactory, type LoggerService } from '@fin-folio/o11y/nestjs';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { CategoriesRepository, type UpdateCategoryRecord } from './categories.repository';
import type {
  CreateCategoryInput,
  ListCategoriesQuery,
  UpdateCategoryInput,
} from './categories.schemas';
import type {
  CategoryRecord,
  CategoryResponse,
  CategoryTreeNode,
  ListCategoriesResponse,
} from './categories.types';

const PG_UNIQUE_VIOLATION = '23505';
const DUPLICATE_CATEGORY_MESSAGE = 'A category with this name already exists';

function toCategoryResponse(record: CategoryRecord): CategoryResponse {
  return {
    id: record.id,
    name: record.name,
    icon: record.icon,
    color: record.color,
    isSystem: record.isSystem,
    parentCategoryId: record.parentCategoryId,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  };
}

function isVisibleToUser(record: CategoryRecord, userId: UserId): boolean {
  return record.isSystem || record.userIdentityId === userId;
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

function compareCategoryNodes(a: CategoryResponse, b: CategoryResponse): number {
  return a.name.localeCompare(b.name) || a.id.localeCompare(b.id);
}

function sortTree(nodes: CategoryTreeNode[]): void {
  nodes.sort(compareCategoryNodes);
  for (const node of nodes) {
    if (node.children.length > 0) {
      sortTree(node.children);
    }
  }
}

function buildCategoryTree(records: CategoryRecord[]): CategoryTreeNode[] {
  const nodeById = new Map<TransactionCategoryId, CategoryTreeNode>();

  for (const record of records) {
    nodeById.set(record.id, {
      ...toCategoryResponse(record),
      children: [],
    });
  }

  const roots: CategoryTreeNode[] = [];

  for (const node of nodeById.values()) {
    const parent = node.parentCategoryId ? nodeById.get(node.parentCategoryId) : undefined;
    if (parent && parent.id !== node.id) {
      parent.children.push(node);
    } else {
      roots.push(node);
    }
  }

  sortTree(roots);
  return roots;
}

@Injectable()
export class CategoriesService {
  private readonly logger: LoggerService;

  constructor(
    private readonly categoriesRepository: CategoriesRepository,
    loggerFactory: LoggerFactory,
  ) {
    this.logger = loggerFactory.create(CategoriesService.name);
  }

  async list(userId: UserId, query: ListCategoriesQuery): Promise<ListCategoriesResponse> {
    const rows = await this.categoriesRepository.findVisibleByUser(userId, query.scope);

    if (query.view === 'flat') {
      return {
        view: 'flat',
        categories: rows.map(toCategoryResponse),
      };
    }

    return {
      view: 'tree',
      categories: buildCategoryTree(rows),
    };
  }

  async getById(userId: UserId, id: TransactionCategoryId): Promise<CategoryResponse> {
    const category = await this.categoriesRepository.findById(id);

    if (!category || !isVisibleToUser(category, userId)) {
      throw new NotFoundException('Category not found');
    }

    return toCategoryResponse(category);
  }

  async create(userId: UserId, input: CreateCategoryInput): Promise<CategoryResponse> {
    const parentCategoryId =
      input.parentCategoryId !== undefined && input.parentCategoryId !== null
        ? toTransactionCategoryId(input.parentCategoryId)
        : null;

    if (parentCategoryId !== null) {
      const parent = await this.categoriesRepository.findById(parentCategoryId);
      if (!parent || !isVisibleToUser(parent, userId)) {
        throw new BadRequestException('Parent category not found');
      }
    }

    const existingWithName = await this.categoriesRepository.findByUserAndName(userId, input.name);
    if (existingWithName) {
      throw new ConflictException(DUPLICATE_CATEGORY_MESSAGE);
    }

    try {
      const created = await this.categoriesRepository.create({
        userIdentityId: userId,
        name: input.name,
        icon: input.icon ?? null,
        color: input.color ?? null,
        parentCategoryId,
      });

      this.logger.info('Created transaction category', {
        userId,
        categoryId: created.id,
        parentCategoryId: created.parentCategoryId,
      });

      return toCategoryResponse(created);
    } catch (err: unknown) {
      if (isPgUniqueViolation(err)) {
        throw new ConflictException(DUPLICATE_CATEGORY_MESSAGE);
      }
      throw err;
    }
  }

  async update(
    userId: UserId,
    id: TransactionCategoryId,
    input: UpdateCategoryInput,
  ): Promise<CategoryResponse> {
    const existing = await this.categoriesRepository.findById(id);

    if (!existing) {
      throw new NotFoundException('Category not found');
    }

    if (existing.isSystem) {
      throw new ForbiddenException('System categories cannot be modified');
    }

    if (existing.userIdentityId !== userId) {
      throw new NotFoundException('Category not found');
    }

    let resolvedParentId: TransactionCategoryId | null | undefined;
    if (input.parentCategoryId !== undefined) {
      if (input.parentCategoryId === null) {
        resolvedParentId = null;
      } else {
        const parentId = toTransactionCategoryId(input.parentCategoryId);
        if (parentId === id) {
          throw new BadRequestException('A category cannot be its own parent');
        }

        const parent = await this.categoriesRepository.findById(parentId);
        if (!parent || !isVisibleToUser(parent, userId)) {
          throw new BadRequestException('Parent category not found');
        }

        await this.assertNoCycle(userId, id, parentId);
        resolvedParentId = parentId;
      }
    }

    if (input.name !== undefined && input.name !== existing.name) {
      const duplicate = await this.categoriesRepository.findByUserAndName(userId, input.name);
      if (duplicate && duplicate.id !== id) {
        throw new ConflictException(DUPLICATE_CATEGORY_MESSAGE);
      }
    }

    const patch: UpdateCategoryRecord = {};
    if (input.name !== undefined) patch.name = input.name;
    if (input.icon !== undefined) patch.icon = input.icon;
    if (input.color !== undefined) patch.color = input.color;
    if (resolvedParentId !== undefined) patch.parentCategoryId = resolvedParentId;

    try {
      const updated = await this.categoriesRepository.updateByIdAndUser(id, userId, patch);

      if (!updated) {
        throw new NotFoundException('Category not found');
      }

      this.logger.debug('Updated transaction category', {
        userId,
        categoryId: updated.id,
      });

      return toCategoryResponse(updated);
    } catch (err: unknown) {
      if (isPgUniqueViolation(err)) {
        throw new ConflictException(DUPLICATE_CATEGORY_MESSAGE);
      }
      throw err;
    }
  }

  async remove(userId: UserId, id: TransactionCategoryId): Promise<void> {
    const existing = await this.categoriesRepository.findById(id);

    if (!existing) {
      throw new NotFoundException('Category not found');
    }

    if (existing.isSystem) {
      throw new ForbiddenException('System categories cannot be deleted');
    }

    if (existing.userIdentityId !== userId) {
      throw new NotFoundException('Category not found');
    }

    const deleted = await this.categoriesRepository.deleteByIdAndUser(id, userId);

    if (!deleted) {
      throw new NotFoundException('Category not found');
    }

    this.logger.info('Deleted transaction category', {
      userId,
      categoryId: deleted.id,
    });
  }

  private async assertNoCycle(
    userId: UserId,
    categoryId: TransactionCategoryId,
    newParentId: TransactionCategoryId,
  ): Promise<void> {
    const visibleCategories = await this.categoriesRepository.findVisibleByUser(userId, 'all');
    const parentById = new Map<TransactionCategoryId, TransactionCategoryId | null>(
      visibleCategories.map(category => [category.id, category.parentCategoryId]),
    );

    const visited = new Set<TransactionCategoryId>();
    let cursor: TransactionCategoryId | null | undefined = newParentId;

    while (cursor) {
      if (cursor === categoryId) {
        throw new BadRequestException('Circular category hierarchy is not allowed');
      }
      if (visited.has(cursor)) {
        break;
      }
      visited.add(cursor);
      cursor = parentById.get(cursor);
    }
  }
}
