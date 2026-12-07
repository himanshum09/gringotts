import { z } from 'zod';
import { normalizeDecimal, parseDecimalToCents } from '../common/money.utils';

const POSITIVE_DECIMAL_REGEX = /^\d{1,16}(\.\d{1,2})?$/;
const INTEREST_RATE_REGEX = /^\d{1,3}(\.\d{1,2})?$/;
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export function isValidCalendarDate(value: string): boolean {
  if (!DATE_REGEX.test(value)) {
    return false;
  }

  const parts = value.split('-');
  const year = Number(parts[0]);
  const month = Number(parts[1]);
  const day = Number(parts[2]);

  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) {
    return false;
  }

  const parsed = new Date(Date.UTC(year, month - 1, day));
  return (
    parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth() === month - 1 &&
    parsed.getUTCDate() === day
  );
}

const calendarDateSchema = z
  .string()
  .trim()
  .regex(DATE_REGEX, 'Date must be in YYYY-MM-DD format')
  .refine(isValidCalendarDate, {
    message: 'Date must be a valid calendar date',
  });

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

const interestRateSchema = z
  .string()
  .trim()
  .regex(
    INTEREST_RATE_REGEX,
    'Interest rate must be a non-negative decimal between 0 and 100 with up to 2 decimal places',
  )
  .refine(
    val => {
      const scaled = parseDecimalToCents(val);
      return scaled >= 0n && scaled <= 10000n;
    },
    {
      message: 'Interest rate must be between 0.00 and 100.00',
    },
  )
  .transform(normalizeDecimal);

const tenureMonthsSchema = z
  .number()
  .int('Tenure must be a whole number of months')
  .positive('Tenure must be greater than 0');

export const loanIdParamSchema = z.uuid('Invalid loan ID');

export const createLoanSchema = z
  .object({
    financialAccountId: z.uuid('Invalid account ID'),
    principalAmount: positiveDecimalSchema,
    interestRate: interestRateSchema,
    emiAmount: positiveDecimalSchema,
    tenureMonths: tenureMonthsSchema,
    startDate: calendarDateSchema,
    nextDueDate: calendarDateSchema,
  })
  .refine(data => data.nextDueDate >= data.startDate, {
    path: ['nextDueDate'],
    message: 'nextDueDate must be on or after startDate',
  });

export const updateLoanSchema = z
  .object({
    principalAmount: positiveDecimalSchema.optional(),
    interestRate: interestRateSchema.optional(),
    emiAmount: positiveDecimalSchema.optional(),
    tenureMonths: tenureMonthsSchema.optional(),
    startDate: calendarDateSchema.optional(),
    nextDueDate: calendarDateSchema.optional(),
  })
  .strict()
  .refine(
    data =>
      data.principalAmount !== undefined ||
      data.interestRate !== undefined ||
      data.emiAmount !== undefined ||
      data.tenureMonths !== undefined ||
      data.startDate !== undefined ||
      data.nextDueDate !== undefined,
    {
      message: 'At least one updatable field must be provided',
    },
  )
  .refine(data => !data.startDate || !data.nextDueDate || data.nextDueDate >= data.startDate, {
    path: ['nextDueDate'],
    message: 'nextDueDate must be on or after startDate',
  });

export const listLoansQuerySchema = z.object({
  includeInactive: z
    .union([z.boolean(), z.enum(['true', 'false']).transform(val => val === 'true')])
    .optional()
    .default(false),
});

export type CreateLoanInput = z.infer<typeof createLoanSchema>;
export type UpdateLoanInput = z.infer<typeof updateLoanSchema>;
export type ListLoansQuery = z.infer<typeof listLoansQuerySchema>;
