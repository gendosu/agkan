// Detail panel event wiring and state management

import type { TaskDetail } from './types';
import { relativeTime, showToast } from './utils';
import { loadAllTags, renderTagsSection, registerGetDetailTaskId } from './tags';
import { refreshBoardCards, registerDetailPanelCallbacks, suppressDetailRefreshForTask } from './boardPolling';
import {
  fetchComments,
  patchComment,
  deleteCommentRequest,
  postComment,
  fetchTaskDetail,
  patchTask,
  fetchPanelWidthFromConfig,
  savePanelWidthToConfig,
  fetchRunLogs,
  subscribeRunLogs,
  PANEL_MIN_WIDTH,
  PANEL_MAX_WIDTH,
  ApiError,
  type TaskPatchFields,
} from './detailPanelApi';
import { setRunLogsActive } from './connectionStatus';
import {
  renderCommentItemHtml,
  renderAddCommentFormHtml,
  renderDetailPanelHtml,
  renderRunLogsHtml,
  buildDetailPanelHtml,
  autoResizeTextarea,
} from './detailPanelHtml';
import { fitTerminal, stopTerminal, getCurrentTerminalTaskId, attachTerminalToTab } from './claudeTerminalModal';
import { getRunningTaskIds } from './claudeButton';
import { initBranchSelector, type BranchSelector } from './branchSelector';
import { wireModelEffortSync } from './modelOptions';
import { createMarkdownEditor, type MarkdownEditorInstance } from './markdownEditor';
import { clearUrlIfPointsTo, syncUrlToTask } from './taskUrl';

// State
let detailTaskId: number | null = null;
let lastTab = 'details';
let runLogEventSource: EventSource | null = null;
let currentFetchController: AbortController | null = null;
let runLogLoadSeq = 0;
let runLogsLoadedTaskId: number | null = null;
let detailPanelRevision = 0;
let detailFormEditRevision = 0;
let renderedFormEditRevision = 0;
let detailMarkdownEditor: MarkdownEditorInstance | null = null;

// Branch selector instance, re-created on every renderDetailPanel call since
// the branch input/dropdown elements are rebuilt with the panel HTML.
let branchSelector: BranchSelector | null = null;

// Model/effort values as loaded from the server, captured on each renderDetailPanel
// call. collectEditedTaskFields diffs against this so a save only sends the
// planning/run keys that actually changed — resolveOverridePair/validateOverrideBody
// (src/board/routes/taskRoutes.ts) treat an untouched key as "leave the stored
// value alone", but treat a *present* key (even with the same value) as "touched"
// and re-validate the whole pair, so a stale (not-in-catalog) value must stay
// absent from the PATCH body unless the user actually changed it.
let loadedModelEffort = {
  model_planning: '',
  model_run: '',
  effort_planning: '',
  effort_run: '',
};

interface PendingAutosave {
  fields: TaskPatchFields;
  revision: number;
}

interface AutosaveState {
  pending: PendingAutosave | null;
  failed: PendingAutosave | null;
  running: boolean;
  idleWaiters: Array<() => void>;
}

const autosaveStates = new Map<number, AutosaveState>();
const taskWriteTails = new Map<number, Promise<void>>();

function mergePatchFields(base: TaskPatchFields, incoming: TaskPatchFields): TaskPatchFields {
  const merged = { ...base, ...incoming };
  if (base.models || incoming.models) merged.models = { ...base.models, ...incoming.models };
  if (base.efforts || incoming.efforts) merged.efforts = { ...base.efforts, ...incoming.efforts };
  return merged;
}

function runSerializedTaskWrite<T>(taskId: number, write: () => Promise<T>): Promise<T> {
  const previous = taskWriteTails.get(taskId) ?? Promise.resolve();
  const result = previous.catch(() => undefined).then(write);
  taskWriteTails.set(
    taskId,
    result.then(
      () => undefined,
      () => undefined
    )
  );
  return result;
}

function updateLoadedOverrides(fields: TaskPatchFields): void {
  (['planning', 'run'] as const).forEach((kind) => {
    if (fields.models && kind in fields.models) {
      loadedModelEffort[`model_${kind}`] = fields.models[kind] ?? '';
    }
    if (fields.efforts && kind in fields.efforts) {
      loadedModelEffort[`effort_${kind}`] = fields.efforts[kind] ?? '';
    }
  });
}

function updateDetailFooterTimestamp(data: TaskDetail): void {
  const timestamp = document.querySelector<HTMLElement>('.detail-footer-timestamp');
  if (!timestamp) return;
  timestamp.innerHTML =
    'created ' + relativeTime(data.task.created_at) + ' &middot; updated ' + relativeTime(data.task.updated_at);
}

function autosaveErrorMessage(err: unknown): string {
  return err instanceof ApiError ? err.message : 'Failed to update task';
}

