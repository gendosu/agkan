import { describe, it, expect } from 'vitest';
import { summarizeChildren, buildChildSummaryMap, formatChildSummary } from '../../src/utils/child-summary';
import type { Task } from '../../src/models';

const child = (id: number, status: string, parent_id: number | null = 1, is_archived = 0) =>
  ({ id, status, parent_id, is_archived }) as unknown as Task;

describe('summarizeChildren', () => {
  it('returns null when there are no children', () => {
    expect(summarizeChildren([])).toBeNull();
  });

  it('counts total, by_status and completed (done + closed)', () => {
    const s = summarizeChildren([child(2, 'done'), child(3, 'done'), child(4, 'closed'), child(5, 'backlog')]);
    expect(s).toEqual({ total: 4, by_status: { done: 2, closed: 1, backlog: 1 }, completed: 3 });
  });

  it('orders by_status in workflow order', () => {
    const s = summarizeChildren([child(2, 'closed'), child(3, 'backlog'), child(4, 'done')]);
    expect(Object.keys(s!.by_status)).toEqual(['backlog', 'done', 'closed']);
  });
});

describe('buildChildSummaryMap', () => {
  it('groups direct children by parent and skips archived and root tasks', () => {
    const map = buildChildSummaryMap([
      child(1, 'in_progress', null),
      child(2, 'done', 1),
      child(3, 'done', 1, 1),
      child(4, 'ready', 2),
    ]);
    expect(map.get(1)).toEqual({ total: 1, by_status: { done: 1 }, completed: 1 });
    expect(map.get(2)).toEqual({ total: 1, by_status: { ready: 1 }, completed: 0 });
    expect([...map.keys()]).toEqual([1, 2]);
  });
});

describe('formatChildSummary', () => {
  it('formats the CLI line', () => {
    const s = summarizeChildren([child(2, 'done'), child(3, 'closed'), child(4, 'backlog')])!;
    expect(formatChildSummary(s)).toBe('3 (backlog 1, done 1, closed 1)');
  });
});
