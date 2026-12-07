import { z } from 'zod';
import { normalizeDecimal, parseDecimalToCents } from '../common/money.utils';

const POSITIVE_DECIMAL_REGEX = /^\d{1,16}(\.\d{1,2})?$/;
const CURRENCY_CODE_REGEX = /^[A-Za-z]{3}$/;

export const monthPattern = /^\d{4}-(0[1-9]|1[0-2])$/;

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

export const budgetIdParamSchema = z.uuid('Invalid budget ID');

export const createBudgetSchema = z.object({
  categoryId: z.uuid('Invalid category ID').nullable().optional(),
  month: monthSchema,
  amount: positiveDecimalSchema,
  currency: currencySchema,
});

export const updateBudgetSchema = z
  .object({
    amount: positiveDecimalSchema,
  })
  .strict();

export const listBudgetsQuerySchema = z.object({
  month: monthSchema.optional(),
  currency: currencySchema.optional(),
});

export type CreateBudgetInput = z.infer<typeof createBudgetSchema>;
export type UpdateBudgetInput = z.infer<typeof updateBudgetSchema>;
export type ListBudgetsQuery = z.infer<typeof listBudgetsQuerySchema>;