function isCurrentPanelWrite(taskId: number, revision: number): boolean {
  return detailTaskId === taskId && detailPanelRevision === revision;
}

function rememberFailedAutosave(state: AutosaveState, current: PendingAutosave): void {
  const pendingAfterFailure = state.pending as PendingAutosave | null;
  if (pendingAfterFailure?.revision === current.revision) {
    pendingAfterFailure.fields = mergePatchFields(current.fields, pendingAfterFailure.fields);
    return;
  }
  state.failed = {
    fields: mergePatchFields(state.failed?.fields ?? {}, current.fields),
    revision: current.revision,
  };
}

async function performAutosave(taskId: number, state: AutosaveState, current: PendingAutosave): Promise<void> {
  suppressDetailRefreshForTask(taskId);
  try {
    const data = await runSerializedTaskWrite(taskId, () => patchTask(taskId, current.fields));
    if (isCurrentPanelWrite(taskId, current.revision)) {
      updateLoadedOverrides(current.fields);
      updateDetailFooterTimestamp(data);
    }
    suppressDetailRefreshForTask(taskId);
    await refreshBoardCards({ suppressDetailRefresh: true });
  } catch (err) {
    if (!isCurrentPanelWrite(taskId, current.revision)) return;
    rememberFailedAutosave(state, current);
    showToast(autosaveErrorMessage(err));
  }
}

async function drainAutosaves(taskId: number, state: AutosaveState): Promise<void> {
  try {
    while (state.pending) {
      const current = state.pending;
      state.pending = null;
      await performAutosave(taskId, state, current);
    }
  } finally {
    state.running = false;
    state.idleWaiters.splice(0).forEach((resolve) => resolve());
  }
}

function enqueueAutosave(taskId: number, revision: number, fields: TaskPatchFields): void {
  let state = autosaveStates.get(taskId);
  if (!state) {
    state = { pending: null, failed: null, running: false, idleWaiters: [] };
    autosaveStates.set(taskId, state);
  }
  const retryFields = state.failed?.revision === revision ? state.failed.fields : {};
  state.failed = null;
  const nextFields = mergePatchFields(retryFields, fields);
  state.pending = {
    fields: state.pending?.revision === revision ? mergePatchFields(state.pending.fields, nextFields) : nextFields,
    revision,
  };
  if (!state.running) {
    state.running = true;
    void drainAutosaves(taskId, state);
  }
}

function waitForAutosaves(taskId: number): Promise<void> {
  const state = autosaveStates.get(taskId);
  if (!state || (!state.running && !state.pending)) return Promise.resolve();
  return new Promise((resolve) => state.idleWaiters.push(resolve));
}

function closeRunLogStream(): void {
  if (runLogEventSource !== null) {
    runLogEventSource.close();
    runLogEventSource = null;
    setRunLogsActive(false);
  }
}

// Exported getter for other modules to access the current task ID
export function getDetailTaskId(): number | null {
  return detailTaskId;
}

export function getDetailActiveTab(): string {
  return lastTab;
}

export function setActiveCard(taskId: number | null): void {
  document.querySelectorAll<HTMLElement>('.card.active').forEach((card) => {
    card.classList.remove('active');
  });
  if (taskId !== null) {
    const card = document.querySelector<HTMLElement>('.card[data-id="' + taskId + '"]');
    if (card) card.classList.add('active');
  }
}

export function closeDetailPanel(): void {
  currentFetchController?.abort();
  currentFetchController = null;
  branchSelector?.flush();
  detailPanelRevision++;
  closeRunLogStream();
  runLogsLoadedTaskId = null;
  const runLogsPane = document.getElementById('detail-tab-content-run-logs');
  if (runLogsPane) {
    delete runLogsPane.dataset.runLogsTaskId;
    delete runLogsPane.dataset.runLogsSignature;
  }
  const detailPanel = document.getElementById('detail-panel') as HTMLElement;
  detailPanel.classList.remove('open');
  detailPanel.style.width = '';
  setActiveCard(null);
  detailTaskId = null;
  branchSelector = null;
  syncUrlToTask(null);
}

