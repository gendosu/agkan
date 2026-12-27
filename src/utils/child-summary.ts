import { Task, TaskStatus } from '../models';

export interface ChildSummary {
  total: number;
  by_status: Partial<Record<TaskStatus, number>>;
  /** Children in a terminal state (done or closed). */
  completed: number;
}

// Workflow order, so by_status prints in a stable and meaningful sequence.
const STATUS_ORDER: TaskStatus[] = ['icebox', 'backlog', 'ready', 'in_progress', 'review', 'done', 'closed'];
const COMPLETED_STATUSES: TaskStatus[] = ['done', 'closed'];

/**
 * Summarize direct children. Callers pass non-archived children only, matching
 * `task get` / `--tree` (findChildren excludes archived tasks).
 */
export function summarizeChildren(children: Task[]): ChildSummary | null {
  if (children.length === 0) return null;
  const counts = new Map<string, number>();
  for (const c of children) counts.set(c.status, (counts.get(c.status) ?? 0) + 1);
  const by_status: Partial<Record<TaskStatus, number>> = {};
  for (const s of STATUS_ORDER) {
    const n = counts.get(s);
    if (n) by_status[s] = n;
  }
  const completed = COMPLETED_STATUSES.reduce((sum, s) => sum + (counts.get(s) ?? 0), 0);
  return { total: children.length, by_status, completed };
}

/** Build parent id -> summary of its direct, non-archived children from an unfiltered task list. */
export function buildChildSummaryMap(allTasks: Task[]): Map<number, ChildSummary> {
  const grouped = new Map<number, Task[]>();
  for (const t of allTasks) {
    if (t.is_archived || t.parent_id == null) continue;
    const list = grouped.get(t.parent_id);
    if (list) list.push(t);
    else grouped.set(t.parent_id, [t]);
  }
  const result = new Map<number, ChildSummary>();
  for (const [parentId, children] of grouped) {
    const summary = summarizeChildren(children);
    if (summary) result.set(parentId, summary);
  }
  return result;
}

export function formatChildSummary(summary: ChildSummary): string {
  const parts = Object.entries(summary.by_status).map(([status, n]) => `${status} ${n}`);
  return `${summary.total} (${parts.join(', ')})`;
}
