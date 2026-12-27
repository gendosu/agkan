import path from 'path';
import { Task, TaskStatus, PRIORITIES, PRIORITY_ORDER } from '../models';
import { Tag } from '../models/Tag';
import type { ChildSummary } from '../utils/child-summary';
import { StorageBackend } from '../db/types/repository';
import { BOARD_STYLES } from './boardStyles';
import { BOARD_FAVICON_BASE64 } from './boardFavicon';
import {
  loadConfig,
  resolveProjectRoot,
  resolveAgentTool,
  readPhaseSettings,
  type AgentTool,
  type ResolvedPhaseSettings,
} from '../db/config';
import { resolveModelCatalog, effortsForDefaultCli, type ModelCatalogEntry } from '../db/modelCatalog';

type BoardStatus = TaskStatus;
export const STATUSES: BoardStatus[] = ['icebox', 'backlog', 'ready', 'in_progress', 'review', 'done', 'closed'];

export const STATUS_LABELS: Record<BoardStatus, string> = {
  icebox: 'Icebox',
  backlog: 'Backlog',
  ready: 'Ready',
  in_progress: 'In Progress',
  review: 'Review',
  done: 'Done',
  closed: 'Closed',
};

export const STATUS_COLORS: Record<BoardStatus, string> = {
  icebox: '#6b7280',
  backlog: '#3b82f6',
  ready: '#8b5cf6',
  in_progress: '#f97316',
  review: '#eab308',
  done: '#22c55e',
  closed: '#374151',
};

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

export function renderCard(
  task: Task,
  tags: Tag[],
  blockedByIds: number[] = [],
  blockingIds: number[] = [],
  childSummary?: ChildSummary
): string {
  const priority = task.priority;
  const priorityBadge = priority
    ? `<span class="priority priority-${escapeHtml(priority)}">${escapeHtml(priority)}</span>`
    : '';
  const tagBadges = tags.map((t) => `<span class="tag">${escapeHtml(t.name)}</span>`).join('');
  const dataTagIds = tags.length > 0 ? ` data-tag-ids="${tags.map((t) => t.id).join(',')}"` : '';
  const dataBlockedBy = blockedByIds.length > 0 ? ` data-blocked-by="${blockedByIds.join(',')}"` : '';
  const dataBlocking = blockingIds.length > 0 ? ` data-blocking="${blockingIds.join(',')}"` : '';
  // Child status changes never touch the parent's updated_at, so the polling diff
  // watches this attribute to know when to redraw the card.
  const dataChildren = childSummary ? ` data-children="${childSummary.completed}/${childSummary.total}"` : '';
  const childrenBadge = childSummary
    ? `<div class="card-children" title="Direct children in done or closed">${childSummary.completed}/${childSummary.total} children done</div>`
    : '';

  let cardActions = '';
  if (['ready', 'in_progress'].includes(task.status)) {
    cardActions = `<div class="card-actions"><div class="claude-run-split" data-task-id="${task.id}"><button class="claude-run-btn" data-task-id="${task.id}">&#9654; Run</button><button class="claude-run-toggle" data-task-id="${task.id}" title="More options">&#9660;</button><div class="claude-run-menu"><button class="claude-run-menu-item" data-task-id="${task.id}" data-command="direct">&#9654; Run (current branch)</button><button class="claude-run-menu-item" data-task-id="${task.id}" data-command="pr">&#9654; Run (create PR)</button></div></div></div>`;
  } else if (!['review', 'done', 'closed'].includes(task.status)) {
    cardActions = `<div class="card-actions"><button class="claude-plan-btn" data-task-id="${task.id}">&#128203; Planning</button></div>`;
  }

  return `
    <div class="card" draggable="true" data-id="${task.id}" data-status="${task.status}" data-updated-at="${escapeHtml(task.updated_at)}"${dataTagIds}${dataBlockedBy}${dataBlocking}${dataChildren}>
      <div class="card-header">
        <span class="card-id">#${task.id}</span>
        ${priorityBadge}
        <span class="attention-indicator" aria-live="polite"></span>
        ${cardActions}
      </div>
      <div class="card-title">${escapeHtml(task.title)}</div>
      ${childrenBadge}
      ${tagBadges ? `<div class="card-tags">${tagBadges}</div>` : ''}
    </div>`;
}