export function switchTab(tabName: string): void {
  const activeTabBtn = document.querySelector<HTMLElement>('.detail-tab.active');
  const currentTab = activeTabBtn?.dataset.tab ?? null;
  const isSameTab = currentTab === tabName;

  if (tabName !== 'run-logs') {
    closeRunLogStream();
  }
  lastTab = tabName;
  if (!isSameTab) {
    document.querySelectorAll('.detail-tab').forEach((btn) => {
      (btn as HTMLElement).classList.toggle('active', (btn as HTMLElement).dataset.tab === tabName);
    });
    document.querySelectorAll('.detail-tab-content').forEach((el) => {
      (el as HTMLElement).classList.toggle('active', (el as HTMLElement).id === 'detail-tab-content-' + tabName);
    });
  }
  const footer = document.getElementById('detail-panel-footer');
  if (footer) footer.style.display = tabName === 'details' ? '' : 'none';
  if (tabName === 'details') {
    const textarea = document.getElementById('detail-edit-body') as HTMLTextAreaElement;
    if (textarea) {
      requestAnimationFrame(() => autoResizeTextarea(textarea));
    }
  }
  if (tabName === 'run-logs' && detailTaskId !== null && (!isSameTab || runLogsLoadedTaskId !== detailTaskId)) {
    loadRunLogs(detailTaskId);
  }
  if (tabName === 'terminal') {
    updateTerminalTabUi();
    // Refit only when the terminal pane currently hosts the active xterm.js
    // instance for this task — otherwise the placeholder is showing.
    if (detailTaskId !== null && getCurrentTerminalTaskId() === detailTaskId) {
      requestAnimationFrame(() => {
        fitTerminal();
      });
    }
  }
}

/**
 * Refresh the Terminal tab UI to reflect whether the current detail task is
 * actively running. Shows/hides the Stop button and placeholder text.
 */
export function updateTerminalTabUi(): void {
  const placeholder = document.getElementById('detail-terminal-placeholder');
  const stopBtn = document.getElementById('detail-terminal-stop-btn') as HTMLButtonElement | null;
  if (!placeholder || !stopBtn) return;

  const taskId = detailTaskId;
  const isRunning = taskId !== null && getRunningTaskIds().has(taskId);
  const hasTerminalForThisTask = taskId !== null && getCurrentTerminalTaskId() === taskId;

  // Auto-reconnect after browser reload: if the terminal tab is visible,
  // the task is running, and no terminal is attached yet, connect automatically.
  if (isRunning && !hasTerminalForThisTask && taskId !== null && lastTab === 'terminal') {
    const host = document.getElementById('detail-terminal-host');
    if (host) {
      attachTerminalToTab(taskId, host);
    }
  }

  // Placeholder visible only when there is no xterm.js attached for this task.
  placeholder.style.display = taskId !== null && getCurrentTerminalTaskId() === taskId ? 'none' : '';

  if (isRunning) {
    stopBtn.style.display = '';
    stopBtn.disabled = false;
    stopBtn.textContent = 'Stop';
  } else {
    stopBtn.style.display = 'none';
  }
}

async function loadComments(taskId: number): Promise<void> {
  const pane = document.getElementById('detail-tab-content-comments');
  if (!pane) return;
  try {
    const comments = await fetchComments(taskId);
    if (detailTaskId !== taskId) return;
    const tabBtn = document.getElementById('detail-tab-comments');
    if (tabBtn) tabBtn.textContent = 'Comments (' + comments.length + ')';
    renderComments(taskId, comments);
  } catch (err) {
    console.error('[agkan] loadComments failed for task', taskId, err);
    if (detailTaskId !== taskId) return;
    if (pane) pane.innerHTML = '<div style="padding:20px;font-size:12px;color:#94a3b8;">Failed to load comments</div>';
  }
}

function renderComments(
  taskId: number,
  comments: Array<{
    id: number;
    content: string;
    author?: string | null;
    created_at?: string;
  }>
): void {
  const pane = document.getElementById('detail-tab-content-comments');
  if (!pane) return;
  pane.style.padding = '16px 20px';

  let html = '';
  comments.forEach((comment) => {
    html += renderCommentItemHtml(comment, taskId);
  });
  html += renderAddCommentFormHtml(taskId);

  pane.innerHTML = html;

  // Attach event delegation listener once per pane instance.
  // Remove any previously attached listener before re-adding to avoid duplicates.
  const paneEl = pane as HTMLElement & { _commentActionHandler?: (e: MouseEvent) => void };
  if (paneEl._commentActionHandler) {
    paneEl.removeEventListener('click', paneEl._commentActionHandler);
  }
  paneEl._commentActionHandler = handleCommentAction;
  paneEl.addEventListener('click', paneEl._commentActionHandler);
}

// Comment action handlers (encapsulated, not exposed globally)

function openAddCommentForm(): void {
  const trigger = document.getElementById('add-comment-trigger');
  const form = document.getElementById('add-comment-form');
  if (trigger) trigger.style.display = 'none';
  if (form) {
    form.classList.add('open');
    (form.querySelector('textarea') as HTMLTextAreaElement).focus();
  }
}

function closeAddCommentForm(): void {
  const trigger = document.getElementById('add-comment-trigger');
  const form = document.getElementById('add-comment-form');
  if (trigger) trigger.style.display = '';
  if (form) {
    form.classList.remove('open');
    (form.querySelector('textarea') as HTMLTextAreaElement).value = '';
  }
}

