import { AlertCircle, Loader2, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { ApiError } from '@/lib/api-client';
import type { CategoryTreeNode } from './categories.types';
import { useDeleteCategory } from './useCategories';

export interface DeleteCategoryDialogProps {
  category: CategoryTreeNode | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function DeleteCategoryDialog({ category, open, onOpenChange }: DeleteCategoryDialogProps) {
  const deleteMutation = useDeleteCategory();

  function handleConfirm() {
    if (!category) return;
    deleteMutation.mutate(category.id, {
      onSuccess: () => {
        onOpenChange(false);
      },
    });
  }

  function handleOpenChange(nextOpen: boolean) {
    if (!nextOpen) {
      deleteMutation.reset();
    }
    onOpenChange(nextOpen);
  }

  const serverError =
    deleteMutation.error instanceof ApiError
      ? deleteMutation.error.message
      : deleteMutation.error
        ? 'Could not delete this category right now. Please try again.'
        : null;

  const childCount = category?.children.length ?? 0;

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Delete category?</DialogTitle>
          <DialogDescription>
            {category ? (
              <>
                <span className="font-medium text-foreground">{category.name}</span> will be
                permanently removed from your custom categories.
              </>
            ) : (
              'This custom category will be permanently removed.'
            )}
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-1.5 rounded-xl border border-border bg-secondary/45 px-3.5 py-3 text-xs text-muted-foreground">
          <p>
            Existing transactions assigned to this category are kept and will become uncategorized.
          </p>
          {childCount > 0 && (
            <p>
              Its{' '}
              <span className="font-medium text-foreground">
                {childCount} {childCount === 1 ? 'subcategory' : 'subcategories'}
              </span>{' '}
              will be moved to the top level rather than deleted.
            </p>
          )}
        </div>

        {serverError && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-destructive/40 bg-destructive/10 px-3.5 py-3 text-sm text-destructive"
          >
            <AlertCircle className="mt-0.5 size-4 shrink-0" />
            <span className="min-w-0 break-words">{serverError}</span>
          </div>
        )}

        <DialogFooter className="pt-1">
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              handleOpenChange(false);
            }}
            disabled={deleteMutation.isPending}
            className="min-h-10"
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="destructive"
            onClick={handleConfirm}
            disabled={deleteMutation.isPending}
            className="min-h-10"
          >
            {deleteMutation.isPending ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                <span>Deleting…</span>
              </>
            ) : (
              <>
                <Trash2 className="size-4" />
                <span>Delete category</span>
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
