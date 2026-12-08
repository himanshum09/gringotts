import { AlertCircle, Loader2 } from 'lucide-react';
import { type SyntheticEvent, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ApiError } from '@/lib/api-client';
import { cn } from '@/lib/utils';
import { CategorySelect } from './CategorySelect';
import type {
  Category,
  CategoryTreeNode,
  CreateCategoryPayload,
  UpdateCategoryPayload,
} from './categories.types';
import { collectDescendantIds } from './category.utils';
import { useCreateCategory, useUpdateCategory } from './useCategories';

const HEX_COLOR_REGEX = /^#[0-9A-Fa-f]{6}$/;

const PRESET_COLORS = [
  '#6366F1',
  '#10B981',
  '#F59E0B',
  '#EF4444',
  '#EC4899',
  '#06B6D4',
  '#8B5CF6',
  '#64748B',
] as const;

interface CategoryFormErrors {
  name?: string;
  color?: string;
}

export interface CategoryFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  category: Category | null;
  defaultParentId?: string | null;
  categories: CategoryTreeNode[];
}

function CategoryFormBody({
  category,
  defaultParentId,
  categories,
  onClose,
}: {
  category: Category | null;
  defaultParentId: string | null;
  categories: CategoryTreeNode[];
  onClose: () => void;
}) {
  const isEditMode = category !== null;
  const createMutation = useCreateCategory();
  const updateMutation = useUpdateCategory();

  const [name, setName] = useState(category?.name ?? '');
  const [parentCategoryId, setParentCategoryId] = useState<string | null>(
    category ? category.parentCategoryId : defaultParentId,
  );
  const [color, setColor] = useState(category?.color ?? '');
  const [fieldErrors, setFieldErrors] = useState<CategoryFormErrors>({});

  const excludeIds = useMemo(() => {
    if (!category) {
      return undefined;
    }
    return collectDescendantIds(categories, category.id);
  }, [categories, category]);

  const isPending = createMutation.isPending || updateMutation.isPending;
  const activeError = isEditMode ? updateMutation.error : createMutation.error;

  function validate(): CategoryFormErrors {
    const errors: CategoryFormErrors = {};
    const trimmedName = name.trim();
    const trimmedColor = color.trim();

    if (!trimmedName) {
      errors.name = 'Category name is required.';
    } else if (trimmedName.length > 80) {
      errors.name = 'Category name must be at most 80 characters.';
    }

    if (trimmedColor.length > 0 && !HEX_COLOR_REGEX.test(trimmedColor)) {
      errors.color = 'Color must be a valid 6-digit hex code (e.g. #6366F1).';
    }

    return errors;
  }

  function handleSubmit(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();

    const errors = validate();
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      return;
    }

    const trimmedName = name.trim();
    const trimmedColor = color.trim();
    const normalizedColor = trimmedColor.length > 0 ? trimmedColor.toUpperCase() : null;

    if (isEditMode) {
      const payload: UpdateCategoryPayload = {};

      if (trimmedName !== category.name) {
        payload.name = trimmedName;
      }

      if (parentCategoryId !== category.parentCategoryId) {
        payload.parentCategoryId = parentCategoryId;
      }

      if (normalizedColor !== category.color) {
        payload.color = normalizedColor;
      }

      if (Object.keys(payload).length === 0) {
        onClose();
        return;
      }

      updateMutation.mutate(
        { id: category.id, payload },
        {
          onSuccess: () => {
            onClose();
          },
        },
      );
      return;
    }

    const payload: CreateCategoryPayload = {
      name: trimmedName,
      parentCategoryId,
    };

    if (normalizedColor !== null) {
      payload.color = normalizedColor;
    }

    createMutation.mutate(payload, {
      onSuccess: () => {
        onClose();
      },
    });
  }

  const serverError =
    activeError instanceof ApiError
      ? activeError.message
      : activeError
        ? 'Something went wrong while saving the category. Please try again.'
        : null;

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
      <DialogHeader>
        <DialogTitle>{isEditMode ? 'Edit category' : 'Add category'}</DialogTitle>
        <DialogDescription>
          {isEditMode
            ? 'Rename this custom category or move it under another parent.'
            : 'Create a custom category or subcategory to organize your transactions and budgets.'}
        </DialogDescription>
      </DialogHeader>

      {serverError && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-destructive/40 bg-destructive/10 px-3.5 py-3 text-sm text-destructive"
        >
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          <span className="min-w-0 break-words">{serverError}</span>
        </div>
      )}

      <div className="flex flex-col gap-2">
        <Label htmlFor="category-name">Category name</Label>
        <Input
          id="category-name"
          name="name"
          type="text"
          placeholder="e.g. Specialty Coffee, Pet Care"
          value={name}
          onChange={event => {
            setName(event.target.value);
            if (fieldErrors.name) {
              setFieldErrors(prev => ({ ...prev, name: undefined }));
            }
          }}
          aria-invalid={Boolean(fieldErrors.name)}
          aria-describedby={fieldErrors.name ? 'category-name-error' : undefined}
          disabled={isPending}
          maxLength={80}
        />
        {fieldErrors.name && (
          <p id="category-name-error" className="text-xs text-destructive">
            {fieldErrors.name}
          </p>
        )}
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor="category-parent">
          Parent category <span className="font-normal text-text-muted">(optional)</span>
        </Label>
        <CategorySelect
          id="category-parent"
          categories={categories}
          value={parentCategoryId}
          onChange={setParentCategoryId}
          emptyOptionLabel="None (Top-level category)"
          excludeIds={excludeIds}
          disabled={isPending}
        />
        {isEditMode && (
          <p className="text-xs text-text-muted">
            This category and its subcategories are hidden to prevent circular hierarchies.
          </p>
        )}
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor="category-color">
          Accent color <span className="font-normal text-text-muted">(optional)</span>
        </Label>
        <div className="flex flex-wrap items-center gap-2">
          {PRESET_COLORS.map(preset => {
            const isSelected = color.trim().toUpperCase() === preset;
            return (
              <button
                key={preset}
                type="button"
                disabled={isPending}
                onClick={() => {
                  setColor(isSelected ? '' : preset);
                  if (fieldErrors.color) {
                    setFieldErrors(prev => ({ ...prev, color: undefined }));
                  }
                }}
                aria-label={`Select color ${preset}`}
                aria-pressed={isSelected}
                className={cn(
                  'size-7 rounded-full border transition-transform hover:scale-105 disabled:opacity-50',
                  isSelected
                    ? 'border-white ring-2 ring-primary ring-offset-2 ring-offset-background'
                    : 'border-white/20',
                )}
                style={{ backgroundColor: preset }}
              />
            );
          })}
        </div>
        <div className="flex items-center gap-2">
          <Input
            id="category-color"
            name="color"
            type="text"
            placeholder="#6366F1"
            value={color}
            onChange={event => {
              setColor(event.target.value);
              if (fieldErrors.color) {
                setFieldErrors(prev => ({ ...prev, color: undefined }));
              }
            }}
            aria-invalid={Boolean(fieldErrors.color)}
            aria-describedby={fieldErrors.color ? 'category-color-error' : undefined}
            disabled={isPending}
            maxLength={7}
          />
          {color.trim().length > 0 && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={isPending}
              onClick={() => {
                setColor('');
                if (fieldErrors.color) {
                  setFieldErrors(prev => ({ ...prev, color: undefined }));
                }
              }}
            >
              Clear
            </Button>
          )}
        </div>
        {fieldErrors.color && (
          <p id="category-color-error" className="text-xs text-destructive">
            {fieldErrors.color}
          </p>
        )}
      </div>

      <DialogFooter className="pt-2">
        <Button
          type="button"
          variant="outline"
          onClick={onClose}
          disabled={isPending}
          className="min-h-10"
        >
          Cancel
        </Button>
        <Button type="submit" disabled={isPending} className="min-h-10">
          {isPending ? (
            <>
              <Loader2 className="size-4 animate-spin" />
              <span>{isEditMode ? 'Saving…' : 'Creating…'}</span>
            </>
          ) : isEditMode ? (
            'Save changes'
          ) : (
            'Create category'
          )}
        </Button>
      </DialogFooter>
    </form>
  );
}

export function CategoryFormDialog({
  open,
  onOpenChange,
  category,
  defaultParentId = null,
  categories,
}: CategoryFormDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        {open && (
          <CategoryFormBody
            key={category ? category.id : `create-${defaultParentId ?? 'root'}`}
            category={category}
            defaultParentId={defaultParentId}
            categories={categories}
            onClose={() => {
              onOpenChange(false);
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