function startCommentEdit(commentId: number): void {
  const contentEl = document.getElementById('comment-content-' + commentId);
  const editWrapper = document.getElementById('comment-edit-' + commentId);
  if (contentEl) contentEl.style.display = 'none';
  if (editWrapper) editWrapper.style.display = 'block';
  const area = document.getElementById('comment-edit-area-' + commentId) as HTMLTextAreaElement;
  if (area) area.focus();
}

function cancelCommentEdit(commentId: number): void {
  const contentEl = document.getElementById('comment-content-' + commentId);
  const editWrapper = document.getElementById('comment-edit-' + commentId);
  if (contentEl) contentEl.style.display = '';
  if (editWrapper) editWrapper.style.display = 'none';
}

async function saveCommentEdit(commentId: number, taskId: number): Promise<void> {
  const area = document.getElementById('comment-edit-area-' + commentId) as HTMLTextAreaElement;
  if (!area) return;
  const content = area.value.trim();
  if (!content) {
    area.focus();
    return;
  }
  try {
    await patchComment(commentId, content);
    await loadComments(taskId);
  } catch {
    showToast('Failed to update comment');
  }
}

async function deleteComment(commentId: number, taskId: number): Promise<void> {
  if (!confirm('Delete this comment?')) return;
  try {
    await deleteCommentRequest(commentId);
    await loadComments(taskId);
  } catch {
    showToast('Failed to delete comment');
  }
}

async function submitComment(taskId: number): Promise<void> {
  const textarea = document.getElementById('add-comment-text') as HTMLTextAreaElement;
  if (!textarea) return;
  const content = textarea.value.trim();
  if (!content) {
    textarea.focus();
    return;
  }
  try {
    await postComment(taskId, content);
    await loadComments(taskId);
  } catch {
    showToast('Failed to add comment');
  }
}

function dispatchCommentAction(action: string, commentId: number, taskId: number): void {
  switch (action) {
    case 'open-add-comment':
      openAddCommentForm();
      break;
    case 'close-add-comment':
      closeAddCommentForm();
      break;
    case 'start-comment-edit':
      startCommentEdit(commentId);
      break;
    case 'cancel-comment-edit':
      cancelCommentEdit(commentId);
      break;
    case 'save-comment-edit':
      void saveCommentEdit(commentId, taskId);
      break;
    case 'delete-comment':
      void deleteComment(commentId, taskId);
      break;
    case 'submit-comment':
      void submitComment(taskId);
      break;
  }
}

function handleCommentAction(e: MouseEvent): void {
  const target = (e.target as HTMLElement).closest<HTMLElement>('[data-action]');
  if (!target) return;
  const action = target.dataset.action ?? '';
  const commentId = target.dataset.commentId ? Number(target.dataset.commentId) : NaN;
  const taskId = target.dataset.taskId ? Number(target.dataset.taskId) : NaN;
  dispatchCommentAction(action, commentId, taskId);
}

function buildRunLogsSignature(logs: Awaited<ReturnType<typeof fetchRunLogs>>): string {
  return JSON.stringify(logs);
}

function renderRunLogsInPane(pane: HTMLElement, logs: Awaited<ReturnType<typeof fetchRunLogs>>): void {
  const nextSignature = buildRunLogsSignature(logs);
  if (pane.dataset.runLogsSignature === nextSignature) return;
  pane.dataset.runLogsSignature = nextSignature;
  // Save open state and scroll positions keyed by log ID
  const bodyScrollState = new Map<number, { scrollTop: number; isNearBottom: boolean }>();
  const openLogIds = new Set<number>();
  const hadPreviousItems = pane.querySelector('.run-log-item') !== null;
  const paneScrollTop = pane.scrollTop;
  const paneIsNearBottom = pane.scrollHeight - pane.scrollTop - pane.clientHeight <= 50;

  pane.querySelectorAll<HTMLElement>('.run-log-item.open').forEach((item) => {
    const logId = Number(item.dataset.logId);
    if (!logId) return;
    openLogIds.add(logId);
    const body = item.querySelector<HTMLElement>('.run-log-body');
    if (body) {
      const isNearBottom = body.scrollHeight - body.scrollTop - body.clientHeight <= 50;
      bodyScrollState.set(logId, { scrollTop: body.scrollTop, isNearBottom });
    }
  });

  pane.innerHTML = renderRunLogsHtml(logs);

  requestAnimationFrame(() => {
    if (hadPreviousItems) {
      pane.scrollTop = paneIsNearBottom ? pane.scrollHeight : paneScrollTop;
    }

    pane.querySelectorAll<HTMLElement>('.run-log-item').forEach((item) => {
      const logId = Number(item.dataset.logId);
      if (!logId) return;
      const body = item.querySelector<HTMLElement>('.run-log-body');
      if (!body) return;

      if (hadPreviousItems) {
        // Restore open/closed state from before the re-render
        if (openLogIds.has(logId)) {
          item.classList.add('open');
          const state = bodyScrollState.get(logId);
          if (state) {
            body.scrollTop = state.isNearBottom ? body.scrollHeight : state.scrollTop;
          } else {
            body.scrollTop = body.scrollHeight;
          }
        } else {
          item.classList.remove('open');
        }
      } else {
        // First render: keep default open state and scroll to bottom
        if (item.classList.contains('open')) {
          body.scrollTop = body.scrollHeight;
        }
      }
    });
  });
}

