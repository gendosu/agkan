/** @vitest-environment jsdom */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearUrlIfPointsTo, initTaskUrl, parseTaskIdFromPath, syncUrlToTask } from '../../../src/board/client/taskUrl';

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
    expect(clearUrlIfPointsTo(42)).toBe(true);
    expect(location.pathname).toBe('/');
    expect(history.length).toBe(before);
  });

  it('leaves the URL alone when it points at another task', () => {
    history.replaceState(null, '', '/tasks/7');
    expect(clearUrlIfPointsTo(42)).toBe(false);
    expect(location.pathname).toBe('/tasks/7');
  });
});

describe('initTaskUrl', () => {
  const handlers = {
    openTaskDetail: vi.fn(async (id: string) => {
      syncUrlToTask(Number(id));
    }),
    closeDetailPanel: vi.fn(),
  };

  beforeEach(() => {
    handlers.openTaskDetail.mockClear();
    handlers.closeDetailPanel.mockClear();
    vi.spyOn(window, 'addEventListener');
  });

  afterEach(() => {
    for (const [type, listener] of vi.mocked(window.addEventListener).mock.calls) {
      if (type === 'popstate') window.removeEventListener(type, listener);
    }
    vi.restoreAllMocks();
  });

  it('opens the task named in the initial URL', () => {
    history.replaceState(null, '', '/tasks/42');
    initTaskUrl(handlers);
    expect(handlers.openTaskDetail).toHaveBeenCalledExactlyOnceWith('42');
    expect(handlers.closeDetailPanel).not.toHaveBeenCalled();
  });

  it('leaves the panel alone on initial load at /', () => {
    initTaskUrl(handlers);
    expect(handlers.openTaskDetail).not.toHaveBeenCalled();
    expect(handlers.closeDetailPanel).not.toHaveBeenCalled();
  });

  it('opens the task named by popstate without pushing a history entry', () => {
    initTaskUrl(handlers);
    history.pushState(null, '', '/tasks/7');
    const before = history.length;
    window.dispatchEvent(new PopStateEvent('popstate'));
    expect(handlers.openTaskDetail).toHaveBeenCalledExactlyOnceWith('7');
    expect(history.length).toBe(before);
  });

  it('closes the panel when popstate returns to /', () => {
    history.replaceState(null, '', '/tasks/42');
    initTaskUrl(handlers);
    history.replaceState(null, '', '/');
    window.dispatchEvent(new PopStateEvent('popstate'));
    expect(handlers.closeDetailPanel).toHaveBeenCalledOnce();
  });
});