export function renderColumn(
  status: BoardStatus,
  tasks: Task[],
  tagMap: Map<number, Tag[]>,
  blockMap: Map<number, { blockedBy: number[]; blocking: number[] }> = new Map(),
  childSummaryMap: Map<number, ChildSummary> = new Map()
): string {
  const color = STATUS_COLORS[status];
  const label = STATUS_LABELS[status];
  const cards = tasks
    .map((t) => {
      const blockRels = blockMap.get(t.id) || { blockedBy: [], blocking: [] };
      return renderCard(t, tagMap.get(t.id) || [], blockRels.blockedBy, blockRels.blocking, childSummaryMap.get(t.id));
    })
    .join('');

  const bulkRunBtn =
    status === 'ready'
      ? `<div class="bulk-run-split" id="bulk-run-split"><button class="bulk-run-btn" id="bulk-run-main-btn">&#9654; Run all</button><button class="bulk-run-toggle" id="bulk-run-toggle" title="More options">&#9660;</button><div class="bulk-run-menu" id="bulk-run-menu"><button class="bulk-run-menu-item" data-command="direct">&#9654; Run all (current branch)</button><button class="bulk-run-menu-item" data-command="pr">&#9654; Run all (create PR)</button></div></div>`
      : '';

  return `
      <div class="column" data-status="${status}">
        <div class="column-header" style="border-top-color:${color}">
          <span class="column-title" style="color:${color}">${label}</span>
          <span class="column-header-right">
            ${bulkRunBtn}<span class="column-count">${tasks.length}</span>
            <button class="add-btn" data-status="${status}" title="Add task">+</button>
          </span>
        </div>
        <div class="column-body" id="col-${status}">
          ${cards}
        </div>
      </div>`;
}

const BOARD_PRIORITY_OPTIONS = PRIORITIES.map(
  (p) => `<option value="${p}"${p === 'medium' ? ' selected' : ''}>${p.charAt(0).toUpperCase() + p.slice(1)}</option>`
).join('\n        ');

function buildModelOptions(catalog: ModelCatalogEntry[]): string {
  return catalog
    .map((entry) => `<option value="${escapeHtml(entry.model)}">${escapeHtml(`${entry.cli}[${entry.model}]`)}</option>`)
    .join('\n          ');
}

function buildEffortOptions(efforts: string[]): string {
  return efforts.map((e) => `<option value="${escapeHtml(e)}">${escapeHtml(e)}</option>`).join('\n          ');
}

function effortsForPhase(catalog: ModelCatalogEntry[], settings: ResolvedPhaseSettings): string[] {
  if (settings.model) {
    const entry = catalog.find((candidate) => candidate.cli === settings.agent && candidate.model === settings.model);
    if (entry) return entry.efforts;
  }
  return effortsForDefaultCli(catalog, settings.agent);
}

function getAddTaskModal(
  catalog: ModelCatalogEntry[],
  phaseDefaults: Record<'planning' | 'run', ResolvedPhaseSettings>
): string {
  const modelOptions = buildModelOptions(catalog);
  const planningEffortOptions = buildEffortOptions(effortsForPhase(catalog, phaseDefaults.planning));
  const runEffortOptions = buildEffortOptions(effortsForPhase(catalog, phaseDefaults.run));
  return `
  <div class="modal-overlay" id="add-modal">
    <div class="modal">
      <h2 class="modal-title-with-icon">
        <svg class="modal-title-icon" xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>
        Add Task
      </h2>
      <label for="add-title">Title</label>
      <input type="text" id="add-title" placeholder="Task title">
      <label for="add-body">Description</label>
      <div class="markdown-editor" id="add-markdown-editor" data-editor-for="add-body">
        <div class="markdown-editor-toolbar">
          <div class="markdown-editor-actions" role="toolbar" aria-label="Formatting options">
            <button type="button" class="markdown-toolbar-btn" data-format="heading" title="Heading" aria-label="Heading">H</button>
            <button type="button" class="markdown-toolbar-btn" data-format="list" title="Bullet List" aria-label="Bullet List">•</button>
            <button type="button" class="markdown-toolbar-btn" data-format="code" title="Code Block" aria-label="Code Block">&lt;/&gt;</button>
            <button type="button" class="markdown-toolbar-btn" data-format="link" title="Link" aria-label="Link">🔗</button>
          </div>
          <div class="markdown-editor-modes" role="tablist" aria-label="Editor modes">
            <button type="button" class="markdown-mode-btn active" data-mode="write" role="tab" aria-selected="true" aria-label="Edit Description">Write</button>
            <button type="button" class="markdown-mode-btn" data-mode="preview" role="tab" aria-selected="false" aria-label="Preview Description">Preview</button>
          </div>
        </div>
        <div class="markdown-editor-body">
          <textarea id="add-body" placeholder="Describe the task..."></textarea>
          <div class="markdown-preview" id="add-markdown-preview" style="display: none;" role="tabpanel" aria-label="Description preview"></div>
        </div>
      </div>
      <label for="add-priority">Priority</label>
      <select id="add-priority">
        <option value="">None</option>
        ${BOARD_PRIORITY_OPTIONS}
      </select>
      <label for="add-branch">Branch</label>
      <div class="branch-select-wrapper" id="add-branch-wrapper">
        <input type="text" id="add-branch" name="branch" placeholder="✨ Auto-generate on run" readonly>
        <div class="branch-select-dropdown" id="add-branch-dropdown" style="display:none;"></div>
      </div>
      <label for="add-model-planning">Planning Model</label>
      <div class="model-effort-row">
        <select id="add-model-planning">
          <option value="">Default (config)</option>
          ${modelOptions}
        </select>
        <select id="add-effort-planning">
          <option value="">Effort: default</option>
          ${planningEffortOptions}
        </select>
      </div>
      <label for="add-model-run">Run Model</label>
      <div class="model-effort-row">
        <select id="add-model-run">
          <option value="">Default (config)</option>
          ${modelOptions}
        </select>
        <select id="add-effort-run">
          <option value="">Effort: default</option>
          ${runEffortOptions}
        </select>
      </div>
      <label>Tags</label>
      <div class="tag-select-wrapper" id="add-tags-wrapper">
        <div class="tag-select-control" id="add-tag-select-control"></div>
        <div class="tag-select-dropdown" id="add-tag-select-dropdown"></div>
      </div>
      <label>Metadata</label>
      <div id="add-metadata-rows"></div>
      <button type="button" id="add-metadata-add-row" class="add-metadata-row-btn">+ Add metadata</button>
      <input type="hidden" id="add-status">
      <div class="modal-actions">
        <button id="add-cancel">Cancel</button>
        <button id="add-submit" class="primary">Add</button>
      </div>
    </div>
  </div>`;
}

