import type { CategoryTreeNode } from './categories.types';

export interface FlattenedCategoryOption {
  id: string;
  name: string;
  depth: number;
  pathLabel: string;
  isSystem: boolean;
  color: string | null;
}

export function flattenCategoryTree(
  nodes: CategoryTreeNode[],
  depth = 0,
  ancestors: readonly string[] = [],
): FlattenedCategoryOption[] {
  const flattened: FlattenedCategoryOption[] = [];

  for (const node of nodes) {
    const path = [...ancestors, node.name];
    flattened.push({
      id: node.id,
      name: node.name,
      depth,
      pathLabel: path.join(' › '),
      isSystem: node.isSystem,
      color: node.color,
    });

    if (node.children.length > 0) {
      flattened.push(...flattenCategoryTree(node.children, depth + 1, path));
    }
  }

  return flattened;
}

function collectSubtreeIds(node: CategoryTreeNode, ids: Set<string>): void {
  ids.add(node.id);
  for (const child of node.children) {
    collectSubtreeIds(child, ids);
  }
}

function findCategoryNode(nodes: CategoryTreeNode[], targetId: string): CategoryTreeNode | null {
  for (const node of nodes) {
    if (node.id === targetId) {
      return node;
    }
    if (node.children.length > 0) {
      const found = findCategoryNode(node.children, targetId);
      if (found) {
        return found;
      }
    }
  }
  return null;
}

export function collectDescendantIds(nodes: CategoryTreeNode[], targetId: string): Set<string> {
  const excluded = new Set<string>([targetId]);
  const targetNode = findCategoryNode(nodes, targetId);
  if (targetNode) {
    collectSubtreeIds(targetNode, excluded);
  }
  return excluded;
}

export function filterCategoryTree(nodes: CategoryTreeNode[], query: string): CategoryTreeNode[] {
  const normalized = query.trim().toLowerCase();
  if (!normalized) {
    return nodes;
  }

  const filtered: CategoryTreeNode[] = [];

  for (const node of nodes) {
    const matchesSelf = node.name.toLowerCase().includes(normalized);
    const matchingChildren = filterCategoryTree(node.children, normalized);

    if (matchesSelf) {
      filtered.push({
        ...node,
        children: matchingChildren.length > 0 ? matchingChildren : node.children,
      });
    } else if (matchingChildren.length > 0) {
      filtered.push({
        ...node,
        children: matchingChildren,
      });
    }
  }

  return filtered;
}

export function collectExpandableIds(nodes: CategoryTreeNode[]): Set<string> {
  const expandable = new Set<string>();

  function walk(list: CategoryTreeNode[]): void {
    for (const node of list) {
      if (node.children.length > 0) {
        expandable.add(node.id);
        walk(node.children);
      }
    }
  }

  walk(nodes);
  return expandable;
}

export interface CategoryCounts {
  total: number;
  system: number;
  custom: number;
}

export function countCategories(nodes: CategoryTreeNode[]): CategoryCounts {
  let total = 0;
  let system = 0;
  let custom = 0;

  function walk(list: CategoryTreeNode[]): void {
    for (const node of list) {
      total += 1;
      if (node.isSystem) {
        system += 1;
      } else {
        custom += 1;
      }
      if (node.children.length > 0) {
        walk(node.children);
      }
    }
  }

  walk(nodes);
  return { total, system, custom };
}
