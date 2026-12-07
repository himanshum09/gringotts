import { transactionStatusEnum, transactionTypeEnum } from '@fin-folio/db';
import { z } from 'zod';
import { normalizeDecimal, parseDecimalToCents } from '../common/money.utils';

export const transactionTypeValues = transactionTypeEnum.enumValues;
export const transactionStatusValues = transactionStatusEnum.enumValues;

const POSITIVE_DECIMAL_REGEX = /^\d{1,16}(\.\d{1,2})?$/;
const CURRENCY_CODE_REGEX = /^[A-Za-z]{3}$/;
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const MONTH_REGEX = /^\d{4}-(0[1-9]|1[0-2])$/;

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

const currencySchema = z
  .string()
  .trim()
  .regex(CURRENCY_CODE_REGEX, 'Currency must be a 3-letter ISO code')
  .transform(val => val.toUpperCase());

function nullableTrimmedStringSchema(maxLength: number, label: string) {
  return z
    .string()
    .trim()
    .max(maxLength, `${label} must be at most ${String(maxLength)} characters`)
    .transform(val => (val.length === 0 ? null : val))
    .nullable();
}

export const transactionIdParamSchema = z.uuid('Invalid transaction ID');

export const createTransactionSchema = z.object({
  financialAccountId: z.uuid('Invalid account ID'),
  categoryId: z.uuid('Invalid category ID').nullable().optional(),
  amount: positiveDecimalSchema,
  currency: currencySchema.optional(),
  type: z.enum(transactionTypeValues),
  status: z.enum(transactionStatusValues).optional().default('posted'),
  payee: nullableTrimmedStringSchema(200, 'Payee').optional(),
  description: nullableTrimmedStringSchema(500, 'Description').optional(),
  note: nullableTrimmedStringSchema(1000, 'Note').optional(),
  referenceId: nullableTrimmedStringSchema(200, 'Reference ID').optional(),
  date: calendarDateSchema,
});

export const createTransferSchema = z
  .object({
    fromAccountId: z.uuid('Invalid source account ID'),
    toAccountId: z.uuid('Invalid destination account ID'),
    amount: positiveDecimalSchema,
    date: calendarDateSchema,
    status: z.enum(transactionStatusValues).optional().default('posted'),
    categoryId: z.uuid('Invalid category ID').nullable().optional(),
    payee: nullableTrimmedStringSchema(200, 'Payee').optional(),
    description: nullableTrimmedStringSchema(500, 'Description').optional(),
    note: nullableTrimmedStringSchema(1000, 'Note').optional(),
  })
  .refine(data => data.fromAccountId !== data.toAccountId, {
    path: ['toAccountId'],
    message: 'Source and destination accounts must be different',
  });

export const updateTransactionSchema = z
  .object({
    financialAccountId: z.uuid('Invalid account ID').optional(),
    categoryId: z.uuid('Invalid category ID').nullable().optional(),
    amount: positiveDecimalSchema.optional(),
    currency: currencySchema.optional(),
    type: z.enum(transactionTypeValues).optional(),
    status: z.enum(transactionStatusValues).optional(),
    payee: nullableTrimmedStringSchema(200, 'Payee').optional(),
    description: nullableTrimmedStringSchema(500, 'Description').optional(),
    note: nullableTrimmedStringSchema(1000, 'Note').optional(),
    referenceId: nullableTrimmedStringSchema(200, 'Reference ID').optional(),
    date: calendarDateSchema.optional(),
  })
  .strict()
  .refine(
    data =>
      data.financialAccountId !== undefined ||
      data.categoryId !== undefined ||
      data.amount !== undefined ||
      data.currency !== undefined ||
      data.type !== undefined ||
      data.status !== undefined ||
      data.payee !== undefined ||
      data.description !== undefined ||
      data.note !== undefined ||
      data.referenceId !== undefined ||
      data.date !== undefined,
    {
      message: 'At least one updatable field must be provided',
    },
  );

export const listTransactionsQuerySchema = z
  .object({
    accountId: z.uuid('Invalid account ID').optional(),
    categoryId: z.uuid('Invalid category ID').optional(),
    type: z.enum(transactionTypeValues).optional(),
    status: z.enum(transactionStatusValues).optional(),
    fromDate: calendarDateSchema.optional(),
    toDate: calendarDateSchema.optional(),
    includeTransfers: z
      .union([z.boolean(), z.enum(['true', 'false']).transform(val => val === 'true')])
      .optional()
      .default(true),
    search: z
      .string()
      .trim()
      .max(200, 'Search query must be at most 200 characters')
      .transform(val => (val.length === 0 ? undefined : val))
      .optional(),
    page: z.coerce.number().int().min(1, 'Page must be at least 1').optional().default(1),
    limit: z.coerce
      .number()
      .int()
      .min(1, 'Limit must be at least 1')
      .max(100, 'Limit must be at most 100')
      .optional()
      .default(20),
  })
  .refine(data => !data.fromDate || !data.toDate || data.fromDate <= data.toDate, {
    path: ['toDate'],
    message: 'toDate must be on or after fromDate',
  });

export const monthlySummaryQuerySchema = z.object({
  month: z.string().trim().regex(MONTH_REGEX, 'Month must be in YYYY-MM format').optional(),
  accountId: z.uuid('Invalid account ID').optional(),
  currency: currencySchema.optional(),
});

export type CreateTransactionInput = z.infer<typeof createTransactionSchema>;
export type CreateTransferInput = z.infer<typeof createTransferSchema>;
export type UpdateTransactionInput = z.infer<typeof updateTransactionSchema>;
export type ListTransactionsQuery = z.infer<typeof listTransactionsQuerySchema>;
export type MonthlySummaryQuery = z.infer<typeof monthlySummaryQuerySchema>;