function getContextMenuAndToast(): string {
  return `
  <div class="context-menu" id="context-menu">
    <div class="context-menu-item danger" id="ctx-delete">Delete task</div>
  </div>
  <div class="toast" id="toast">Failed to update task</div>`;
}

function getPurgeModal(): string {
  return `
  <div class="modal-overlay" id="purge-confirm-modal">
    <div class="modal">
      <h2>Purge Tasks</h2>
      <p style="font-size:13px;color:#64748b;margin-bottom:16px;">Delete all done/closed tasks older than 3 days. This action cannot be undone.</p>
      <p id="purge-result" style="font-size:13px;color:#16a34a;min-height:18px;margin-bottom:8px;"></p>
      <div class="modal-actions">
        <button id="purge-cancel-btn">Cancel</button>
        <button id="purge-confirm-btn" class="primary" style="background:#dc2626;border-color:#dc2626;">Purge</button>
      </div>
    </div>
  </div>`;
}

function getArchiveModal(): string {
  return `
  <div class="modal-overlay" id="archive-confirm-modal">
    <div class="modal">
      <h2>Archive Tasks</h2>
      <p style="font-size:13px;color:#64748b;margin-bottom:16px;">Archive all done/closed tasks older than 3 days. Archived tasks are hidden from the board but not deleted.</p>
      <p id="archive-result" style="font-size:13px;color:#16a34a;min-height:18px;margin-bottom:8px;"></p>
      <div class="modal-actions">
        <button id="archive-cancel-btn">Cancel</button>
        <button id="archive-confirm-btn" class="primary">Archive</button>
      </div>
    </div>
  </div>`;
}

function getImportModal(): string {
  return `
  <div class="modal-overlay" id="import-modal">
    <div class="modal" style="width:420px;">
      <h2>Import Tasks</h2>
      <p style="font-size:13px;color:#64748b;margin-bottom:16px;">Import tasks from a JSON export file. Tasks will be added without duplicate checking.</p>
      <div id="import-drop-zone" style="border:2px dashed #94a3b8;border-radius:8px;padding:24px;text-align:center;margin-bottom:16px;cursor:pointer;transition:border-color 0.2s;">
        <p style="font-size:13px;color:#64748b;margin:0 0 8px 0;">Drag &amp; drop a JSON file here, or</p>
        <label for="import-file-input" style="cursor:pointer;color:#3b82f6;font-size:13px;text-decoration:underline;">click to select a file</label>
        <input type="file" id="import-file-input" accept=".json" style="display:none;">
      </div>
      <p id="import-result" style="font-size:13px;min-height:18px;margin-bottom:8px;"></p>
      <div class="modal-actions">
        <button id="import-cancel-btn">Cancel</button>
        <button id="import-confirm-btn" class="primary" disabled>Import</button>
      </div>
    </div>
  </div>`;
}

