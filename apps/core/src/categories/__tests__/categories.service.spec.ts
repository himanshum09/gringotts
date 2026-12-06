import { toTransactionCategoryId, toUserId } from '@fin-folio/db';
import { LoggerFactory } from '@fin-folio/o11y/nestjs';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { DbExecutor } from '../../common/db.types';
import { CategoriesRepository } from '../categories.repository';
import {
  categoryIdParamSchema,
  createCategorySchema,
  listCategoriesQuerySchema,
  updateCategorySchema,
} from '../categories.schemas';
import { CategoriesService } from '../categories.service';
import type { CategoryRecord } from '../categories.types';

const USER_A = toUserId('01950000-0000-7000-8000-000000000001');
const USER_B = toUserId('01950000-0000-7000-8000-000000000002');

const SYS_FOOD = toTransactionCategoryId('01950000-0000-7000-8000-000000000101');
const SYS_TRANSPORT = toTransactionCategoryId('01950000-0000-7000-8000-000000000102');
const USER_CAT_1 = toTransactionCategoryId('01950000-0000-7000-8000-000000000201');
const USER_CAT_2 = toTransactionCategoryId('01950000-0000-7000-8000-000000000202');
const USER_CAT_3 = toTransactionCategoryId('01950000-0000-7000-8000-000000000203');
const USER_B_CAT = toTransactionCategoryId('01950000-0000-7000-8000-000000000301');

const NOW = new Date('2026-12-06T12:00:00.000Z');

function makeCategoryRecord(overrides: Partial<CategoryRecord> = {}): CategoryRecord {
  return {
    id: USER_CAT_1,
    userIdentityId: USER_A,
    name: 'Coffee Shops',
    icon: '☕',
    color: '#6F4E37',
    isSystem: false,
    parentCategoryId: null,
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  };
}

function makeSystemCategoryRecord(overrides: Partial<CategoryRecord> = {}): CategoryRecord {
  return makeCategoryRecord({
    id: SYS_FOOD,
    userIdentityId: null,
    name: 'Food & Dining',
    icon: '🍽️',
    color: '#FF6B6B',
    isSystem: true,
    parentCategoryId: null,
    ...overrides,
  });
}

function createLoggerFactoryMock(): LoggerFactory {
  return {
    create: jest.fn(() => ({
      debug: jest.fn(),
      info: jest.fn(),
      warn: jest.fn(),
      error: jest.fn(),
    })),
  } as unknown as LoggerFactory;
}

function createCategoriesRepositoryMock() {
  const fakeTx = {} as DbExecutor;

  return {
    fakeTx,
    transaction: jest.fn(async <T>(fn: (tx: DbExecutor) => Promise<T>): Promise<T> => fn(fakeTx)),
    findVisibleByUser: jest.fn(),
    findById: jest.fn(),
    findByUserAndName: jest.fn(),
    create: jest.fn(),
    updateByIdAndUser: jest.fn(),
    deleteByIdAndUser: jest.fn(),
  };
}

async function buildCategoriesService() {
  const repoMock = createCategoriesRepositoryMock();
  const moduleRef = await Test.createTestingModule({
    providers: [
      CategoriesService,
      { provide: CategoriesRepository, useValue: repoMock },
      { provide: LoggerFactory, useValue: createLoggerFactoryMock() },
    ],
  }).compile();

  return {
    service: moduleRef.get(CategoriesService),
    repoMock,
  };
}

