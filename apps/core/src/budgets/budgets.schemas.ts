import { z } from 'zod';
import { normalizeDecimal, parseDecimalToCents } from '../common/money.utils';

const POSITIVE_DECIMAL_REGEX = /^\d{1,16}(\.\d{1,2})?$/;
const CURRENCY_CODE_REGEX = /^[A-Za-z]{3}$/;
const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export const monthPattern = /^\d{4}-(0[1-9]|1[0-2])$/;

function isValidIsoDate(val: string): boolean {
  if (!ISO_DATE_REGEX.test(val)) return false;
  const [y, m, d] = val.split('-').map(Number);
  if (!y || !m || !d) return false;
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

const positiveDecimalSchema = z
  .string()
  .trim()
  .regex(
    POSITIVE_DECIMAL_REGEX,
    'Amount must be a positive decimal with up to 16 integer and 2 decimal digits',
  )
  .refine(val => parseDecimalToCents(val) > 0n, {
    message: 'Amount must be greater than 0',
  })
  .transform(normalizeDecimal);

const currencySchema = z
  .string()
  .trim()
  .regex(CURRENCY_CODE_REGEX, 'Currency must be a 3-letter ISO code')
  .transform(val => val.toUpperCase());

const monthSchema = z.string().trim().regex(monthPattern, 'Month must be in YYYY-MM format');

const dateSchema = z
  .string()
  .trim()
  .regex(ISO_DATE_REGEX, 'Date must be in YYYY-MM-DD format')
  .refine(isValidIsoDate, { message: 'Date must be a valid calendar date' });

const budgetNameSchema = z
  .string()
  .trim()
  .min(1, 'Name is required')
  .max(100, 'Name must be at most 100 characters');

export const budgetIdParamSchema = z.uuid('Invalid budget ID');

export const createBudgetSchema = z
  .object({
    periodType: z.enum(['monthly', 'custom']).default('monthly'),
    categoryId: z.uuid('Invalid category ID').nullable().optional(),
    month: monthSchema.optional(),
    name: budgetNameSchema.optional(),
    startDate: dateSchema.optional(),
    endDate: dateSchema.optional(),
    amount: positiveDecimalSchema,
    currency: currencySchema,
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.periodType === 'monthly') {
      if (data.month === undefined) {
        ctx.addIssue({
          code: 'custom',
          path: ['month'],
          message: 'Month is required for monthly budgets',
        });
      }
      if (data.name !== undefined) {
        ctx.addIssue({
          code: 'custom',
          path: ['name'],
          message: 'Name is only allowed for custom event budgets',
        });
      }
      if (data.startDate !== undefined) {
        ctx.addIssue({
          code: 'custom',
          path: ['startDate'],
          message: 'Start date is only allowed for custom event budgets',
        });
      }
      if (data.endDate !== undefined) {
        ctx.addIssue({
          code: 'custom',
          path: ['endDate'],
          message: 'End date is only allowed for custom event budgets',
        });
      }
    } else {
      if (data.month !== undefined) {
        ctx.addIssue({
          code: 'custom',
          path: ['month'],
          message: 'Month is not allowed for custom event budgets',
        });
      }
      if (data.name === undefined) {
        ctx.addIssue({
          code: 'custom',
          path: ['name'],
          message: 'Name is required for custom event budgets',
        });
      }
      if (data.startDate === undefined) {
        ctx.addIssue({
          code: 'custom',
          path: ['startDate'],
          message: 'Start date is required for custom event budgets',
        });
      }
      if (data.endDate === undefined) {
        ctx.addIssue({
          code: 'custom',
          path: ['endDate'],
          message: 'End date is required for custom event budgets',
        });
      }
      if (
        data.startDate !== undefined &&
        data.endDate !== undefined &&
        data.endDate < data.startDate
      ) {
        ctx.addIssue({
          code: 'custom',
          path: ['endDate'],
          message: 'End date must be on or after start date',
        });
      }
    }
  });

export const updateBudgetSchema = z
  .object({
    amount: positiveDecimalSchema.optional(),
    name: budgetNameSchema.optional(),
    startDate: dateSchema.optional(),
    endDate: dateSchema.optional(),
  })
  .strict()
  .refine(
    data =>
      data.amount !== undefined ||
      data.name !== undefined ||
      data.startDate !== undefined ||
      data.endDate !== undefined,
    { message: 'At least one field must be provided' },
  )
  .refine(
    data =>
      data.startDate === undefined || data.endDate === undefined || data.endDate >= data.startDate,
    { message: 'End date must be on or after start date', path: ['endDate'] },
  );

export const listBudgetsQuerySchema = z.object({
  month: monthSchema.optional(),
  currency: currencySchema.optional(),
  periodType: z.enum(['monthly', 'custom', 'all']).optional(),
});

export type CreateBudgetInput = z.infer<typeof createBudgetSchema>;
export type UpdateBudgetInput = z.infer<typeof updateBudgetSchema>;
export type ListBudgetsQuery = z.infer<typeof listBudgetsQuerySchema>;
