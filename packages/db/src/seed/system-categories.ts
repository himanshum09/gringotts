import { isNull, sql } from 'drizzle-orm';
import type { Db } from '../client';
import { transactionCategory } from '../schemas/finance/transaction-category';

export interface SystemSubcategorySeed {
  readonly name: string;
  readonly icon: string;
  readonly color?: string;
}

export interface SystemCategorySeed {
  readonly name: string;
  readonly icon: string;
  readonly color: string;
  readonly subcategories?: readonly SystemSubcategorySeed[];
}

export interface SeedSystemCategoriesResult {
  readonly inserted: number;
  readonly updated: number;
  readonly unchanged: number;
  readonly total: number;
}

const HEX_COLOR_REGEX = /^#[0-9A-Fa-f]{6}$/;

export const SYSTEM_CATEGORIES: readonly SystemCategorySeed[] = [
  {
    name: 'Income',
    icon: '💰',
    color: '#10B981',
    subcategories: [
      { name: 'Salary & Wages', icon: '💼' },
      { name: 'Freelance & Business', icon: '🧑‍💻' },
      { name: 'Investments & Dividends', icon: '📈' },
      { name: 'Interest Income', icon: '🏦' },
      { name: 'Refunds & Cashback', icon: '🔄' },
      { name: 'Gifts & Bonus', icon: '🎁' },
    ],
  },
  {
    name: 'Food & Dining',
    icon: '🍽️',
    color: '#F97316',
    subcategories: [
      { name: 'Groceries', icon: '🛒' },
      { name: 'Restaurants', icon: '🍔' },
      { name: 'Food Delivery', icon: '🛵' },
      { name: 'Coffee & Cafes', icon: '☕' },
    ],
  },
  {
    name: 'Housing & Utilities',
    icon: '🏠',
    color: '#3B82F6',
    subcategories: [
      { name: 'Rent & Mortgage', icon: '🔑' },
      { name: 'Electricity & Gas', icon: '⚡' },
      { name: 'Water & Maintenance', icon: '🚰' },
      { name: 'Internet & Mobile', icon: '📱' },
      { name: 'Home Maintenance', icon: '🔧' },
    ],
  },
  {
    name: 'Transportation',
    icon: '🚗',
    color: '#06B6D4',
    subcategories: [
      { name: 'Public Transit & Cabs', icon: '🚕' },
      { name: 'Fuel & Charging', icon: '⛽' },
      { name: 'Parking & Tolls', icon: '🅿️' },
      { name: 'Vehicle Maintenance', icon: '🛞' },
    ],
  },
  {
    name: 'Shopping',
    icon: '🛍️',
    color: '#EC4899',
    subcategories: [
      { name: 'Clothing & Accessories', icon: '👕' },
      { name: 'Electronics & Gadgets', icon: '💻' },
      { name: 'Home & Kitchen', icon: '🛋️' },
      { name: 'Personal Care', icon: '🧴' },
    ],
  },
  {
    name: 'Entertainment & Subscriptions',
    icon: '🎬',
    color: '#8B5CF6',
    subcategories: [
      { name: 'Streaming & Apps', icon: '📺' },
      { name: 'Movies & Events', icon: '🎟️' },
      { name: 'Games & Hobbies', icon: '🎮' },
    ],
  },
  {
    name: 'Health & Fitness',
    icon: '🩺',
    color: '#EF4444',
    subcategories: [
      { name: 'Doctor & Hospital', icon: '🏥' },
      { name: 'Pharmacy & Medicines', icon: '💊' },
      { name: 'Fitness & Sports', icon: '🏋️' },
    ],
  },
  {
    name: 'Travel',
    icon: '✈️',
    color: '#14B8A6',
    subcategories: [
      { name: 'Flights & Trains', icon: '🛫' },
      { name: 'Hotels & Stays', icon: '🏨' },
      { name: 'Vacation Activities', icon: '🗺️' },
    ],
  },
  {
    name: 'Education',
    icon: '🎓',
    color: '#6366F1',
    subcategories: [
      { name: 'Courses & Tuition', icon: '📚' },
      { name: 'Books & Supplies', icon: '✏️' },
    ],
  },
  {
    name: 'Financial & Taxes',
    icon: '🏛️',
    color: '#F59E0B',
    subcategories: [
      { name: 'Insurance', icon: '🛡️' },
      { name: 'Loan & EMI', icon: '💳' },
      { name: 'Bank Fees & Charges', icon: '🧾' },
      { name: 'Taxes', icon: '📋' },
    ],
  },
  {
    name: 'Transfers & Investments',
    icon: '🔁',
    color: '#64748B',
    subcategories: [
      { name: 'Account Transfer', icon: '↔️' },
      { name: 'Credit Card Payment', icon: '💳' },
      { name: 'Savings & Investments', icon: '🪙' },
    ],
  },
  {
    name: 'Miscellaneous',
    icon: '📦',
    color: '#94A3B8',
    subcategories: [
      { name: 'Charity & Donations', icon: '🤝' },
      { name: 'Gifts Given', icon: '🎀' },
      { name: 'Other Expenses', icon: '📌' },
    ],
  },
];

/**
 * Validates system category seed definitions before writing to the database.
 * System categories share a global unique index on `(name) WHERE user_identity_id IS NULL`,
 * so every parent and subcategory name must be unique across the entire tree.
 */