describe('categories.schemas', () => {
  it('validates and normalizes createCategorySchema inputs', () => {
    const parsed = createCategorySchema.parse({
      name: '  Specialty Coffee  ',
      icon: '   ',
      color: '  #ff6b6b  ',
      parentCategoryId: SYS_FOOD,
    });

    expect(parsed).toEqual({
      name: 'Specialty Coffee',
      icon: null,
      color: '#FF6B6B',
      parentCategoryId: SYS_FOOD,
    });

    const clearedColor = createCategorySchema.parse({
      name: 'Minimal',
      color: '',
    });
    expect(clearedColor.color).toBeNull();

    expect(createCategorySchema.safeParse({ name: '   ' }).success).toBe(false);
    expect(createCategorySchema.safeParse({ name: 'Bad Color', color: '#FFF' }).success).toBe(
      false,
    );
    expect(createCategorySchema.safeParse({ name: 'Bad Color', color: 'red' }).success).toBe(false);
    expect(
      createCategorySchema.safeParse({ name: 'Bad Parent', parentCategoryId: 'not-a-uuid' })
        .success,
    ).toBe(false);
  });

  it('validates updateCategorySchema strictness and non-empty requirement', () => {
    expect(updateCategorySchema.safeParse({}).success).toBe(false);
    expect(updateCategorySchema.safeParse({ isSystem: true }).success).toBe(false);
    expect(updateCategorySchema.safeParse({ userIdentityId: USER_A }).success).toBe(false);

    expect(
      updateCategorySchema.parse({
        name: '  Updated Name ',
        color: '#a1b2c3',
        parentCategoryId: null,
      }),
    ).toEqual({
      name: 'Updated Name',
      color: '#A1B2C3',
      parentCategoryId: null,
    });
  });

  it('validates listCategoriesQuerySchema defaults and categoryIdParamSchema', () => {
    expect(listCategoriesQuerySchema.parse({})).toEqual({
      view: 'tree',
      scope: 'all',
    });
    expect(listCategoriesQuerySchema.parse({ view: 'flat', scope: 'user' })).toEqual({
      view: 'flat',
      scope: 'user',
    });
    expect(listCategoriesQuerySchema.safeParse({ view: 'grid' }).success).toBe(false);
    expect(listCategoriesQuerySchema.safeParse({ scope: 'other' }).success).toBe(false);

    expect(categoryIdParamSchema.safeParse('not-a-uuid').success).toBe(false);
    expect(categoryIdParamSchema.safeParse(USER_CAT_1).success).toBe(true);
  });
});