function getVersionInfoModal(): string {
  return `
  <div class="modal-overlay" id="version-info-modal">
    <div class="modal" style="width:320px;">
      <h2>Version Info</h2>
      <p id="version-info-text" style="font-size:14px;color:var(--text-primary);margin-bottom:16px;"></p>
      <div class="modal-actions">
        <button id="version-info-close">Close</button>
      </div>
    </div>
  </div>`;
}

function getPurgeAndVersionModals(): string {
  return `${getPurgeModal()}${getArchiveModal()}${getImportModal()}${getVersionInfoModal()}`;
}

// JSON.stringify() does not escape "<", so a catalog model name containing
// the literal "</script>" would otherwise close the surrounding <script>
// element early. Escaping "<" to its unicode escape keeps the value inert
// for the HTML parser while remaining valid JS/JSON for the browser to parse.
function jsonForScript(value: unknown): string {
  return JSON.stringify(value).replace(/</g, '\\u003c');
}

function getBoardBodyStatic(
  catalog: ModelCatalogEntry[],
  defaultAgent: AgentTool,
  phaseDefaults: Record<'planning' | 'run', ResolvedPhaseSettings>
): string {
  const configScript = `var statusColors = ${JSON.stringify(STATUS_COLORS)};
    var allStatuses = ${JSON.stringify(STATUSES)};
    var statusLabels = ${JSON.stringify(STATUS_LABELS)};
    var allPriorities = ${JSON.stringify(PRIORITIES)};
    var modelCatalog = ${jsonForScript(catalog)};
    var defaultAgent = ${jsonForScript(defaultAgent)};
    var phaseDefaults = ${jsonForScript(phaseDefaults)};`;

  return `${getAddTaskModal(catalog, phaseDefaults)}${getContextMenuAndToast()}${getPurgeAndVersionModals()}
  <script>${configScript}
  </script>
  <link rel="stylesheet" href="/static/main.css">
  <script src="/static/main.js"></script>`;
}

export function buildPageTitle(projectName?: string): string {
  const name = projectName?.trim();
  return name ? `${name} - agkan board` : 'agkan board';
}

function renderBoardHeader(boardTitle?: string): string {
  const titleHtml = boardTitle ? `<span class="board-title">${escapeHtml(boardTitle)}</span>` : '';
  return `<header><h1>agkan board</h1>${titleHtml}<div class="burger-menu-wrapper"><div id="header-running-indicator" style="display:none"></div><div id="connection-status-btn" class="connection-status-btn connecting" title="Connecting..."></div><button class="burger-menu-btn" id="burger-menu-btn" title="Menu" aria-label="Menu"><span></span><span></span><span></span></button><div class="burger-menu-dropdown" id="burger-menu-dropdown"><div class="burger-menu-item danger" id="burger-purge-tasks">&#128465; Purge Tasks</div><div class="burger-menu-item" id="burger-archive-tasks">&#128230; Archive Tasks</div><div class="burger-menu-item" id="burger-export-tasks">&#8595; Export Tasks</div><div class="burger-menu-item" id="burger-import-tasks">&#8593; Import Tasks</div><div class="burger-menu-item" id="burger-version-info">&#8505; Version Info</div><div class="burger-menu-separator"></div><div class="burger-menu-item" id="burger-theme-dark">Dark Mode</div><div class="burger-menu-item" id="burger-theme-light">Light Mode</div><div class="burger-menu-item" id="burger-theme-system">System Setting</div></div></div></header>`;
}

function renderFilterBar(): string {
  return `<div class="filter-bar" id="filter-bar">
    <div class="filter-group">
      <input type="search" id="filter-search" class="filter-search-input" placeholder="Search tasks...">
    </div>
    <div class="filter-group">
      <span class="filter-label">Priority</span>
      <button class="filter-priority-btn" data-priority="critical">critical</button>
      <button class="filter-priority-btn" data-priority="high">high</button>
      <button class="filter-priority-btn" data-priority="medium">medium</button>
      <button class="filter-priority-btn" data-priority="low">low</button>
    </div>
    <div class="filter-group">
      <span class="filter-label">Tags</span>
      <div id="filter-tags-control" style="display:flex;align-items:center;gap:4px;flex-wrap:nowrap;"></div>
    </div>
    <div class="filter-group">
      <span class="filter-label">Assignee</span>
      <input type="text" id="filter-assignee" class="filter-assignee-input" placeholder="Filter by assignee">
    </div>
    <button class="dependency-toggle-btn" id="dependency-toggle" title="Show/hide task dependencies">Show dependencies</button>
    <button class="filter-clear-btn" id="filter-clear">Clear filters</button>
  </div>`;
}

