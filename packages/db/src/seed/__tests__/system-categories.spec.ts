import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import type { Db } from '../../client';
import { transactionCategory } from '../../schemas/finance/transaction-category';
import {
  SYSTEM_CATEGORIES,
  seedSystemCategories,
  validateSystemCategories,
  type SystemCategorySeed,
} from '../system-categories';

interface StoredRow {
  id: string;
  userIdentityId: string | null;
  name: string;
  icon: string | null;
  color: string | null;
  isSystem: boolean;
  parentCategoryId: string | null;
}

/**
 * In-memory fake of the Drizzle transaction subset used by `seedSystemCategories`,
 * recording `insertCalls` so tests can verify true idempotency (zero writes when unchanged).
 */
function createFakeDb(initialRows: StoredRow[] = []) {
  const rows = new Map<string, StoredRow>(initialRows.map(row => [row.name, { ...row }]));
  let idCounter = initialRows.length;
  let insertCalls = 0;

  const tx = {
    select: () => ({
      from: () => ({
        where: () =>
          Promise.resolve(Array.from(rows.values()).filter(row => row.userIdentityId === null)),
      }),
    }),
    insert: () => ({
      values: (
        batch: {
          userIdentityId: string | null;
          name: string;
          icon: string;
          color: string;
          isSystem: boolean;
          parentCategoryId: string | null;
        }[],
      ) => ({
        onConflictDoUpdate: () => {
          insertCalls += 1;
          const upserted: { id: string; name: string }[] = [];

          for (const item of batch) {
            const existing = rows.get(item.name);
            const id = existing ? existing.id : `cat-${String(++idCounter)}`;
            rows.set(item.name, {
              id,
              userIdentityId: item.userIdentityId,
              name: item.name,
              icon: item.icon,
              color: item.color,
              isSystem: item.isSystem,
              parentCategoryId: item.parentCategoryId,
            });
            upserted.push({ id, name: item.name });
          }

          return Object.assign(Promise.resolve(upserted), {
            returning: () => Promise.resolve(upserted),
          });
        },
      }),
    }),
  };

  const db = {
    transaction: <T>(fn: (trx: unknown) => Promise<T>): Promise<T> => fn(tx),
  } as unknown as Db;

  return {
    db,
    rows,
    getInsertCalls: () => insertCalls,
  };
}

void describe('SYSTEM_CATEGORIES & validateSystemCategories', () => {
  void it('validates the default SYSTEM_CATEGORIES tree without errors', () => {
    assert.doesNotThrow(() => {
      validateSystemCategories(SYSTEM_CATEGORIES);
    });
    assert.ok(SYSTEM_CATEGORIES.length >= 10);
  });

  void it('rejects duplicate names across parents and subcategories', () => {
    const invalid: SystemCategorySeed[] = [
      {
        name: 'Food',
        icon: '🍽️',
        color: '#F97316',
        subcategories: [{ name: 'Groceries', icon: '🛒' }],
      },
      {
        name: 'Shopping',
        icon: '🛍️',
        color: '#EC4899',
        subcategories: [{ name: 'Groceries', icon: '🧺' }],
      },
    ];

    assert.throws(() => {
      validateSystemCategories(invalid);
    }, /Duplicate system category name "Groceries"/);
  });

  void it('rejects invalid hex colors and untrimmed names', () => {
    assert.throws(() => {
      validateSystemCategories([{ name: ' Food ', icon: '🍽️', color: '#F97316' }]);
    }, /Invalid system category name/);

    assert.throws(() => {
      validateSystemCategories([{ name: 'Food', icon: '🍽️', color: 'orange' }]);
    }, /invalid hex color/);
  });
});