describe('CategoriesService', () => {
  describe('list', () => {
    it('returns flat view stripping userIdentityId', async () => {
      const { service, repoMock } = await buildCategoriesService();
      repoMock.findVisibleByUser.mockResolvedValue([
        makeSystemCategoryRecord(),
        makeCategoryRecord({ parentCategoryId: SYS_FOOD }),
      ]);

      const result = await service.list(USER_A, { view: 'flat', scope: 'all' });

      expect(repoMock.findVisibleByUser).toHaveBeenCalledWith(USER_A, 'all');
      expect(result.view).toBe('flat');
      expect(result.categories).toHaveLength(2);
      expect('userIdentityId' in (result.categories[0] as object)).toBe(false);
      expect('children' in (result.categories[0] as object)).toBe(false);
    });

    it('builds sorted parent/child tree and tie-breaks by id', async () => {
      const { service, repoMock } = await buildCategoriesService();
      repoMock.findVisibleByUser.mockResolvedValue([
        makeCategoryRecord({
          id: USER_CAT_2,
          name: 'Takeout',
          parentCategoryId: SYS_FOOD,
        }),
        makeSystemCategoryRecord({
          id: SYS_TRANSPORT,
          name: 'Transport',
        }),
        makeCategoryRecord({
          id: USER_CAT_1,
          name: 'Coffee',
          parentCategoryId: SYS_FOOD,
        }),
        makeSystemCategoryRecord({
          id: SYS_FOOD,
          name: 'Food & Dining',
        }),
        makeCategoryRecord({
          id: USER_CAT_3,
          name: 'Espresso',
          parentCategoryId: USER_CAT_1,
        }),
      ]);

      const result = await service.list(USER_A, { view: 'tree', scope: 'all' });

      expect(result.view).toBe('tree');
      if (result.view !== 'tree') return;

      expect(result.categories.map(c => c.name)).toEqual(['Food & Dining', 'Transport']);
      expect(result.categories[0]?.children.map(c => c.name)).toEqual(['Coffee', 'Takeout']);
      expect(result.categories[0]?.children[0]?.children.map(c => c.name)).toEqual(['Espresso']);
    });

    it('promotes orphaned categories to root when parent is not in the fetched scope', async () => {
      const { service, repoMock } = await buildCategoriesService();
      repoMock.findVisibleByUser.mockResolvedValue([
        makeCategoryRecord({
          id: USER_CAT_1,
          name: 'Coffee',
          parentCategoryId: SYS_FOOD,
        }),
      ]);

      const result = await service.list(USER_A, { view: 'tree', scope: 'user' });

      expect(repoMock.findVisibleByUser).toHaveBeenCalledWith(USER_A, 'user');
      expect(result.view).toBe('tree');
      if (result.view !== 'tree') return;

      expect(result.categories).toHaveLength(1);
      expect(result.categories[0]?.id).toBe(USER_CAT_1);
      expect(result.categories[0]?.parentCategoryId).toBe(SYS_FOOD);
      expect(result.categories[0]?.children).toEqual([]);
    });
  });

  describe('getById', () => {
    it('returns system categories and owned user categories', async () => {
      const { service, repoMock } = await buildCategoriesService();
      repoMock.findById.mockResolvedValueOnce(makeSystemCategoryRecord());
      repoMock.findById.mockResolvedValueOnce(makeCategoryRecord());

      const sysCat = await service.getById(USER_A, SYS_FOOD);
      const userCat = await service.getById(USER_A, USER_CAT_1);

      expect(sysCat.isSystem).toBe(true);
      expect(userCat.id).toBe(USER_CAT_1);
    });

    it('throws NotFoundException for missing or other-user categories', async () => {
      const { service, repoMock } = await buildCategoriesService();
      repoMock.findById.mockResolvedValueOnce(null);
      repoMock.findById.mockResolvedValueOnce(
        makeCategoryRecord({ id: USER_B_CAT, userIdentityId: USER_B }),
      );

      await expect(service.getById(USER_A, USER_CAT_1)).rejects.toThrow(NotFoundException);
      await expect(service.getById(USER_A, USER_B_CAT)).rejects.toThrow(NotFoundException);
    });
  });

  describe('create', () => {
    it('creates a user category under a visible system parent', async () => {
      const { service, repoMock } = await buildCategoriesService();
      repoMock.findById.mockResolvedValue(makeSystemCategoryRecord());
      repoMock.findByUserAndName.mockResolvedValue(null);
      repoMock.create.mockResolvedValue(
        makeCategoryRecord({
          name: 'Specialty Coffee',
          icon: '☕',
          color: '#FF6B6B',
          parentCategoryId: SYS_FOOD,
        }),
      );

      const created = await service.create(USER_A, {
        name: 'Specialty Coffee',
        icon: '☕',
        color: '#FF6B6B',
        parentCategoryId: SYS_FOOD,
      });

      expect(repoMock.create).toHaveBeenCalledWith({
        userIdentityId: USER_A,
        name: 'Specialty Coffee',
        icon: '☕',
        color: '#FF6B6B',
        parentCategoryId: SYS_FOOD,
      });
      expect(created.parentCategoryId).toBe(SYS_FOOD);
    });

    it('throws BadRequestException when parent does not exist or belongs to another user', async () => {
      const { service, repoMock } = await buildCategoriesService();
      repoMock.findById.mockResolvedValueOnce(null);
      repoMock.findById.mockResolvedValueOnce(
        makeCategoryRecord({ id: USER_B_CAT, userIdentityId: USER_B }),
      );

      await expect(
        service.create(USER_A, { name: 'Orphan', parentCategoryId: USER_CAT_2 }),
      ).rejects.toThrow(BadRequestException);

      await expect(
        service.create(USER_A, { name: 'Cross-user', parentCategoryId: USER_B_CAT }),
      ).rejects.toThrow(BadRequestException);

      expect(repoMock.create).not.toHaveBeenCalled();
    });

    it('throws ConflictException on duplicate name (pre-check and Postgres 23505)', async () => {
      const { service, repoMock } = await buildCategoriesService();
      repoMock.findByUserAndName.mockResolvedValueOnce(makeCategoryRecord({ name: 'Coffee' }));

      await expect(service.create(USER_A, { name: 'Coffee' })).rejects.toThrow(ConflictException);
      expect(repoMock.create).not.toHaveBeenCalled();

      repoMock.findByUserAndName.mockResolvedValueOnce(null);
      repoMock.create.mockRejectedValueOnce({ cause: { code: '23505' } });

      await expect(service.create(USER_A, { name: 'Coffee' })).rejects.toThrow(ConflictException);
    });
  });

  describe('update', () => {
    it('updates a user-owned category', async () => {
      const { service, repoMock } = await buildCategoriesService();
      const existing = makeCategoryRecord({ name: 'Coffee' });
      const updated = { ...existing, name: 'Cafes', color: '#112233' };

      repoMock.findById.mockResolvedValue(existing);
      repoMock.findByUserAndName.mockResolvedValue(null);
      repoMock.updateByIdAndUser.mockResolvedValue(updated);

      const result = await service.update(USER_A, USER_CAT_1, {
        name: 'Cafes',
        color: '#112233',
      });

      expect(repoMock.updateByIdAndUser).toHaveBeenCalledWith(USER_CAT_1, USER_A, {
        name: 'Cafes',
        color: '#112233',
      });
      expect(result.name).toBe('Cafes');
    });

    it('throws ForbiddenException when trying to update a system category', async () => {
      const { service, repoMock } = await buildCategoriesService();
      repoMock.findById.mockResolvedValue(makeSystemCategoryRecord());

      await expect(service.update(USER_A, SYS_FOOD, { name: 'Hacked' })).rejects.toThrow(
        ForbiddenException,
      );
      expect(repoMock.updateByIdAndUser).not.toHaveBeenCalled();
    });

    it('throws NotFoundException when updating a missing or other-user category', async () => {
      const { service, repoMock } = await buildCategoriesService();
      repoMock.findById.mockResolvedValueOnce(null);
      repoMock.findById.mockResolvedValueOnce(
        makeCategoryRecord({ id: USER_B_CAT, userIdentityId: USER_B }),
      );

      await expect(service.update(USER_A, USER_CAT_1, { name: 'Nope' })).rejects.toThrow(
        NotFoundException,
      );
      await expect(service.update(USER_A, USER_B_CAT, { name: 'Hijack' })).rejects.toThrow(
        NotFoundException,
      );
    });

    it('throws BadRequestException on self-parenting', async () => {
      const { service, repoMock } = await buildCategoriesService();
      repoMock.findById.mockResolvedValue(makeCategoryRecord({ id: USER_CAT_1 }));

      await expect(
        service.update(USER_A, USER_CAT_1, { parentCategoryId: USER_CAT_1 }),
      ).rejects.toThrow(BadRequestException);
      expect(repoMock.updateByIdAndUser).not.toHaveBeenCalled();
    });

    it('throws BadRequestException on multi-hop circular hierarchy (A -> B -> C -> A)', async () => {
      const { service, repoMock } = await buildCategoriesService();
      const catA = makeCategoryRecord({ id: USER_CAT_1, name: 'A', parentCategoryId: null });
      const catB = makeCategoryRecord({ id: USER_CAT_2, name: 'B', parentCategoryId: USER_CAT_1 });
      const catC = makeCategoryRecord({ id: USER_CAT_3, name: 'C', parentCategoryId: USER_CAT_2 });

      repoMock.findById.mockResolvedValueOnce(catA); // existing target A
      repoMock.findById.mockResolvedValueOnce(catC); // proposed parent C
      repoMock.findVisibleByUser.mockResolvedValueOnce([catA, catB, catC]);

      await expect(
        service.update(USER_A, USER_CAT_1, { parentCategoryId: USER_CAT_3 }),
      ).rejects.toThrow(BadRequestException);
      expect(repoMock.updateByIdAndUser).not.toHaveBeenCalled();
    });

    it('throws ConflictException on duplicate name during update', async () => {
      const { service, repoMock } = await buildCategoriesService();
      repoMock.findById.mockResolvedValueOnce(
        makeCategoryRecord({ id: USER_CAT_1, name: 'Coffee' }),
      );
      repoMock.findByUserAndName.mockResolvedValueOnce(
        makeCategoryRecord({ id: USER_CAT_2, name: 'Tea' }),
      );

      await expect(service.update(USER_A, USER_CAT_1, { name: 'Tea' })).rejects.toThrow(
        ConflictException,
      );

      repoMock.findById.mockResolvedValueOnce(
        makeCategoryRecord({ id: USER_CAT_1, name: 'Coffee' }),
      );
      repoMock.findByUserAndName.mockResolvedValueOnce(null);
      repoMock.updateByIdAndUser.mockRejectedValueOnce({ code: '23505' });

      await expect(service.update(USER_A, USER_CAT_1, { name: 'Tea' })).rejects.toThrow(
        ConflictException,
      );
    });
  });

  describe('remove', () => {
    it('deletes a user-owned category', async () => {
      const { service, repoMock } = await buildCategoriesService();
      const existing = makeCategoryRecord({ id: USER_CAT_1 });
      repoMock.findById.mockResolvedValue(existing);
      repoMock.deleteByIdAndUser.mockResolvedValue(existing);

      await service.remove(USER_A, USER_CAT_1);

      expect(repoMock.deleteByIdAndUser).toHaveBeenCalledWith(USER_CAT_1, USER_A);
    });

    it('throws ForbiddenException when trying to delete a system category', async () => {
      const { service, repoMock } = await buildCategoriesService();
      repoMock.findById.mockResolvedValue(makeSystemCategoryRecord());

      await expect(service.remove(USER_A, SYS_FOOD)).rejects.toThrow(ForbiddenException);
      expect(repoMock.deleteByIdAndUser).not.toHaveBeenCalled();
    });

    it('throws NotFoundException when deleting a missing or other-user category', async () => {
      const { service, repoMock } = await buildCategoriesService();
      repoMock.findById.mockResolvedValueOnce(null);
      repoMock.findById.mockResolvedValueOnce(
        makeCategoryRecord({ id: USER_B_CAT, userIdentityId: USER_B }),
      );

      await expect(service.remove(USER_A, USER_CAT_1)).rejects.toThrow(NotFoundException);
      await expect(service.remove(USER_A, USER_B_CAT)).rejects.toThrow(NotFoundException);
      expect(repoMock.deleteByIdAndUser).not.toHaveBeenCalled();
    });
  });
});