export function renderBoard(
  tasksByStatus: Map<TaskStatus, Task[]>,
  tagMap: Map<number, Tag[]>,
  boardTitle?: string,
  theme?: string,
  blockMap: Map<number, { blockedBy: number[]; blocking: number[] }> = new Map(),
  childSummaryMap: Map<number, ChildSummary> = new Map()
): string {
  const config = loadConfig();
  const catalog = resolveModelCatalog(config);
  const defaultAgent = resolveAgentTool(config);
  const phaseDefaults = {
    planning: readPhaseSettings(config, 'planning'),
    run: readPhaseSettings(config, 'run'),
  };
  const columns = STATUSES.map((status) =>
    renderColumn(status, tasksByStatus.get(status) || [], tagMap, blockMap, childSummaryMap)
  ).join('');
  const dataThemeAttr = theme === 'dark' || theme === 'light' ? ` data-theme="${theme}"` : '';
  const pageTitle = buildPageTitle(boardTitle || path.basename(resolveProjectRoot()));

  return `<!DOCTYPE html>
<html lang="en"${dataThemeAttr}>
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHtml(pageTitle)}</title>
  <link rel="icon" type="image/png" href="${BOARD_FAVICON_BASE64}">
  <style>${BOARD_STYLES}
  </style>
</head>
<body>
  ${renderBoardHeader(boardTitle)}
  ${renderFilterBar()}
  <div class="board-container">
    <div class="board">${columns}</div>${getBoardBodyStatic(catalog, defaultAgent, phaseDefaults)}
  </div>
</body>
</html>`;
}

export function sortByPriority(tasks: Task[]): Task[] {
  return [...tasks].sort((a, b) => {
    const oa = a.priority ? PRIORITY_ORDER[a.priority] : 4;
    const ob = b.priority ? PRIORITY_ORDER[b.priority] : 4;
    return oa - ob;
  });
}

export function buildBoardCardsPayload(
  tasksByStatus: Map<TaskStatus, Task[]>,
  tagMap: Map<number, Tag[]>,
  blockMap: Map<number, { blockedBy: number[]; blocking: number[] }> = new Map(),
  childSummaryMap: Map<number, ChildSummary> = new Map()
): { status: BoardStatus; html: string; count: number }[] {
  return STATUSES.map((status) => {
    const tasks = tasksByStatus.get(status) || [];
    const html = tasks
      .map((t) => {
        const blockRels = blockMap.get(t.id) || { blockedBy: [], blocking: [] };
        return renderCard(
          t,
          tagMap.get(t.id) || [],
          blockRels.blockedBy,
          blockRels.blocking,
          childSummaryMap.get(t.id)
        );
      })
      .join('');
    return { status, html, count: tasks.length };
  });
}

export function buildTasksByStatus(tasks: Task[]): Map<TaskStatus, Task[]> {
  const tasksByStatus = new Map<TaskStatus, Task[]>();
  for (const status of STATUSES) {
    tasksByStatus.set(status, []);
  }
  for (const task of tasks) {
    tasksByStatus.get(task.status)?.push(task);
  }
  for (const [status, statusTasks] of tasksByStatus) {
    tasksByStatus.set(status, sortByPriority(statusTasks));
  }
  return tasksByStatus;
}

export function buildBlockMap(
  blocks: Array<{ blocker_task_id: number; blocked_task_id: number }>
): Map<number, { blockedBy: number[]; blocking: number[] }> {
  const blockMap = new Map<number, { blockedBy: number[]; blocking: number[] }>();
  for (const block of blocks) {
    if (!blockMap.has(block.blocker_task_id)) {
      blockMap.set(block.blocker_task_id, { blockedBy: [], blocking: [] });
    }
    blockMap.get(block.blocker_task_id)!.blocking.push(block.blocked_task_id);

    if (!blockMap.has(block.blocked_task_id)) {
      blockMap.set(block.blocked_task_id, { blockedBy: [], blocking: [] });
    }
    blockMap.get(block.blocked_task_id)!.blockedBy.push(block.blocker_task_id);
  }
  return blockMap;
}

export function getBoardUpdatedAt(database: StorageBackend): string | null {
  return database.getBoardUpdatedAtSignature();
}
