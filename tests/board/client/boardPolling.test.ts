/**
 * @vitest-environment jsdom
 *
 * Tests for board client boardPolling module
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  activeFilters,
  buildFilterParams,
  registerDetailPanelCallbacks,
  refreshBoardCards,
  applyIncrementalCardUpdate,
  initBoardPolling,
  suppressDetailRefreshForTask,
} from '../../../src/board/client/boardPolling';
import { updateButtonStates } from '../../../src/board/client/claudeButton';
import * as boardStream from '../../../src/board/client/boardStream';
import * as dragDrop from '../../../src/board/client/dragDrop';

vi.mock('../../../src/board/client/dragDrop', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../src/board/client/dragDrop')>();
  return { ...actual, attachDragListeners: vi.fn(actual.attachDragListeners) };
});

// --- MockEventSource for SSE tests ---

class MockEventSource {
  url: string;
  readyState = 1;
  private _handlers: Map<string, EventListener[]> = new Map();
  static _instances: MockEventSource[] = [];

  constructor(url: string) {
    this.url = url;
    MockEventSource._instances.push(this);
  }

  addEventListener(type: string, handler: EventListener): void {
    if (!this._handlers.has(type)) this._handlers.set(type, []);
    this._handlers.get(type)!.push(handler);
  }

  dispatchEvent(type: string, data?: unknown): void {
    const event = new MessageEvent(type, { data: JSON.stringify(data ?? {}) });
    (this._handlers.get(type) ?? []).forEach((h) => h(event));
  }

  simulateError(): void {
    this.readyState = 2;
    (this._handlers.get('error') ?? []).forEach((h) => h(new Event('error')));
  }

  static reset(): void {
    MockEventSource._instances = [];
  }
}

beforeEach(() => {
  vi.restoreAllMocks();
  MockEventSource.reset();
  (global as unknown as Record<string, unknown>)['EventSource'] = MockEventSource;
  // Reset activeFilters state
  activeFilters.tagIds = [];
  activeFilters.priorities = [];
  activeFilters.assignee = '';
  // Reset DOM
  document.body.innerHTML = '';
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('buildFilterParams', () => {
  it('returns empty URLSearchParams when no filters are active', () => {
    const params = buildFilterParams();
    expect(params.toString()).toBe('');
  });

  it('includes priority when priorities are set', () => {
    activeFilters.priorities = ['high', 'critical'];
    const params = buildFilterParams();
    expect(params.get('priority')).toBe('high,critical');
  });

  it('includes tags when tagIds are set', () => {
    activeFilters.tagIds = [1, 3, 5];
    const params = buildFilterParams();
    expect(params.get('tags')).toBe('1,3,5');
  });

  it('includes assignee when assignee is set', () => {
    activeFilters.assignee = 'alice';
    const params = buildFilterParams();
    expect(params.get('assignee')).toBe('alice');
  });

  it('does not include assignee when assignee is empty string', () => {
    activeFilters.assignee = '';
    const params = buildFilterParams();
    expect(params.has('assignee')).toBe(false);
  });

  it('combines multiple active filters', () => {
    activeFilters.priorities = ['low'];
    activeFilters.tagIds = [2];
    activeFilters.assignee = 'bob';
    const params = buildFilterParams();
    expect(params.get('priority')).toBe('low');
    expect(params.get('tags')).toBe('2');
    expect(params.get('assignee')).toBe('bob');
  });
});

describe('refreshBoardCards', () => {
  beforeEach(() => {
    // Set up minimal DOM needed by refreshBoardCards / updateColumnHtml
    document.body.innerHTML = `
      <div class="column" data-status="backlog">
        <span class="column-count">0</span>
        <div class="column-body" id="col-backlog"></div>
      </div>
    `;
  });

  it('does nothing and does not throw when fetch fails', async () => {
    global.fetch = vi.fn().mockRejectedValue(new Error('Network error'));
    await expect(refreshBoardCards()).resolves.toBeUndefined();
  });

  it('does nothing when response is not ok', async () => {
    global.fetch = vi.fn().mockResolvedValue({ ok: false });
    await expect(refreshBoardCards()).resolves.toBeUndefined();
  });

  it('updates column HTML when fetch succeeds', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: vi.fn().mockResolvedValue({
        columns: [{ status: 'backlog', html: '<div class="card">New Card</div>', count: 1 }],
      }),
    } as unknown as Response);

    await refreshBoardCards();

    const colBody = document.getElementById('col-backlog')!;
    expect(colBody.innerHTML).toContain('New Card');
  });

  it('updates column count when fetch succeeds', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: vi.fn().mockResolvedValue({
        columns: [{ status: 'backlog', html: '', count: 5 }],
      }),
    } as unknown as Response);

    await refreshBoardCards();

    const countEl = document.querySelector('.column-count')!;
    expect(countEl.textContent).toBe('5');
  });

  it('updates the card but suppresses a self-originated detail-panel refresh', async () => {
    document.getElementById('col-backlog')!.innerHTML =
      '<div class="card" data-id="99" data-status="backlog" data-updated-at="2026-01-01T00:00:00.000Z"></div>';
    const renderDetailPanel = vi.fn();
    registerDetailPanelCallbacks({
      openTaskDetail: vi.fn(),
      renderDetailPanel,
      showUpdateWarning: vi.fn(),
      getDetailTaskId: vi.fn().mockReturnValue(99),
      getDetailActiveTab: vi.fn().mockReturnValue('details'),
      setActiveCard: vi.fn(),
    });
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: vi.fn().mockResolvedValue({
        columns: [
          {
            status: 'backlog',
            html: '<div class="card" data-id="99" data-status="backlog" data-updated-at="2026-01-02T00:00:00.000Z"></div>',
            count: 1,
          },
        ],
      }),
    });
    global.fetch = fetchMock;

    suppressDetailRefreshForTask(99);
    await refreshBoardCards();

    expect(document.querySelector<HTMLElement>('[data-id="99"]')?.dataset.updatedAt).toBe('2026-01-02T00:00:00.000Z');
    expect(renderDetailPanel).not.toHaveBeenCalled();
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it('immediately disables run buttons when a running task exists after DOM update', async () => {
    // Simulate a running task (task id 99) already tracked
    updateButtonStates(new Set([99]));

    // New card with a run-split button for task id 1 arrives via polling
    const newCardHtml = `<div class="card" data-id="1" data-status="ready" data-updated-at="2026-01-01T00:00:00.000Z">
      <div class="claude-run-split" data-task-id="1">
        <button class="claude-run-btn">Run</button>
      </div>
    </div>`;
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: vi.fn().mockResolvedValue({
        columns: [{ status: 'backlog', html: newCardHtml, count: 1 }],
      }),
    } as unknown as Response);

    await refreshBoardCards();

    const runBtn = document.querySelector<HTMLButtonElement>('.claude-run-btn')!;
    expect(runBtn.disabled).toBe(true);
  });

  it('does not re-attach drag listeners to a card that already has listeners attached across repeated board updates', async () => {
    const attachDragListenersSpy = vi.mocked(dragDrop.attachDragListeners);
    attachDragListenersSpy.mockClear();

    const cardHtml =
      '<div class="card" data-id="1" data-status="backlog" data-updated-at="2026-01-01T00:00:00.000Z"></div>';
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: vi.fn().mockResolvedValue({
        columns: [{ status: 'backlog', html: cardHtml, count: 1 }],
      }),
    } as unknown as Response);

    // Simulate repeated SSE-driven board updates (e.g. 10 refreshes) where the card
    // content is unchanged, so the same DOM element is reused each time.
    for (let i = 0; i < 10; i++) {
      await refreshBoardCards();
    }

    // attachDragListeners must only be called once for the card: the first time it is
    // seen. Subsequent refreshes must be blocked by the listenersAttached guard, since
    // dragstart/dragend listeners would otherwise pile up on every board update.
    expect(attachDragListenersSpy).toHaveBeenCalledTimes(1);
  });

  it('does not refresh detail pane while run-logs tab is active', async () => {
    const renderDetailPanel = vi.fn();

    registerDetailPanelCallbacks({
      openTaskDetail: vi.fn(),
      renderDetailPanel,
      showUpdateWarning: vi.fn(),
      getDetailTaskId: vi.fn().mockReturnValue(1),
      getDetailActiveTab: vi.fn().mockReturnValue('run-logs'),
      setActiveCard: vi.fn(),
    });

    const fetchCalls: string[] = [];
    global.fetch = vi.fn().mockImplementation((url: string) => {
      fetchCalls.push(String(url));
      return Promise.resolve({
        ok: true,
        json: vi.fn().mockResolvedValue({
          columns: [{ status: 'backlog', html: '', count: 0 }],
        }),
      });
    });

    await refreshBoardCards();

    expect(renderDetailPanel).not.toHaveBeenCalled();
    expect(fetchCalls.some((u) => u.includes('/api/tasks/1'))).toBe(false);
  });

  it('does not refresh open detail panel when an unrelated task card changes but the displayed task card is unchanged', async () => {
    document.getElementById('col-backlog')!.innerHTML =
      '<div class="card" data-id="1" data-status="backlog" data-updated-at="2026-01-01T00:00:00.000Z"></div>' +
      '<div class="card" data-id="2" data-status="backlog" data-updated-at="2026-01-01T00:00:00.000Z"></div>';

    const renderDetailPanel = vi.fn();
    registerDetailPanelCallbacks({
      openTaskDetail: vi.fn(),
      renderDetailPanel,
      showUpdateWarning: vi.fn(),
      getDetailTaskId: vi.fn().mockReturnValue(1),
      getDetailActiveTab: vi.fn().mockReturnValue('details'),
      setActiveCard: vi.fn(),
    });

    const fetchCalls: string[] = [];
    global.fetch = vi.fn().mockImplementation((url: string) => {
      fetchCalls.push(String(url));
      return Promise.resolve({
        ok: true,
        json: vi.fn().mockResolvedValue({
          columns: [
            {
              status: 'backlog',
              // Task 1 (the displayed task) is unchanged; task 2 (unrelated) was updated.
              html:
                '<div class="card" data-id="1" data-status="backlog" data-updated-at="2026-01-01T00:00:00.000Z"></div>' +
                '<div class="card" data-id="2" data-status="backlog" data-updated-at="2026-01-02T00:00:00.000Z"></div>',
              count: 2,
            },
          ],
        }),
      });
    });

    await refreshBoardCards();

    // Background board card for the unrelated task still updates.
    expect(document.querySelector('[data-id="2"]')?.getAttribute('data-updated-at')).toBe('2026-01-02T00:00:00.000Z');
    // The open detail panel for task 1 is left alone.
    expect(renderDetailPanel).not.toHaveBeenCalled();
    expect(fetchCalls.some((u) => u.includes('/api/tasks/1'))).toBe(false);
  });

  it('does not show the edit-in-progress warning bar for an unrelated task update', async () => {
    document.getElementById('col-backlog')!.innerHTML =
      '<div class="card" data-id="1" data-status="backlog" data-updated-at="2026-01-01T00:00:00.000Z"></div>';
    // Simulate the user actively editing the open detail panel.
    const editingInput = document.createElement('input');
    editingInput.id = 'detail-edit-title';
    document.body.appendChild(editingInput);
    editingInput.focus();

    const showUpdateWarning = vi.fn();
    registerDetailPanelCallbacks({
      openTaskDetail: vi.fn(),
      renderDetailPanel: vi.fn(),
      showUpdateWarning,
      getDetailTaskId: vi.fn().mockReturnValue(1),
      getDetailActiveTab: vi.fn().mockReturnValue('details'),
      setActiveCard: vi.fn(),
    });

    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: vi.fn().mockResolvedValue({
        columns: [
          {
            status: 'backlog',
            // Displayed task's own card is unchanged — an unrelated update happened elsewhere.
            html: '<div class="card" data-id="1" data-status="backlog" data-updated-at="2026-01-01T00:00:00.000Z"></div>',
            count: 1,
          },
        ],
      }),
    });

    await refreshBoardCards();

    expect(showUpdateWarning).not.toHaveBeenCalled();
  });

  it('updates the parent card without warning or reloading the open detail panel when only child progress changes', async () => {
    const parentCard = (progress: string) =>
      `<div class="card" data-id="1" data-status="backlog" data-updated-at="2026-01-01T00:00:00.000Z" data-children="${progress}">${progress} children done</div>`;
    const column = document.getElementById('col-backlog')!;
    column.innerHTML = parentCard('1/2');
    const editingInput = document.createElement('input');
    editingInput.id = 'detail-edit-title';
    document.body.appendChild(editingInput);

    const showUpdateWarning = vi.fn();
    const renderDetailPanel = vi.fn();
    registerDetailPanelCallbacks({
      openTaskDetail: vi.fn(),
      renderDetailPanel,
      showUpdateWarning,
      getDetailTaskId: vi.fn().mockReturnValue(1),
      getDetailActiveTab: vi.fn().mockReturnValue('details'),
      setActiveCard: vi.fn(),
    });

    const respondWith = (progress: string) =>
      vi.fn().mockResolvedValue({
        ok: true,
        json: vi.fn().mockResolvedValue({
          columns: [{ status: 'backlog', html: parentCard(progress), count: 1 }],
        }),
      });

    global.fetch = respondWith('2/2');
    await refreshBoardCards();
    expect(column.textContent).toContain('2/2 children done');
    expect(renderDetailPanel).not.toHaveBeenCalled();

    editingInput.focus();
    global.fetch = respondWith('0/2');
    await refreshBoardCards();
    expect(column.textContent).toContain('0/2 children done');
    expect(showUpdateWarning).not.toHaveBeenCalled();
  });

  it('refreshes open detail panel when only the displayed task card tags change (updated-at unchanged)', async () => {
    document.getElementById('col-backlog')!.innerHTML =
      '<div class="card" data-id="1" data-status="backlog" data-updated-at="2026-01-01T00:00:00.000Z"></div>';

    const renderDetailPanel = vi.fn();
    registerDetailPanelCallbacks({
      openTaskDetail: vi.fn(),
      renderDetailPanel,
      showUpdateWarning: vi.fn(),
      getDetailTaskId: vi.fn().mockReturnValue(1),
      getDetailActiveTab: vi.fn().mockReturnValue('details'),
      setActiveCard: vi.fn(),
    });

    global.fetch = vi.fn().mockImplementation((url: string) => {
      if (String(url).includes('/api/tasks/1')) {
        return Promise.resolve({ ok: true, json: vi.fn().mockResolvedValue({ id: 1 }) });
      }
      return Promise.resolve({
        ok: true,
        json: vi.fn().mockResolvedValue({
          columns: [
            {
              status: 'backlog',
              html: '<div class="card" data-id="1" data-status="backlog" data-updated-at="2026-01-01T00:00:00.000Z" data-tag-ids="5"></div>',
              count: 1,
            },
          ],
        }),
      });
    });

    await refreshBoardCards();

    expect(renderDetailPanel).toHaveBeenCalledWith(expect.objectContaining({ id: 1 }));
  });

  it('refreshes open detail panel when only the displayed task card blocked-by relation changes (updated-at unchanged)', async () => {
    document.getElementById('col-backlog')!.innerHTML =
      '<div class="card" data-id="1" data-status="backlog" data-updated-at="2026-01-01T00:00:00.000Z"></div>';

    const renderDetailPanel = vi.fn();
    registerDetailPanelCallbacks({
      openTaskDetail: vi.fn(),
      renderDetailPanel,
      showUpdateWarning: vi.fn(),
      getDetailTaskId: vi.fn().mockReturnValue(1),
      getDetailActiveTab: vi.fn().mockReturnValue('details'),
      setActiveCard: vi.fn(),
    });

    global.fetch = vi.fn().mockImplementation((url: string) => {
      if (String(url).includes('/api/tasks/1')) {
        return Promise.resolve({ ok: true, json: vi.fn().mockResolvedValue({ id: 1 }) });
      }
      return Promise.resolve({
        ok: true,
        json: vi.fn().mockResolvedValue({
          columns: [
            {
              status: 'backlog',
              html: '<div class="card" data-id="1" data-status="backlog" data-updated-at="2026-01-01T00:00:00.000Z" data-blocked-by="2"></div>',
              count: 1,
            },
          ],
        }),
      });
    });

    await refreshBoardCards();

    expect(renderDetailPanel).toHaveBeenCalledWith(expect.objectContaining({ id: 1 }));
  });

  it('refreshes open detail panel when only the displayed task card blocking relation changes (updated-at unchanged)', async () => {
    document.getElementById('col-backlog')!.innerHTML =
      '<div class="card" data-id="1" data-status="backlog" data-updated-at="2026-01-01T00:00:00.000Z"></div>';

    const renderDetailPanel = vi.fn();
    registerDetailPanelCallbacks({
      openTaskDetail: vi.fn(),
      renderDetailPanel,
      showUpdateWarning: vi.fn(),
      getDetailTaskId: vi.fn().mockReturnValue(1),
      getDetailActiveTab: vi.fn().mockReturnValue('details'),
      setActiveCard: vi.fn(),
    });

    global.fetch = vi.fn().mockImplementation((url: string) => {
      if (String(url).includes('/api/tasks/1')) {
        return Promise.resolve({ ok: true, json: vi.fn().mockResolvedValue({ id: 1 }) });
      }
      return Promise.resolve({
        ok: true,
        json: vi.fn().mockResolvedValue({
          columns: [
            {
              status: 'backlog',
              html: '<div class="card" data-id="1" data-status="backlog" data-updated-at="2026-01-01T00:00:00.000Z" data-blocking="3"></div>',
              count: 1,
            },
          ],
        }),
      });
    });

    await refreshBoardCards();

    expect(renderDetailPanel).toHaveBeenCalledWith(expect.objectContaining({ id: 1 }));
  });

  it('refreshes open detail panel when the displayed task card is not present on the board at all (e.g. filtered out)', async () => {
    // No card for task 1 exists before or after — we cannot determine whether it changed,
    // so the panel must still refresh rather than silently going stale forever.
    const renderDetailPanel = vi.fn();
    registerDetailPanelCallbacks({
      openTaskDetail: vi.fn(),
      renderDetailPanel,
      showUpdateWarning: vi.fn(),
      getDetailTaskId: vi.fn().mockReturnValue(1),
      getDetailActiveTab: vi.fn().mockReturnValue('details'),
      setActiveCard: vi.fn(),
    });

    global.fetch = vi.fn().mockImplementation((url: string) => {
      if (String(url).includes('/api/tasks/1')) {
        return Promise.resolve({ ok: true, json: vi.fn().mockResolvedValue({ id: 1 }) });
      }
      return Promise.resolve({
        ok: true,
        json: vi.fn().mockResolvedValue({ columns: [{ status: 'backlog', html: '', count: 0 }] }),
      });
    });

    await refreshBoardCards();

    expect(renderDetailPanel).toHaveBeenCalledWith(expect.objectContaining({ id: 1 }));
  });

  it('refreshes open detail panel when the displayed task card itself changes', async () => {
    document.getElementById('col-backlog')!.innerHTML =
      '<div class="card" data-id="1" data-status="backlog" data-updated-at="2026-01-01T00:00:00.000Z"></div>';

    const renderDetailPanel = vi.fn();
    registerDetailPanelCallbacks({
      openTaskDetail: vi.fn(),
      renderDetailPanel,
      showUpdateWarning: vi.fn(),
      getDetailTaskId: vi.fn().mockReturnValue(1),
      getDetailActiveTab: vi.fn().mockReturnValue('details'),
      setActiveCard: vi.fn(),
    });

    global.fetch = vi.fn().mockImplementation((url: string) => {
      if (String(url).includes('/api/tasks/1')) {
        return Promise.resolve({
          ok: true,
          json: vi.fn().mockResolvedValue({ id: 1, title: 'Updated Title' }),
        });
      }
      return Promise.resolve({
        ok: true,
        json: vi.fn().mockResolvedValue({
          columns: [
            {
              status: 'backlog',
              html: '<div class="card" data-id="1" data-status="backlog" data-updated-at="2026-01-02T00:00:00.000Z"></div>',
              count: 1,
            },
          ],
        }),
      });
    });

    await refreshBoardCards();

    expect(renderDetailPanel).toHaveBeenCalledWith(expect.objectContaining({ id: 1 }));
  });

  it('refreshes open detail panel when the displayed task card disappears from the board', async () => {
    document.getElementById('col-backlog')!.innerHTML =
      '<div class="card" data-id="1" data-status="backlog" data-updated-at="2026-01-01T00:00:00.000Z"></div>';

    const renderDetailPanel = vi.fn();
    registerDetailPanelCallbacks({
      openTaskDetail: vi.fn(),
      renderDetailPanel,
      showUpdateWarning: vi.fn(),
      getDetailTaskId: vi.fn().mockReturnValue(1),
      getDetailActiveTab: vi.fn().mockReturnValue('details'),
      setActiveCard: vi.fn(),
    });

    global.fetch = vi.fn().mockImplementation((url: string) => {
      if (String(url).includes('/api/tasks/1')) {
        return Promise.resolve({
          ok: true,
          json: vi.fn().mockResolvedValue({ id: 1, status: 'done' }),
        });
      }
      return Promise.resolve({
        ok: true,
        json: vi.fn().mockResolvedValue({
          columns: [{ status: 'backlog', html: '', count: 0 }],
        }),
      });
    });

    await refreshBoardCards();

    expect(renderDetailPanel).toHaveBeenCalled();
  });

  it('shows update warning when focus is on a markdown editor button during task update', async () => {
    document.getElementById('col-backlog')!.innerHTML =
      '<div class="card" data-id="1" data-status="backlog" data-updated-at="2026-01-01T00:00:00.000Z"></div>';

    const editorDiv = document.createElement('div');
    editorDiv.className = 'markdown-editor';
    const toolbarBtn = document.createElement('button');
    toolbarBtn.className = 'markdown-toolbar-btn';
    editorDiv.appendChild(toolbarBtn);
    document.body.appendChild(editorDiv);
    toolbarBtn.focus();

    const showUpdateWarning = vi.fn();
    const renderDetailPanel = vi.fn();
    registerDetailPanelCallbacks({
      openTaskDetail: vi.fn(),
      renderDetailPanel,
      showUpdateWarning,
      getDetailTaskId: vi.fn().mockReturnValue(1),
      getDetailActiveTab: vi.fn().mockReturnValue('details'),
      setActiveCard: vi.fn(),
    });

    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: vi.fn().mockResolvedValue({
        columns: [
          {
            status: 'backlog',
            html: '<div class="card" data-id="1" data-status="backlog" data-updated-at="2026-01-02T00:00:00.000Z"></div>',
            count: 1,
          },
        ],
      }),
    });

    await refreshBoardCards();

    expect(showUpdateWarning).toHaveBeenCalled();
    expect(renderDetailPanel).not.toHaveBeenCalled();
  });

  it('shows update warning when detail panel has unsaved changes via isDetailDirty', async () => {
    document.getElementById('col-backlog')!.innerHTML =
      '<div class="card" data-id="1" data-status="backlog" data-updated-at="2026-01-01T00:00:00.000Z"></div>';

    const showUpdateWarning = vi.fn();
    const renderDetailPanel = vi.fn();
    registerDetailPanelCallbacks({
      openTaskDetail: vi.fn(),
      renderDetailPanel,
      showUpdateWarning,
      getDetailTaskId: vi.fn().mockReturnValue(1),
      getDetailActiveTab: vi.fn().mockReturnValue('details'),
      setActiveCard: vi.fn(),
      isDetailDirty: () => true,
    });

    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: vi.fn().mockResolvedValue({
        columns: [
          {
            status: 'backlog',
            html: '<div class="card" data-id="1" data-status="backlog" data-updated-at="2026-01-02T00:00:00.000Z"></div>',
            count: 1,
          },
        ],
      }),
    });

    await refreshBoardCards();

    expect(showUpdateWarning).toHaveBeenCalled();
    expect(renderDetailPanel).not.toHaveBeenCalled();
  });
});

describe('registerDetailPanelCallbacks', () => {
  it('registers callbacks without throwing', () => {
    expect(() =>
      registerDetailPanelCallbacks({
        openTaskDetail: vi.fn(),
        renderDetailPanel: vi.fn(),
        showUpdateWarning: vi.fn(),
        getDetailTaskId: vi.fn().mockReturnValue(null),
        getDetailActiveTab: vi.fn().mockReturnValue('details'),
        setActiveCard: vi.fn(),
      })
    ).not.toThrow();
  });
});

describe('applyIncrementalCardUpdate', () => {
  function makeBody(): HTMLElement {
    const body = document.createElement('div');
    body.className = 'column-body';
    document.body.appendChild(body);
    return body;
  }

  function makeCardHtml(id: string, title: string, updatedAt = '2026-01-01T00:00:00.000Z'): string {
    return `<div class="card" data-id="${id}" data-status="backlog" data-updated-at="${updatedAt}"><div class="card-title">${title}</div></div>`;
  }

  function makeCardHtmlWithDeps(
    id: string,
    title: string,
    updatedAt = '2026-01-01T00:00:00.000Z',
    blockedBy: number[] = [],
    blocking: number[] = []
  ): string {
    const dataBlockedBy = blockedBy.length > 0 ? ` data-blocked-by="${blockedBy.join(',')}"` : '';
    const dataBlocking = blocking.length > 0 ? ` data-blocking="${blocking.join(',')}"` : '';
    return `<div class="card" data-id="${id}" data-status="backlog" data-updated-at="${updatedAt}"${dataBlockedBy}${dataBlocking}><div class="card-title">${title}</div></div>`;
  }

  it('inserts cards into an empty column body', () => {
    const body = makeBody();
    applyIncrementalCardUpdate(body, makeCardHtml('1', 'Task One'));
    expect(body.querySelectorAll('.card')).toHaveLength(1);
    expect(body.querySelector('[data-id="1"]')?.querySelector('.card-title')?.textContent).toBe('Task One');
  });

  it('does not replace existing card DOM element when content is unchanged', () => {
    const body = makeBody();
    applyIncrementalCardUpdate(body, makeCardHtml('1', 'Task One'));
    const originalCard = body.querySelector('[data-id="1"]') as HTMLElement;

    // Apply same HTML again — existing node should be reused
    applyIncrementalCardUpdate(body, makeCardHtml('1', 'Task One'));
    const afterCard = body.querySelector('[data-id="1"]') as HTMLElement;
    expect(afterCard).toBe(originalCard);
  });

  it('replaces existing card DOM element when updated-at changes', () => {
    const body = makeBody();
    applyIncrementalCardUpdate(body, makeCardHtml('1', 'Task One', '2026-01-01T00:00:00.000Z'));
    const originalCard = body.querySelector('[data-id="1"]') as HTMLElement;

    // Apply with new updated-at — node should be replaced
    applyIncrementalCardUpdate(body, makeCardHtml('1', 'Task One Updated', '2026-01-02T00:00:00.000Z'));
    const afterCard = body.querySelector('[data-id="1"]') as HTMLElement;
    expect(afterCard).not.toBe(originalCard);
    expect(afterCard?.querySelector('.card-title')?.textContent).toBe('Task One Updated');
  });

  it('replaces the card when only data-children changes (child status changed, parent updated-at unchanged)', () => {
    const body = makeBody();
    const withChildren = (progress: string) =>
      `<div class="card" data-id="1" data-status="backlog" data-updated-at="t" data-children="${progress}"><div class="card-title">P</div></div>`;
    applyIncrementalCardUpdate(body, withChildren('1/2'));
    const original = body.querySelector('[data-id="1"]') as HTMLElement;
    applyIncrementalCardUpdate(body, withChildren('2/2'));
    expect(body.querySelector('[data-id="1"]')).not.toBe(original);
    expect((body.querySelector('[data-id="1"]') as HTMLElement).dataset.children).toBe('2/2');
  });

  it('removes cards that are no longer present in new HTML', () => {
    const body = makeBody();
    const html = makeCardHtml('1', 'Task One') + makeCardHtml('2', 'Task Two');
    applyIncrementalCardUpdate(body, html);
    expect(body.querySelectorAll('.card')).toHaveLength(2);

    // Apply with only card 1 — card 2 should be removed
    applyIncrementalCardUpdate(body, makeCardHtml('1', 'Task One'));
    expect(body.querySelectorAll('.card')).toHaveLength(1);
    expect(body.querySelector('[data-id="2"]')).toBeNull();
  });

  it('adds new cards that appear in new HTML', () => {
    const body = makeBody();
    applyIncrementalCardUpdate(body, makeCardHtml('1', 'Task One'));
    expect(body.querySelectorAll('.card')).toHaveLength(1);

    // Apply with two cards — card 2 should be added
    const html = makeCardHtml('1', 'Task One') + makeCardHtml('2', 'Task Two');
    applyIncrementalCardUpdate(body, html);
    expect(body.querySelectorAll('.card')).toHaveLength(2);
    expect(body.querySelector('[data-id="2"]')).not.toBeNull();
  });

  it('reorders cards to match the new order without replacing unchanged elements', () => {
    const body = makeBody();
    const html = makeCardHtml('1', 'First') + makeCardHtml('2', 'Second');
    applyIncrementalCardUpdate(body, html);
    const card1Before = body.querySelector('[data-id="1"]') as HTMLElement;
    const card2Before = body.querySelector('[data-id="2"]') as HTMLElement;

    // Reverse order — no updated-at change, so elements should be reused but reordered
    const reversedHtml = makeCardHtml('2', 'Second') + makeCardHtml('1', 'First');
    applyIncrementalCardUpdate(body, reversedHtml);

    const cards = body.querySelectorAll('.card');
    expect(cards[0]).toBe(card2Before);
    expect(cards[1]).toBe(card1Before);
  });

  it('clears all cards when new HTML is empty', () => {
    const body = makeBody();
    applyIncrementalCardUpdate(body, makeCardHtml('1', 'Task One') + makeCardHtml('2', 'Task Two'));
    expect(body.querySelectorAll('.card')).toHaveLength(2);

    applyIncrementalCardUpdate(body, '');
    expect(body.querySelectorAll('.card')).toHaveLength(0);
  });

  it('handles cards without data-id by inserting them as new elements', () => {
    const body = makeBody();
    const noIdHtml = `<div class="card" data-status="backlog"><div class="card-title">No ID</div></div>`;
    applyIncrementalCardUpdate(body, noIdHtml);
    expect(body.querySelectorAll('.card')).toHaveLength(1);
  });

  it('preserves existing unchanged cards across multiple rapid updates (no flicker)', () => {
    const body = makeBody();
    const initialHtml = makeCardHtml('1', 'Card 1') + makeCardHtml('2', 'Card 2') + makeCardHtml('3', 'Card 3');
    applyIncrementalCardUpdate(body, initialHtml);

    const card1 = body.querySelector('[data-id="1"]') as HTMLElement;
    const card2 = body.querySelector('[data-id="2"]') as HTMLElement;
    const card3 = body.querySelector('[data-id="3"]') as HTMLElement;

    // Simulate rapid re-polls with no data changes
    applyIncrementalCardUpdate(body, initialHtml);
    applyIncrementalCardUpdate(body, initialHtml);
    applyIncrementalCardUpdate(body, initialHtml);

    // All DOM elements must be the same references (no re-creation = no flicker)
    expect(body.querySelector('[data-id="1"]')).toBe(card1);
    expect(body.querySelector('[data-id="2"]')).toBe(card2);
    expect(body.querySelector('[data-id="3"]')).toBe(card3);
  });

  it('replaces card when blocked-by dependency is added (updated-at unchanged)', () => {
    const body = makeBody();
    // Initial card with no dependencies
    applyIncrementalCardUpdate(body, makeCardHtmlWithDeps('1', 'Task One', '2026-01-01T00:00:00.000Z'));
    const originalCard = body.querySelector('[data-id="1"]') as HTMLElement;
    expect(originalCard.dataset.blockedBy).toBeUndefined();

    // Same updated-at but now has a blocked-by dependency
    applyIncrementalCardUpdate(body, makeCardHtmlWithDeps('1', 'Task One', '2026-01-01T00:00:00.000Z', [2]));
    const afterCard = body.querySelector('[data-id="1"]') as HTMLElement;
    expect(afterCard).not.toBe(originalCard);
    expect(afterCard.dataset.blockedBy).toBe('2');
  });

  it('replaces card when blocking dependency is added (updated-at unchanged)', () => {
    const body = makeBody();
    applyIncrementalCardUpdate(body, makeCardHtmlWithDeps('1', 'Task One', '2026-01-01T00:00:00.000Z'));
    const originalCard = body.querySelector('[data-id="1"]') as HTMLElement;
    expect(originalCard.dataset.blocking).toBeUndefined();

    // Same updated-at but now has a blocking dependency
    applyIncrementalCardUpdate(body, makeCardHtmlWithDeps('1', 'Task One', '2026-01-01T00:00:00.000Z', [], [3]));
    const afterCard = body.querySelector('[data-id="1"]') as HTMLElement;
    expect(afterCard).not.toBe(originalCard);
    expect(afterCard.dataset.blocking).toBe('3');
  });

  it('replaces card when blocked-by dependency is removed (updated-at unchanged)', () => {
    const body = makeBody();
    applyIncrementalCardUpdate(body, makeCardHtmlWithDeps('1', 'Task One', '2026-01-01T00:00:00.000Z', [2]));
    const originalCard = body.querySelector('[data-id="1"]') as HTMLElement;
    expect(originalCard.dataset.blockedBy).toBe('2');

    // Same updated-at but dependency is removed
    applyIncrementalCardUpdate(body, makeCardHtmlWithDeps('1', 'Task One', '2026-01-01T00:00:00.000Z'));
    const afterCard = body.querySelector('[data-id="1"]') as HTMLElement;
    expect(afterCard).not.toBe(originalCard);
    expect(afterCard.dataset.blockedBy).toBeUndefined();
  });

  it('does not replace card when dependencies are unchanged (no flicker)', () => {
    const body = makeBody();
    const html = makeCardHtmlWithDeps('1', 'Task One', '2026-01-01T00:00:00.000Z', [2], [3]);
    applyIncrementalCardUpdate(body, html);
    const originalCard = body.querySelector('[data-id="1"]') as HTMLElement;

    // Same deps — card should be reused
    applyIncrementalCardUpdate(body, html);
    const afterCard = body.querySelector('[data-id="1"]') as HTMLElement;
    expect(afterCard).toBe(originalCard);
  });

  function makeCardHtmlWithTags(
    id: string,
    title: string,
    updatedAt = '2026-01-01T00:00:00.000Z',
    tagIds: number[] = []
  ): string {
    const dataTagIds = tagIds.length > 0 ? ` data-tag-ids="${tagIds.join(',')}"` : '';
    return `<div class="card" data-id="${id}" data-status="backlog" data-updated-at="${updatedAt}"${dataTagIds}><div class="card-title">${title}</div></div>`;
  }

  it('replaces card when tag is added (updated-at unchanged)', () => {
    const body = makeBody();
    applyIncrementalCardUpdate(body, makeCardHtmlWithTags('1', 'Task One', '2026-01-01T00:00:00.000Z'));
    const originalCard = body.querySelector('[data-id="1"]') as HTMLElement;
    expect(originalCard.dataset.tagIds).toBeUndefined();

    applyIncrementalCardUpdate(body, makeCardHtmlWithTags('1', 'Task One', '2026-01-01T00:00:00.000Z', [5]));
    const afterCard = body.querySelector('[data-id="1"]') as HTMLElement;
    expect(afterCard).not.toBe(originalCard);
    expect(afterCard.dataset.tagIds).toBe('5');
  });

  it('replaces card when tag is removed (updated-at unchanged)', () => {
    const body = makeBody();
    applyIncrementalCardUpdate(body, makeCardHtmlWithTags('1', 'Task One', '2026-01-01T00:00:00.000Z', [5]));
    const originalCard = body.querySelector('[data-id="1"]') as HTMLElement;
    expect(originalCard.dataset.tagIds).toBe('5');

    applyIncrementalCardUpdate(body, makeCardHtmlWithTags('1', 'Task One', '2026-01-01T00:00:00.000Z'));
    const afterCard = body.querySelector('[data-id="1"]') as HTMLElement;
    expect(afterCard).not.toBe(originalCard);
    expect(afterCard.dataset.tagIds).toBeUndefined();
  });

  it('does not replace card when tags are unchanged (no flicker)', () => {
    const body = makeBody();
    const html = makeCardHtmlWithTags('1', 'Task One', '2026-01-01T00:00:00.000Z', [3, 7]);
    applyIncrementalCardUpdate(body, html);
    const originalCard = body.querySelector('[data-id="1"]') as HTMLElement;

    applyIncrementalCardUpdate(body, html);
    const afterCard = body.querySelector('[data-id="1"]') as HTMLElement;
    expect(afterCard).toBe(originalCard);
  });
});

describe('initBoardPolling (SSE connection)', () => {
  function mockFetchCards(): ReturnType<typeof vi.fn> {
    return vi.fn().mockResolvedValue({
      ok: true,
      json: vi.fn().mockResolvedValue({ columns: [] }),
    });
  }

  it('registers a board-update listener via addBoardStreamListener', () => {
    const spy = vi.spyOn(boardStream, 'addBoardStreamListener').mockReturnValue(() => {});
    const stop = initBoardPolling();
    expect(spy).toHaveBeenCalledWith('board-update', expect.any(Function));
    stop();
    spy.mockRestore();
  });

  it('calls refreshBoardCards when board-update listener is invoked', async () => {
    global.fetch = mockFetchCards();
    let capturedFn: ((data: unknown) => void) | null = null;
    vi.spyOn(boardStream, 'addBoardStreamListener').mockImplementation((type, fn) => {
      if (type === 'board-update') capturedFn = fn;
      return () => {};
    });
    const stop = initBoardPolling();
    capturedFn?.({ updatedAt: '2026-01-01T00:00:00.000Z' });
    await vi.waitFor(() =>
      expect(global.fetch).toHaveBeenCalledWith('/api/board/cards', {
        signal: expect.any(AbortSignal),
        cache: 'no-store',
      })
    );
    stop();
    vi.restoreAllMocks();
  });
});
