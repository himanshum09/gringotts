import { useMemo } from 'react';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import type { CategoryTreeNode } from './categories.types';
import { flattenCategoryTree } from './category.utils';

const NONE_OPTION_VALUE = '__none__';

export interface CategorySelectProps {
  categories: CategoryTreeNode[];
  value: string | null;
  onChange: (value: string | null) => void;
  placeholder?: string;
  emptyOptionLabel?: string;
  excludeIds?: Set<string>;
  disabled?: boolean;
  id?: string;
  'aria-invalid'?: boolean;
  'aria-describedby'?: string;
}

export function CategorySelect({
  categories,
  value,
  onChange,
  placeholder = 'Select a category',
  emptyOptionLabel,
  excludeIds,
  disabled = false,
  id,
  'aria-invalid': ariaInvalid,
  'aria-describedby': ariaDescribedBy,
}: CategorySelectProps) {
  const options = useMemo(() => {
    const flat = flattenCategoryTree(categories);
    if (!excludeIds || excludeIds.size === 0) {
      return flat;
    }
    return flat.filter(option => !excludeIds.has(option.id));
  }, [categories, excludeIds]);

  const selectValue = value ?? (emptyOptionLabel !== undefined ? NONE_OPTION_VALUE : '');

  function handleValueChange(nextValue: string) {
    if (nextValue === NONE_OPTION_VALUE) {
      onChange(null);
      return;
    }
    onChange(nextValue);
  }

  return (
    <Select value={selectValue} onValueChange={handleValueChange} disabled={disabled}>
      <SelectTrigger id={id} aria-invalid={ariaInvalid} aria-describedby={ariaDescribedBy}>
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        {emptyOptionLabel !== undefined && (
          <>
            <SelectItem value={NONE_OPTION_VALUE}>{emptyOptionLabel}</SelectItem>
            {options.length > 0 && <SelectSeparator />}
          </>
        )}
        {options.map(option => {
          const indentRem = Math.min(option.depth, 5) * 0.875;
          return (
            <SelectItem
              key={option.id}
              value={option.id}
              style={{ paddingLeft: `${String(0.625 + indentRem)}rem` }}
              title={option.pathLabel}
            >
              <span className="flex min-w-0 items-center gap-2">
                {option.depth > 0 && (
                  <span aria-hidden="true" className="text-xs text-text-muted">
                    ↳
                  </span>
                )}
                {option.color && (
                  <span
                    aria-hidden="true"
                    className="size-2 shrink-0 rounded-full ring-1 ring-white/15"
                    style={{ backgroundColor: option.color }}
                  />
                )}
                <span className="truncate">{option.name}</span>
              </span>
            </SelectItem>
          );
        })}
      </SelectContent>
    </Select>
  );
}