function loadRunLogs(taskId: number): void {
  closeRunLogStream();
  const seq = ++runLogLoadSeq;
  const pane = document.getElementById('detail-tab-content-run-logs');
  if (!pane) return;
  runLogsLoadedTaskId = taskId;
  if (pane.dataset.runLogsTaskId !== String(taskId)) {
    pane.dataset.runLogsTaskId = String(taskId);
    delete pane.dataset.runLogsSignature;
  }
  pane.removeEventListener('click', handleRunLogToggle);
  pane.addEventListener('click', handleRunLogToggle);
  setRunLogsActive(true);
  runLogEventSource = subscribeRunLogs(
    taskId,
    (logs) => {
      if (seq !== runLogLoadSeq) return;
      if (detailTaskId !== taskId) {
        closeRunLogStream();
        return;
      }
      const p = document.getElementById('detail-tab-content-run-logs');
      if (p) renderRunLogsInPane(p, logs);
    },
    () => {
      if (seq !== runLogLoadSeq) return;
      closeRunLogStream();
    }
  );
}

function handleRunLogToggle(e: MouseEvent): void {
  const target = (e.target as HTMLElement).closest<HTMLElement>('[data-action="toggle-run-log"]');
  if (!target) return;
  const item = target.closest<HTMLElement>('.run-log-item');
  if (item) item.classList.toggle('open');
}

function wireAutosaveSelects(taskId: number, revision: number): void {
  const status = document.getElementById('detail-edit-status') as HTMLSelectElement | null;
  status?.addEventListener('change', () => {
    detailFormEditRevision++;
    enqueueAutosave(taskId, revision, { status: status.value });
  });

  const priority = document.getElementById('detail-edit-priority') as HTMLSelectElement | null;
  priority?.addEventListener('change', () => {
    detailFormEditRevision++;
    enqueueAutosave(taskId, revision, { priority: priority.value || null });
  });

  (['planning', 'run'] as const).forEach((kind) => {
    const model = document.getElementById(`detail-edit-model-${kind}`) as HTMLSelectElement | null;
    const effort = document.getElementById(`detail-edit-effort-${kind}`) as HTMLSelectElement | null;

    model?.addEventListener('change', () => {
      detailFormEditRevision++;
      const fields: TaskPatchFields = { models: { [kind]: model.value } };
      if (effort && effort.value !== loadedModelEffort[`effort_${kind}`]) {
        fields.efforts = { [kind]: effort.value };
      }
      enqueueAutosave(taskId, revision, fields);
    });
    effort?.addEventListener('change', () => {
      detailFormEditRevision++;
      enqueueAutosave(taskId, revision, { efforts: { [kind]: effort.value } });
    });
  });
}

