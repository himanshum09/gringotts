import { z } from 'zod';

const HEX_COLOR_REGEX = /^#[0-9A-Fa-f]{6}$/;

const categoryNameSchema = z
  .string()
  .trim()
  .min(1, 'Category name is required')
  .max(80, 'Category name must be at most 80 characters');

const nullableIconSchema = z
  .string()
  .trim()
  .max(50, 'Icon must be at most 50 characters')
  .transform(val => (val.length === 0 ? null : val))
  .nullable();

const nullableColorSchema = z
  .string()
  .trim()
  .refine(val => val.length === 0 || HEX_COLOR_REGEX.test(val), {
    message: 'Color must be a valid 6-digit hex code (e.g. #FF6B6B)',
  })
  .transform(val => (val.length === 0 ? null : val.toUpperCase()))
  .nullable();

const nullableParentCategoryIdSchema = z.uuid('Invalid parent category ID').nullable();

export const categoryIdParamSchema = z.uuid('Invalid category ID');

export const listCategoriesQuerySchema = z.object({
  view: z.enum(['tree', 'flat']).optional().default('tree'),
  scope: z.enum(['all', 'system', 'user']).optional().default('all'),
});

export const createCategorySchema = z.object({
  name: categoryNameSchema,
  icon: nullableIconSchema.optional(),
  color: nullableColorSchema.optional(),
  parentCategoryId: nullableParentCategoryIdSchema.optional(),
});

export const updateCategorySchema = z
  .object({
    name: categoryNameSchema.optional(),
    icon: nullableIconSchema.optional(),
    color: nullableColorSchema.optional(),
    parentCategoryId: nullableParentCategoryIdSchema.optional(),
  })
  .strict()
  .refine(
    data =>
      data.name !== undefined ||
      data.icon !== undefined ||
      data.color !== undefined ||
      data.parentCategoryId !== undefined,
    {
      message: 'At least one updatable field must be provided',
    },
  );

export type ListCategoriesQuery = z.infer<typeof listCategoriesQuerySchema>;
export type CreateCategoryInput = z.infer<typeof createCategorySchema>;
export type UpdateCategoryInput = z.infer<typeof updateCategorySchema>;