void describe('seedSystemCategories', () => {
  const sampleSeed: SystemCategorySeed[] = [
    {
      name: 'Food & Dining',
      icon: '🍽️',
      color: '#F97316',
      subcategories: [
        { name: 'Groceries', icon: '🛒' },
        { name: 'Restaurants', icon: '🍔', color: '#EA580C' },
      ],
    },
    {
      name: 'Income',
      icon: '💰',
      color: '#10B981',
      subcategories: [{ name: 'Salary & Wages', icon: '💼' }],
    },
  ];

  void it('returns zero counts immediately when given an empty seed list', async () => {
    const { db, getInsertCalls } = createFakeDb();
    const result = await seedSystemCategories(db, []);

    assert.deepEqual(result, { inserted: 0, updated: 0, unchanged: 0, total: 0 });
    assert.equal(getInsertCalls(), 0);
  });

  void it('inserts parents and linked subcategories on an empty database and is a no-op on re-run', async () => {
    const { db, rows, getInsertCalls } = createFakeDb();

    // Run 1: inserts 2 parents + 3 subcategories
    const first = await seedSystemCategories(db, sampleSeed);
    assert.deepEqual(first, { inserted: 5, updated: 0, unchanged: 0, total: 5 });
    assert.equal(getInsertCalls(), 2);

    const foodParent = rows.get('Food & Dining');
    const groceries = rows.get('Groceries');
    const restaurants = rows.get('Restaurants');

    assert.ok(foodParent);
    assert.ok(groceries);
    assert.ok(restaurants);
    assert.equal(foodParent.parentCategoryId, null);
    assert.equal(foodParent.isSystem, true);
    assert.equal(groceries.parentCategoryId, foodParent.id);
    assert.equal(groceries.color, '#F97316'); // inherited from parent
    assert.equal(restaurants.color, '#EA580C'); // explicit override

    // Run 2: completely idempotent — zero INSERT/UPDATE queries executed, IDs preserved
    const second = await seedSystemCategories(db, sampleSeed);
    assert.deepEqual(second, { inserted: 0, updated: 0, unchanged: 5, total: 5 });
    assert.equal(getInsertCalls(), 2);
    assert.equal(rows.get('Food & Dining')?.id, foodParent.id);
  });

  void it('updates only modified categories and inserts newly added ones while preserving IDs', async () => {
    const { db, rows } = createFakeDb();
    await seedSystemCategories(db, sampleSeed);

    const originalRestaurantsId = rows.get('Restaurants')?.id;

    const evolvedSeed: SystemCategorySeed[] = [
      {
        name: 'Food & Dining',
        icon: '🍽️',
        color: '#F97316',
        subcategories: [
          { name: 'Groceries', icon: '🛒' },
          { name: 'Restaurants', icon: '🍕', color: '#EA580C' }, // icon changed
          { name: 'Coffee & Cafes', icon: '☕' }, // new subcategory
        ],
      },
      {
        name: 'Income',
        icon: '💰',
        color: '#10B981',
        subcategories: [{ name: 'Salary & Wages', icon: '💼' }],
      },
    ];

    const result = await seedSystemCategories(db, evolvedSeed);
    assert.deepEqual(result, { inserted: 1, updated: 1, unchanged: 4, total: 6 });
    assert.equal(rows.get('Restaurants')?.id, originalRestaurantsId);
    assert.equal(rows.get('Restaurants')?.icon, '🍕');
    assert.equal(rows.get('Coffee & Cafes')?.parentCategoryId, rows.get('Food & Dining')?.id);
  });

  void it('generates ON CONFLICT SQL matching the partial unique index uq_transaction_categories_system_name', () => {
    const mockDb = drizzle.mock();
    const query = mockDb
      .insert(transactionCategory)
      .values({
        userIdentityId: null,
        name: 'Food & Dining',
        icon: '🍽️',
        color: '#F97316',
        isSystem: true,
        parentCategoryId: null,
      })
      .onConflictDoUpdate({
        target: transactionCategory.name,
        targetWhere: sql`${transactionCategory.userIdentityId} IS NULL`,
        set: {
          icon: sql`excluded.icon`,
          color: sql`excluded.color`,
          isSystem: true,
          parentCategoryId: null,
        },
      })
      .toSQL();

    assert.match(
      query.sql,
      /on conflict \("name"\) where "transaction_categories"\."user_identity_id" IS NULL do update set/i,
    );
  });
});
