import { financialAccountTypeEnum } from '@fin-folio/db';
import { z } from 'zod';
import { normalizeDecimal, parseDecimalToCents } from './accounts.money';

export const financialAccountTypeValues = financialAccountTypeEnum.enumValues;

const SIGNED_DECIMAL_REGEX = /^-?\d{1,16}(\.\d{1,2})?$/;
const POSITIVE_DECIMAL_REGEX = /^\d{1,16}(\.\d{1,2})?$/;
const CURRENCY_CODE_REGEX = /^[A-Za-z]{3}$/;

const signedDecimalSchema = z
  .string()
  .trim()
  .regex(SIGNED_DECIMAL_REGEX, 'Must be a valid decimal with up to 16 integer and 2 decimal digits')
  .transform(normalizeDecimal);

const positiveDecimalSchema = z
  .string()
  .trim()
  .regex(
    POSITIVE_DECIMAL_REGEX,
    'Must be a positive decimal with up to 16 integer and 2 decimal digits',
  )
  .refine(val => parseDecimalToCents(val) > 0n, {
    message: 'Must be greater than 0',
  })
  .transform(normalizeDecimal);

const nullableInstitutionNameSchema = z
  .string()
  .trim()
  .max(120, 'Institution name must be at most 120 characters')
  .transform(val => (val.length === 0 ? null : val))
  .nullable();

export const accountIdParamSchema = z.uuid('Invalid account ID');

export const createAccountSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, 'Account name is required')
      .max(120, 'Account name must be at most 120 characters'),
    type: z.enum(financialAccountTypeValues),
    currency: z
      .string()
      .trim()
      .regex(CURRENCY_CODE_REGEX, 'Currency must be a 3-letter ISO code')
      .transform(val => val.toUpperCase()),
    balance: signedDecimalSchema.optional().default('0.00'),
    creditLimit: positiveDecimalSchema.nullable().optional(),
    institutionName: nullableInstitutionNameSchema.optional(),
  })
  .superRefine((data, ctx) => {
    if (
      data.creditLimit !== undefined &&
      data.creditLimit !== null &&
      data.type !== 'credit_card'
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['creditLimit'],
        message: 'creditLimit is only allowed for credit_card accounts',
      });
    }
  });

export const updateAccountSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, 'Account name is required')
      .max(120, 'Account name must be at most 120 characters')
      .optional(),
    institutionName: nullableInstitutionNameSchema.optional(),
    creditLimit: positiveDecimalSchema.nullable().optional(),
    isActive: z.boolean().optional(),
  })
  .strict()
  .refine(
    data =>
      data.name !== undefined ||
      data.institutionName !== undefined ||
      data.creditLimit !== undefined ||
      data.isActive !== undefined,
    {
      message: 'At least one updatable field must be provided',
    },
  );

export const listAccountsQuerySchema = z.object({
  includeInactive: z
    .union([z.boolean(), z.enum(['true', 'false']).transform(val => val === 'true')])
    .optional()
    .default(false),
  type: z.enum(financialAccountTypeValues).optional(),
});

export type CreateAccountInput = z.infer<typeof createAccountSchema>;
export type UpdateAccountInput = z.infer<typeof updateAccountSchema>;
export type ListAccountsQuery = z.infer<typeof listAccountsQuerySchema>;
