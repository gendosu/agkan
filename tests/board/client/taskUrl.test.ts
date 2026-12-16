/** @vitest-environment jsdom */

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { clearUrlIfPointsTo, parseTaskIdFromPath, syncUrlToTask } from '../../../src/board/client/taskUrl';

beforeEach(() => {
  history.replaceState(null, '', '/');
});

afterEach(() => {
  history.replaceState(null, '', '/');
});

describe('parseTaskIdFromPath', () => {
  it.each([
    ['/tasks/42', 42],
    ['/tasks/042', 42],
    ['/', null],
    ['/tasks/', null],
    ['/tasks/abc', null],
    ['/tasks/42abc', null],
    ['/tasks/42/', null],
    ['/tasks/42/comments', null],
    ['/other/42', null],
  ])('%s -> %s', (path, expected) => {
    expect(parseTaskIdFromPath(path)).toBe(expected);
  });
});

describe('syncUrlToTask', () => {
  it('pushes /tasks/<id> when the URL points elsewhere', () => {
    const before = history.length;
    syncUrlToTask(42);
    expect(location.pathname).toBe('/tasks/42');
    expect(history.length).toBe(before + 1);
  });

  it('does not push when the URL already points at the task', () => {
    syncUrlToTask(42);
    const before = history.length;
    syncUrlToTask(42);
    expect(history.length).toBe(before);
  });

  it('pushes / when called with null while a task URL is shown', () => {
    syncUrlToTask(42);
    syncUrlToTask(null);
    expect(location.pathname).toBe('/');
  });

  it('does not push when called with null at /', () => {
    const before = history.length;
    syncUrlToTask(null);
    expect(history.length).toBe(before);
  });
});

describe('clearUrlIfPointsTo', () => {
  it('replaces the URL with / when it points at the task', () => {
    history.replaceState(null, '', '/tasks/42');
    const before = history.length;
    clearUrlIfPointsTo(42);
    expect(location.pathname).toBe('/');
    expect(history.length).toBe(before);
  });

  it('leaves the URL alone when it points at another task', () => {
    history.replaceState(null, '', '/tasks/7');
    clearUrlIfPointsTo(42);
    expect(location.pathname).toBe('/tasks/7');
  });
});