export function validateSystemCategories(categories: readonly SystemCategorySeed[]): void {
  const seenNames = new Set<string>();

  const checkEntry = (name: string, icon: string, color: string): void => {
    const trimmed = name.trim();
    if (!trimmed || trimmed !== name) {
      throw new Error(`Invalid system category name "${name}": must be non-empty and trimmed.`);
    }
    if (!icon.trim()) {
      throw new Error(`System category "${name}" must have a non-empty icon.`);
    }
    if (!HEX_COLOR_REGEX.test(color)) {
      throw new Error(
        `System category "${name}" has invalid hex color "${color}" (expected #RRGGBB).`,
      );
    }
    if (seenNames.has(name)) {
      throw new Error(
        `Duplicate system category name "${name}". System category names must be globally unique.`,
      );
    }
    seenNames.add(name);
  };

  for (const category of categories) {
    checkEntry(category.name, category.icon, category.color);
    for (const sub of category.subcategories ?? []) {
      checkEntry(sub.name, sub.icon, sub.color ?? category.color);
    }
  }
}

/**
 * Idempotently seeds default system `transaction_categories` (`userIdentityId = NULL`, `isSystem = true`).
 *
 * - Inserts missing parent categories and subcategories in two passes within a single DB transaction.
 * - Updates `icon`, `color`, `isSystem`, or `parentCategoryId` in place only if they differ from the seed,
 *   preserving existing UUID primary keys (`id`) and `updatedAt` timestamps when unchanged.
 * - Leaves user-defined categories (`userIdentityId IS NOT NULL`) untouched.
 */
export async function seedSystemCategories(
  db: Db,
  categories: readonly SystemCategorySeed[] = SYSTEM_CATEGORIES,
): Promise<SeedSystemCategoriesResult> {
  validateSystemCategories(categories);

  if (categories.length === 0) {
    return { inserted: 0, updated: 0, unchanged: 0, total: 0 };
  }

  return db.transaction(async tx => {
    const existingRows = await tx
      .select({
        id: transactionCategory.id,
        name: transactionCategory.name,
        icon: transactionCategory.icon,
        color: transactionCategory.color,
        isSystem: transactionCategory.isSystem,
        parentCategoryId: transactionCategory.parentCategoryId,
      })
      .from(transactionCategory)
      .where(isNull(transactionCategory.userIdentityId));

    const existingByName = new Map(existingRows.map(row => [row.name, row]));
    const parentIdByName = new Map<string, string>();

    let inserted = 0;
    let updated = 0;
    let unchanged = 0;

    // Pass 1: Top-level parent categories
    const parentsToUpsert: SystemCategorySeed[] = [];

    for (const parent of categories) {
      const existing = existingByName.get(parent.name);
      if (
        existing?.icon === parent.icon &&
        existing.color === parent.color &&
        existing.isSystem &&
        existing.parentCategoryId === null
      ) {
        parentIdByName.set(parent.name, existing.id);
        unchanged += 1;
      } else {
        parentsToUpsert.push(parent);
        if (existing) {
          updated += 1;
        } else {
          inserted += 1;
        }
      }
    }

    if (parentsToUpsert.length > 0) {
      const upsertedParents = await tx
        .insert(transactionCategory)
        .values(
          parentsToUpsert.map(parent => ({
            userIdentityId: null,
            name: parent.name,
            icon: parent.icon,
            color: parent.color,
            isSystem: true,
            parentCategoryId: null,
          })),
        )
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
        .returning({
          id: transactionCategory.id,
          name: transactionCategory.name,
        });

      for (const row of upsertedParents) {
        parentIdByName.set(row.name, row.id);
      }
    }

    // Pass 2: Subcategories linked to resolved parent IDs
    interface ResolvedSubcategory {
      name: string;
      icon: string;
      color: string;
      parentCategoryId: string;
    }

    const childrenToUpsert: ResolvedSubcategory[] = [];

    for (const parent of categories) {
      const parentId = parentIdByName.get(parent.name);
      if (!parentId) {
        throw new Error(`Failed to resolve parent category ID for "${parent.name}".`);
      }

      for (const sub of parent.subcategories ?? []) {
        const resolvedColor = sub.color ?? parent.color;
        const existing = existingByName.get(sub.name);

        if (
          existing?.icon === sub.icon &&
          existing.color === resolvedColor &&
          existing.isSystem &&
          existing.parentCategoryId === parentId
        ) {
          unchanged += 1;
        } else {
          childrenToUpsert.push({
            name: sub.name,
            icon: sub.icon,
            color: resolvedColor,
            parentCategoryId: parentId,
          });
          if (existing) {
            updated += 1;
          } else {
            inserted += 1;
          }
        }
      }
    }

    if (childrenToUpsert.length > 0) {
      await tx
        .insert(transactionCategory)
        .values(
          childrenToUpsert.map(child => ({
            userIdentityId: null,
            name: child.name,
            icon: child.icon,
            color: child.color,
            isSystem: true,
            parentCategoryId: child.parentCategoryId,
          })),
        )
        .onConflictDoUpdate({
          target: transactionCategory.name,
          targetWhere: sql`${transactionCategory.userIdentityId} IS NULL`,
          set: {
            icon: sql`excluded.icon`,
            color: sql`excluded.color`,
            isSystem: true,
            parentCategoryId: sql`excluded.parent_category_id`,
          },
        });
    }

    return {
      inserted,
      updated,
      unchanged,
      total: inserted + updated + unchanged,
    };
  });
}
