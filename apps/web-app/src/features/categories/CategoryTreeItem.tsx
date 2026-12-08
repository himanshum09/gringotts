import { ChevronDown, ChevronRight, Lock, Pencil, Plus, Trash2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { CategoryTreeNode } from './categories.types';

export interface CategoryTreeItemProps {
  node: CategoryTreeNode;
  depth?: number;
  expandedIds: Set<string>;
  forceExpand?: boolean;
  onToggleExpand: (id: string) => void;
  onAddSubcategory: (parent: CategoryTreeNode) => void;
  onEdit: (category: CategoryTreeNode) => void;
  onDelete: (category: CategoryTreeNode) => void;
}

export function CategoryTreeItem({
  node,
  depth = 0,
  expandedIds,
  forceExpand = false,
  onToggleExpand,
  onAddSubcategory,
  onEdit,
  onDelete,
}: CategoryTreeItemProps) {
  const hasChildren = node.children.length > 0;
  const isExpanded = hasChildren && (forceExpand || expandedIds.has(node.id));
  const shouldIndentChildren = depth < 4;

  return (
    <div role="treeitem" aria-expanded={hasChildren ? isExpanded : undefined} className="min-w-0">
      <div className="group flex min-w-0 items-center justify-between gap-2 rounded-xl px-2 py-2 transition-colors hover:bg-secondary/50 sm:px-3">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          {hasChildren ? (
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={() => {
                onToggleExpand(node.id);
              }}
              aria-label={isExpanded ? `Collapse ${node.name}` : `Expand ${node.name}`}
              className="size-8 shrink-0 text-muted-foreground hover:text-foreground"
            >
              {isExpanded ? (
                <ChevronDown className="size-4" />
              ) : (
                <ChevronRight className="size-4" />
              )}
            </Button>
          ) : (
            <span aria-hidden="true" className="flex size-8 shrink-0 items-center justify-center">
              <span className="size-1.5 rounded-full bg-border-strong" />
            </span>
          )}

          {node.color && (
            <span
              aria-hidden="true"
              className="size-2.5 shrink-0 rounded-full ring-1 ring-white/15"
              style={{ backgroundColor: node.color }}
            />
          )}

          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1">
            <span className="truncate text-sm font-medium text-foreground">{node.name}</span>

            {node.isSystem ? (
              <Badge variant="secondary" className="gap-1 px-2 py-0 text-[11px]">
                <Lock className="size-3" />
                <span>System</span>
              </Badge>
            ) : (
              <Badge variant="default" className="px-2 py-0 text-[11px]">
                Custom
              </Badge>
            )}

            {hasChildren && (
              <Badge
                variant="outline"
                className="px-1.5 py-0 text-[11px] tabular-nums"
                title={`${String(node.children.length)} ${node.children.length === 1 ? 'subcategory' : 'subcategories'}`}
              >
                {node.children.length}
              </Badge>
            )}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={() => {
              onAddSubcategory(node);
            }}
            aria-label={`Add subcategory under ${node.name}`}
            title="Add subcategory"
            className="size-9 text-muted-foreground hover:text-foreground sm:size-8"
          >
            <Plus className="size-4" />
          </Button>

          {!node.isSystem && (
            <>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                onClick={() => {
                  onEdit(node);
                }}
                aria-label={`Edit ${node.name}`}
                title="Edit category"
                className="size-9 text-muted-foreground hover:text-foreground sm:size-8"
              >
                <Pencil className="size-4" />
              </Button>

              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                onClick={() => {
                  onDelete(node);
                }}
                aria-label={`Delete ${node.name}`}
                title="Delete category"
                className="size-9 text-muted-foreground hover:bg-destructive/10 hover:text-destructive sm:size-8"
              >
                <Trash2 className="size-4" />
              </Button>
            </>
          )}
        </div>
      </div>

      {isExpanded && (
        <div
          role="group"
          className={cn(
            'mt-0.5 flex flex-col gap-0.5 border-l border-border/70',
            shouldIndentChildren ? 'ml-3 pl-3 sm:ml-5 sm:pl-6' : 'ml-2 pl-2',
          )}
        >
          {node.children.map(child => (
            <CategoryTreeItem
              key={child.id}
              node={child}
              depth={depth + 1}
              expandedIds={expandedIds}
              forceExpand={forceExpand}
              onToggleExpand={onToggleExpand}
              onAddSubcategory={onAddSubcategory}
              onEdit={onEdit}
              onDelete={onDelete}
            />
          ))}
        </div>
      )}
    </div>
  );
}