export function renderDetailPanel(data: TaskDetail): void {
  // Remove stale update-warning bar so it does not persist after reload
  document.getElementById('detail-panel-update-warning')?.remove();

  const detailPanelTitle = document.getElementById('detail-panel-title') as HTMLElement;
  const task = data.task;
  const tags = data.tags || [];

  const revision = ++detailPanelRevision;
  detailFormEditRevision++;
  renderedFormEditRevision = detailFormEditRevision;
  detailTaskId = task.id;
  detailPanelTitle.textContent = '#' + task.id;
  loadedModelEffort = {
    model_planning: task.model_planning ?? '',
    model_run: task.model_run ?? '',
    effort_planning: task.effort_planning ?? '',
    effort_run: task.effort_run ?? '',
  };

  const detailsPane = document.getElementById('detail-tab-content-details');
  if (detailsPane) {
    detailsPane.innerHTML = renderDetailPanelHtml(data);
    detailsPane.style.padding = '20px';

    detailsPane.querySelectorAll<HTMLElement>('.detail-relation-link[data-task-id]').forEach((el) => {
      el.style.cursor = 'pointer';
      el.addEventListener('click', () => {
        const tid = el.dataset.taskId;
        if (tid) void openTaskDetail(tid);
      });
    });
  }

  // Elements are rebuilt on every render, so re-wire the model -> effort linkage.
  wireModelEffortSync('detail-edit-model-planning', 'detail-edit-effort-planning', 'planning');
  wireModelEffortSync('detail-edit-model-run', 'detail-edit-effort-run', 'run');

  // Wire branch field interactions (elements are rebuilt above, so re-init each render)
  branchSelector = initBranchSelector({
    inputId: 'detail-edit-branch',
    dropdownId: 'detail-branch-dropdown',
    initialBranch: data.task.branch,
    onCommit: (branch) => {
      detailFormEditRevision++;
      enqueueAutosave(task.id, revision, { branch });
    },
  });

  wireAutosaveSelects(task.id, revision);

  // Update footer with timestamp and save button
  const footer = document.getElementById('detail-panel-footer');
  if (footer) {
    footer.innerHTML =
      '<span class="detail-footer-timestamp">created ' +
      relativeTime(task.created_at) +
      ' &middot; updated ' +
      relativeTime(task.updated_at) +
      '</span>' +
      '<button id="detail-save-btn">Save</button>';
    document.getElementById('detail-save-btn')?.addEventListener('click', saveDetailTask);
  }

  // Set up textarea auto-resize and markdown editor
  const textarea = document.getElementById('detail-edit-body') as HTMLTextAreaElement;
  if (textarea) {
    if (detailMarkdownEditor) {
      detailMarkdownEditor.destroy();
      detailMarkdownEditor = null;
    }
    detailMarkdownEditor = createMarkdownEditor(textarea, {
      onInput: () => {
        detailFormEditRevision++;
        autoResizeTextarea(textarea);
      },
      onModeChange: (mode) => {
        if (mode === 'write') {
          requestAnimationFrame(() => {
            autoResizeTextarea(textarea);
          });
        }
      },
    });
    detailMarkdownEditor.setMode('preview');

    // ResizeObserver fires whenever the textarea's content-box width changes —
    // including during the panel's CSS width transition — so autoResizeTextarea
    // always measures scrollHeight at the actual current width.
    const ro = new ResizeObserver(() => {
      autoResizeTextarea(textarea);
    });
    ro.observe(textarea);
    // Disconnect after the panel transition (250ms) plus a generous buffer.
    // After that point the panel is stable and the `input` listener handles edits.
    setTimeout(() => ro.disconnect(), 400);
    // Double rAF guarantees at least one resize after layout settles, covering
    // the task-switch case where the panel is already open and textarea width
    // does not change (ResizeObserver may not fire without a size change).
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        autoResizeTextarea(textarea);
      });
    });

    textarea.addEventListener('input', () => {
      detailFormEditRevision++;
      autoResizeTextarea(textarea);
    });
  }

  document.getElementById('detail-edit-title')?.addEventListener('input', () => {
    detailFormEditRevision++;
  });

  // Render tags section immediately to avoid content shift and blinking
  renderTagsSection([...tags]);

  // Load all available tags for dropdown in parallel (only needed on user interaction)
  loadAllTags().catch((err) => {
    console.error('[agkan] renderDetailPanel tags failed', err);
  });

  // Load comments into the comments tab
  loadComments(task.id);

  // Update Terminal tab UI based on this task's running state
  updateTerminalTabUi();

  // Restore last tab (switchTab handles loadRunLogs when run-logs tab is active)
  switchTab(lastTab);
}

function reportOpenFailure(taskId: string, err: unknown): void {
  console.error('[agkan] openTaskDetail failed for task', taskId, err);
  showToast('Failed to load task details');
  if (clearUrlIfPointsTo(Number(taskId))) closeDetailPanel();
}

export async function openTaskDetail(taskId: string): Promise<void> {
  const detailPanel = document.getElementById('detail-panel') as HTMLElement;
  const PANEL_DEFAULT_WIDTH = 400;

  // Set active card immediately to prevent flickering during concurrent clicks
  setActiveCard(Number(taskId));

  currentFetchController?.abort();
  const controller = new AbortController();
  currentFetchController = controller;
  const { signal } = controller;

  try {
    const data = await fetchTaskDetail(taskId, signal);
    if (signal.aborted) return;
    renderDetailPanel(data);
    if (!detailPanel.classList.contains('open')) {
      const preferredWidth = detailPanel.dataset.preferredWidth || String(PANEL_DEFAULT_WIDTH);
      detailPanel.style.width = preferredWidth + 'px';
      detailPanel.classList.add('open');
    }
    syncUrlToTask(Number(taskId));
  } catch (err) {
    if (signal.aborted) return;
    if (err instanceof DOMException && err.name === 'AbortError') return;
    reportOpenFailure(taskId, err);
  } finally {
    if (currentFetchController === controller) currentFetchController = null;
  }
}

export function showUpdateWarning(): void {
  const detailPanelBody = document.getElementById('detail-panel-body') as HTMLElement;
  const warning = document.getElementById('detail-panel-update-warning');
  if (!warning) {
    const warningEl = document.createElement('div');
    warningEl.id = 'detail-panel-update-warning';
    warningEl.style.cssText =
      'display: flex; align-items: center; gap: 8px; color: red; font-size: 0.85em; padding: 4px 8px; background: #fff0f0; border: 1px solid #ffcccc; border-radius: 4px; margin-bottom: 8px;';
    const msgSpan = document.createElement('span');
    msgSpan.style.cssText = 'flex: 1;';
    msgSpan.textContent =
      'This task has been updated in the database. Save or discard your changes to see the latest version.';
    const reloadBtn = buildUpdateWarningReloadBtn();
    warningEl.appendChild(msgSpan);
    warningEl.appendChild(reloadBtn);
    detailPanelBody.insertBefore(warningEl, detailPanelBody.firstChild);
  }
}

function buildUpdateWarningReloadBtn(): HTMLButtonElement {
  const reloadBtn = document.createElement('button');
  reloadBtn.title = 'Reload latest data';
  reloadBtn.textContent = '↺';
  reloadBtn.style.cssText =
    'background: none; border: none; cursor: pointer; font-size: 1.5em; color: red; padding: 0 4px; line-height: 1; flex-shrink: 0;';
  reloadBtn.addEventListener('click', async () => {
    try {
      if (detailTaskId !== null) {
        const taskData = await fetchTaskDetail(detailTaskId);
        renderDetailPanel(taskData);
      }
    } catch {
      // Ignore network errors
    }
  });
  return reloadBtn;
}

function collectEditedTaskFields(): TaskPatchFields | null {
  const titleInput = document.getElementById('detail-edit-title') as HTMLInputElement;
  const title = titleInput ? titleInput.value.trim() : '';
  if (!title) {
    if (titleInput) titleInput.focus();
    return null;
  }
  const bodyEl = document.getElementById('detail-edit-body') as HTMLTextAreaElement;
  const statusEl = document.getElementById('detail-edit-status') as HTMLSelectElement;
  const priorityEl = document.getElementById('detail-edit-priority') as HTMLSelectElement;

  return {
    title,
    body: bodyEl ? bodyEl.value.trim() || null : null,
    status: statusEl ? statusEl.value : undefined,
    priority: priorityEl ? priorityEl.value || null : null,
    branch: branchSelector?.getValue() || null,
    models: collectChangedOverrides('model'),
    efforts: collectChangedOverrides('effort'),
  };
}

/**
 * Diff the planning/run selects for one override category against the value
 * loaded with the panel. A kind's key is included only when its select value
 * changed; a missing select (should not normally happen) counts as unchanged
 * rather than as a clear-to-empty instruction.
 */
function collectChangedOverrides(category: 'model' | 'effort'): { planning?: string; run?: string } {
  const result: { planning?: string; run?: string } = {};
  (['planning', 'run'] as const).forEach((kind) => {
    const el = document.getElementById(`detail-edit-${category}-${kind}`) as HTMLSelectElement | null;
    if (!el) return;
    const loaded = loadedModelEffort[`${category}_${kind}` as keyof typeof loadedModelEffort];
    if (el.value !== loaded) result[kind] = el.value;
  });
  return result;
}

interface DetailSaveContext {
  taskId: number;
  panelRevision: number;
}

function getDetailSaveContext(): DetailSaveContext | null {
  if (detailTaskId === null) return null;
  const titleInput = document.getElementById('detail-edit-title') as HTMLInputElement | null;
  if (!titleInput?.value.trim()) {
    titleInput?.focus();
    return null;
  }
  return { taskId: detailTaskId, panelRevision: detailPanelRevision };
}

async function prepareDetailSave(
  context: DetailSaveContext
): Promise<{ fields: TaskPatchFields; editRevision: number } | null> {
  branchSelector?.flush();
  await waitForAutosaves(context.taskId);
  if (!isCurrentPanelWrite(context.taskId, context.panelRevision)) return null;
  const fields = collectEditedTaskFields();
  return fields ? { fields, editRevision: detailFormEditRevision } : null;
}

function finishDetailSave(context: DetailSaveContext, data: TaskDetail, savedEditRevision: number): void {
  const autosaveState = autosaveStates.get(context.taskId);
  if (autosaveState) autosaveState.failed = null;
  const panelIsCurrent = isCurrentPanelWrite(context.taskId, context.panelRevision);
  const canRender = panelIsCurrent && detailFormEditRevision === savedEditRevision;
  if (canRender) {
    renderDetailPanel(data);
  } else if (panelIsCurrent) {
    renderedFormEditRevision = detailFormEditRevision;
  }
  if (panelIsCurrent) showToast('Task saved successfully');
  void refreshBoardCards(canRender ? undefined : { suppressDetailRefresh: true });
}

async function saveDetailTask(): Promise<void> {
  const context = getDetailSaveContext();
  if (!context) return;
  const prepared = await prepareDetailSave(context);
  if (!prepared) return;

  try {
    const data = await runSerializedTaskWrite(context.taskId, () => patchTask(context.taskId, prepared.fields));
    finishDetailSave(context, data, prepared.editRevision);
  } catch (err) {
    // Only ApiError carries a message meant for the user (the server's own
    // `{ error }` text); a fetch-level failure (e.g. offline) does not.
    if (isCurrentPanelWrite(context.taskId, context.panelRevision)) {
      showToast(autosaveErrorMessage(err));
    }
  }
}

async function initPanelWidthFromConfig(detailPanel: HTMLElement): Promise<void> {
  const targetWidth = await fetchPanelWidthFromConfig();
  detailPanel.dataset.preferredWidth = String(targetWidth);
}

function attachResizeMousedown(resizeHandle: HTMLElement, detailPanel: HTMLElement): void {
  resizeHandle.addEventListener('mousedown', function (e: MouseEvent) {
    e.preventDefault();
    if (!detailPanel.classList.contains('open')) return;
    const startX = e.clientX;
    const startWidth = detailPanel.offsetWidth;
    resizeHandle.classList.add('dragging');
    document.body.style.userSelect = 'none';
    document.body.style.cursor = 'col-resize';
    detailPanel.style.transition = 'none';

    function onMouseMove(ev: MouseEvent): void {
      const delta = startX - ev.clientX;
      const newWidth = Math.min(PANEL_MAX_WIDTH, Math.max(PANEL_MIN_WIDTH, startWidth + delta));
      detailPanel.style.width = newWidth + 'px';
    }

    function onMouseUp(): void {
      resizeHandle.classList.remove('dragging');
      document.body.style.userSelect = '';
      document.body.style.cursor = '';
      detailPanel.style.transition = '';
      const currentWidth = detailPanel.offsetWidth;
      detailPanel.dataset.preferredWidth = String(currentWidth);
      savePanelWidthToConfig(currentWidth);
      document.removeEventListener('mousemove', onMouseMove);
      document.removeEventListener('mouseup', onMouseUp);
      if (lastTab === 'terminal' && detailTaskId !== null && getCurrentTerminalTaskId() === detailTaskId) {
        requestAnimationFrame(() => fitTerminal());
      }
    }

    document.addEventListener('mousemove', onMouseMove);
    document.addEventListener('mouseup', onMouseUp);
  });
}

function initPanelResize(detailPanel: HTMLElement): void {
  const resizeHandle = document.getElementById('detail-panel-resize-handle') as HTMLElement;
  initPanelWidthFromConfig(detailPanel);
  attachResizeMousedown(resizeHandle, detailPanel);
}

export function initDetailPanel(): void {
  const boardContainer = document.querySelector<HTMLElement>('.board-container')!;
  boardContainer.insertAdjacentHTML('beforeend', buildDetailPanelHtml());

  const detailPanel = document.getElementById('detail-panel') as HTMLElement;

  document.getElementById('detail-panel-close')?.addEventListener('click', closeDetailPanel);

  document.getElementById('detail-panel-copy-id')?.addEventListener('click', () => {
    if (detailTaskId === null) return;
    navigator.clipboard.writeText(String(detailTaskId)).then(() => {
      showToast('Copied task ID: ' + detailTaskId);
    });
  });

  document.addEventListener('keydown', (e: KeyboardEvent) => {
    if (e.key === 'Escape' && detailPanel.classList.contains('open')) {
      const addModal = document.getElementById('add-modal');
      if (addModal?.classList.contains('show')) {
        document.getElementById('add-cancel')?.click();
      } else {
        closeDetailPanel();
      }
    }
  });

  document.getElementById('detail-tabs')?.addEventListener('click', (e: MouseEvent) => {
    const btn = (e.target as HTMLElement).closest<HTMLElement>('.detail-tab');
    if (!btn) return;
    switchTab(btn.dataset.tab!);
  });

  document.getElementById('detail-terminal-stop-btn')?.addEventListener('click', () => {
    if (detailTaskId === null) return;
    const stopBtn = document.getElementById('detail-terminal-stop-btn') as HTMLButtonElement | null;
    if (stopBtn) {
      stopBtn.disabled = true;
      stopBtn.textContent = 'Stopping...';
    }
    void stopTerminal(detailTaskId).then((ok) => {
      if (!ok && stopBtn) {
        stopBtn.disabled = false;
        stopBtn.textContent = 'Stop';
      }
    });
  });

  initPanelResize(detailPanel);

  document.querySelectorAll<HTMLElement>('.card').forEach((card) => {
    if (card.dataset.listenersAttached) return;
    card.dataset.listenersAttached = '1';
    card.addEventListener('click', async (e: MouseEvent) => {
      if (e.defaultPrevented) return;
      await openTaskDetail(card.dataset.id!);
    });
  });

  registerDetailPanelCallbacks({
    openTaskDetail,
    renderDetailPanel,
    showUpdateWarning,
    getDetailTaskId,
    getDetailActiveTab,
    setActiveCard,
    isDetailDirty,
  });

  registerGetDetailTaskId(getDetailTaskId);
}

export function isDetailDirty(): boolean {
  return detailFormEditRevision !== renderedFormEditRevision;
}
