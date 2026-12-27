/**
 * Tests for task list command handler
 */

import { stripVTControlCharacters } from 'node:util';
import { describe, it, expect, beforeEach } from 'vitest';
import { Command } from 'commander';
import { setupTaskListCommand } from '../../../../src/cli/commands/task/list';
import { getDatabase } from '../../../../src/db/connection';
import { TaskService, MetadataService, TaskBlockService, TagService, TaskTagService } from '../../../../src/services';

function resetDatabase() {
  const db = getDatabase();
  db.exec('DELETE FROM task_metadata');
  db.exec('DELETE FROM task_tags');
  db.exec('DELETE FROM task_blocks');
  db.exec('DELETE FROM tasks');
  db.exec('DELETE FROM tags');
  db.exec("DELETE FROM sqlite_sequence WHERE name='tasks'");
  db.exec("DELETE FROM sqlite_sequence WHERE name='tags'");
}

describe('setupTaskListCommand', () => {
  let program: Command;

  beforeEach(() => {
    resetDatabase();

    program = new Command();
    program.exitOverride();
    program.command('task').description('Task management commands');
    setupTaskListCommand(program);
  });

  it('should register the list command', () => {
    const taskCommand = program.commands.find((cmd) => cmd.name() === 'task');
    expect(taskCommand).toBeDefined();

    const listCommand = taskCommand?.commands.find((cmd) => cmd.name() === 'list');
    expect(listCommand).toBeDefined();
    expect(listCommand?.description()).toBe('List all tasks');
  });

  it('should have correct options', () => {
    const taskCommand = program.commands.find((cmd) => cmd.name() === 'task');
    const listCommand = taskCommand?.commands.find((cmd) => cmd.name() === 'list');

    const options = listCommand?.options || [];
    const optionNames = options.map((opt) => opt.long);

    expect(optionNames).toContain('--status');
    expect(optionNames).toContain('--author');
    expect(optionNames).toContain('--tag');
    expect(optionNames).toContain('--priority');
    expect(optionNames).toContain('--meta');
    expect(optionNames).toContain('--unblocked');
    expect(optionNames).toContain('--all');
    expect(optionNames).toContain('--tree');
    expect(optionNames).toContain('--root-only');
    expect(optionNames).toContain('--json');
  });

  it('should list all tasks', async () => {
    const taskService = new TaskService();
    taskService.createTask({ title: 'Task A', status: 'ready' });
    taskService.createTask({ title: 'Task B', status: 'backlog' });

    const consoleLogs: string[] = [];
    const originalLog = console.log;
    console.log = (...args: unknown[]) => consoleLogs.push(args.join(' '));

    const originalExit = process.exit;
    process.exit = (() => {}) as never;

    try {
      await program.parseAsync(['node', 'test', 'task', 'list']);
    } finally {
      console.log = originalLog;
      process.exit = originalExit;
    }

    const output = consoleLogs.join('\n');
    expect(output).toContain('Task A');
    expect(output).toContain('Task B');
  });

  it('should filter tasks by status', async () => {
    const taskService = new TaskService();
    taskService.createTask({ title: 'Ready Task', status: 'ready' });
    taskService.createTask({ title: 'Backlog Task', status: 'backlog' });

    const consoleLogs: string[] = [];
    const originalLog = console.log;
    console.log = (...args: unknown[]) => consoleLogs.push(args.join(' '));

    const originalExit = process.exit;
    process.exit = (() => {}) as never;

    try {
      await program.parseAsync(['node', 'test', 'task', 'list', '--status', 'ready']);
    } finally {
      console.log = originalLog;
      process.exit = originalExit;
    }

    const output = consoleLogs.join('\n');
    expect(output).toContain('Ready Task');
    expect(output).not.toContain('Backlog Task');
  });

  it('should filter tasks by author', async () => {
    const taskService = new TaskService();
    taskService.createTask({ title: 'Alice Task', author: 'alice', status: 'ready' });
    taskService.createTask({ title: 'Bob Task', author: 'bob', status: 'ready' });

    const consoleLogs: string[] = [];
    const originalLog = console.log;
    console.log = (...args: unknown[]) => consoleLogs.push(args.join(' '));

    const originalExit = process.exit;
    process.exit = (() => {}) as never;

    try {
      await program.parseAsync(['node', 'test', 'task', 'list', '--author', 'alice']);
    } finally {
      console.log = originalLog;
      process.exit = originalExit;
    }

    const output = consoleLogs.join('\n');
    expect(output).toContain('Alice Task');
    expect(output).not.toContain('Bob Task');
  });

  it('should exclude done and closed tasks by default', async () => {
    const taskService = new TaskService();
    taskService.createTask({ title: 'Active Task', status: 'ready' });
    taskService.createTask({ title: 'Done Task', status: 'done' });
    taskService.createTask({ title: 'Closed Task', status: 'closed' });

    const consoleLogs: string[] = [];
    const originalLog = console.log;
    console.log = (...args: unknown[]) => consoleLogs.push(args.join(' '));

    const originalExit = process.exit;
    process.exit = (() => {}) as never;

    try {
      await program.parseAsync(['node', 'test', 'task', 'list']);
    } finally {
      console.log = originalLog;
      process.exit = originalExit;
    }

    const output = consoleLogs.join('\n');
    expect(output).toContain('Active Task');
    expect(output).not.toContain('Done Task');
    expect(output).not.toContain('Closed Task');
  });

  it('should include done and closed tasks with --all option', async () => {
    const taskService = new TaskService();
    taskService.createTask({ title: 'Active Task', status: 'ready' });
    taskService.createTask({ title: 'Done Task', status: 'done' });
    taskService.createTask({ title: 'Closed Task', status: 'closed' });

    const consoleLogs: string[] = [];
    const originalLog = console.log;
    console.log = (...args: unknown[]) => consoleLogs.push(args.join(' '));

    const originalExit = process.exit;
    process.exit = (() => {}) as never;

    try {
      await program.parseAsync(['node', 'test', 'task', 'list', '--all']);
    } finally {
      console.log = originalLog;
      process.exit = originalExit;
    }

    const output = consoleLogs.join('\n');
    expect(output).toContain('Active Task');
    expect(output).toContain('Done Task');
    expect(output).toContain('Closed Task');
  });

  it('should output JSON format with --json option', async () => {
    const taskService = new TaskService();
    taskService.createTask({ title: 'JSON Task', status: 'ready' });

    const consoleLogs: string[] = [];
    const originalLog = console.log;
    console.log = (...args: unknown[]) => consoleLogs.push(args.join(' '));

    const originalExit = process.exit;
    process.exit = (() => {}) as never;

    try {
      await program.parseAsync(['node', 'test', 'task', 'list', '--json']);
    } finally {
      console.log = originalLog;
      process.exit = originalExit;
    }

    const parsed = JSON.parse(consoleLogs[0]);
    expect(parsed.totalCount).toBe(1);
    expect(parsed.tasks).toHaveLength(1);
    expect(parsed.tasks[0].title).toBe('JSON Task');
  });

  it('should output empty JSON when no tasks found', async () => {
    const consoleLogs: string[] = [];
    const originalLog = console.log;
    console.log = (...args: unknown[]) => consoleLogs.push(args.join(' '));

    const originalExit = process.exit;
    process.exit = (() => {}) as never;

    try {
      await program.parseAsync(['node', 'test', 'task', 'list', '--json']);
    } finally {
      console.log = originalLog;
      process.exit = originalExit;
    }

    const parsed = JSON.parse(consoleLogs[0]);
    expect(parsed.totalCount).toBe(0);
    expect(parsed.tasks).toHaveLength(0);
  });

  it('should match the non-empty list JSON schema (sort/order, no viewMode) when empty', async () => {
    const taskService = new TaskService();
    taskService.createTask({ title: 'Non Empty Task', status: 'ready' });

    const consoleLogs: string[] = [];
    const originalLog = console.log;
    console.log = (...args: unknown[]) => consoleLogs.push(args.join(' '));
    const originalExit = process.exit;
    process.exit = (() => {}) as never;

    try {
      await program.parseAsync(['node', 'test', 'task', 'list', '--json']);
      resetDatabase();
      await program.parseAsync(['node', 'test', 'task', 'list', '--json']);
    } finally {
      console.log = originalLog;
      process.exit = originalExit;
    }

    const nonEmpty = JSON.parse(consoleLogs[0]);
    const empty = JSON.parse(consoleLogs[1]);

    expect(Object.keys(empty).sort()).toEqual(Object.keys(nonEmpty).sort());
    expect(Object.keys(empty.filters).sort()).toEqual(Object.keys(nonEmpty.filters).sort());
    expect(empty.viewMode).toBeUndefined();
    expect(empty.sort).toBe('created_at');
    expect(empty.order).toBe('desc');
    expect(empty.filters.all).toBeUndefined();
  });

  it('should match the non-empty tree JSON schema (viewMode + sort/order) when empty', async () => {
    const taskService = new TaskService();
    taskService.createTask({ title: 'Non Empty Tree Task', status: 'ready' });

    const consoleLogs: string[] = [];
    const originalLog = console.log;
    console.log = (...args: unknown[]) => consoleLogs.push(args.join(' '));
    const originalExit = process.exit;
    process.exit = (() => {}) as never;

    try {
      await program.parseAsync(['node', 'test', 'task', 'list', '--tree', '--json']);
      resetDatabase();
      await program.parseAsync(['node', 'test', 'task', 'list', '--tree', '--json']);
    } finally {
      console.log = originalLog;
      process.exit = originalExit;
    }

    const nonEmpty = JSON.parse(consoleLogs[0]);
    const empty = JSON.parse(consoleLogs[1]);

    expect(Object.keys(empty).sort()).toEqual(Object.keys(nonEmpty).sort());
    expect(Object.keys(empty.filters).sort()).toEqual(Object.keys(nonEmpty.filters).sort());
    expect(empty.viewMode).toBe('tree');
    expect(empty.sort).toBe('created_at');
    expect(empty.order).toBe('desc');
  });

  it('should match the non-empty dep-tree JSON schema (viewMode, no sort/order) when empty', async () => {
    const taskService = new TaskService();
    taskService.createTask({ title: 'Non Empty Dep Tree Task', status: 'ready' });

    const consoleLogs: string[] = [];
    const originalLog = console.log;
    console.log = (...args: unknown[]) => consoleLogs.push(args.join(' '));
    const originalExit = process.exit;
    process.exit = (() => {}) as never;

    try {
      await program.parseAsync(['node', 'test', 'task', 'list', '--dep-tree', '--json']);
      resetDatabase();
      await program.parseAsync(['node', 'test', 'task', 'list', '--dep-tree', '--json']);
    } finally {
      console.log = originalLog;
      process.exit = originalExit;
    }

    const nonEmpty = JSON.parse(consoleLogs[0]);
    const empty = JSON.parse(consoleLogs[1]);

    expect(Object.keys(empty).sort()).toEqual(Object.keys(nonEmpty).sort());
    expect(Object.keys(empty.filters).sort()).toEqual(Object.keys(nonEmpty.filters).sort());
    expect(empty.viewMode).toBe('dep-tree');
    expect(empty.sort).toBeUndefined();
    expect(empty.order).toBeUndefined();
    expect(empty.filters.assignees).toBeUndefined();
  });

  it('should show message when no tasks found', async () => {
    const consoleLogs: string[] = [];
    const originalLog = console.log;
    console.log = (...args: unknown[]) => consoleLogs.push(args.join(' '));

    const originalExit = process.exit;
    process.exit = (() => {}) as never;

    try {
      await program.parseAsync(['node', 'test', 'task', 'list']);
    } finally {
      console.log = originalLog;
      process.exit = originalExit;
    }

    const output = consoleLogs.join('\n');
    expect(output).toContain('No tasks found');
  });

  it('should show only root tasks with --root-only option', async () => {
    const taskService = new TaskService();
    const parent = taskService.createTask({ title: 'Parent Task', status: 'ready' });
    taskService.createTask({ title: 'Child Task', status: 'ready', parent_id: parent.id });

    const consoleLogs: string[] = [];
    const originalLog = console.log;
    console.log = (...args: unknown[]) => consoleLogs.push(args.join(' '));

    const originalExit = process.exit;
    process.exit = (() => {}) as never;

    try {
      await program.parseAsync(['node', 'test', 'task', 'list', '--root-only']);
    } finally {
      console.log = originalLog;
      process.exit = originalExit;
    }

    const output = consoleLogs.join('\n');
    expect(output).toContain('Parent Task');
    expect(output).not.toContain('Child Task');
  });

  it('should display tree structure with --tree option', async () => {
    const taskService = new TaskService();
    const parent = taskService.createTask({ title: 'Root Task', status: 'ready' });
    taskService.createTask({ title: 'Child Task', status: 'ready', parent_id: parent.id });

    const consoleLogs: string[] = [];
    const originalLog = console.log;
    console.log = (...args: unknown[]) => consoleLogs.push(args.join(' '));

    const originalExit = process.exit;
    process.exit = (() => {}) as never;

    try {
      await program.parseAsync(['node', 'test', 'task', 'list', '--tree']);
    } finally {
      console.log = originalLog;
      process.exit = originalExit;
    }

    const output = consoleLogs.join('\n');
    expect(output).toContain('Root Task');
    expect(output).toContain('Child Task');
  });

  it('should display a filtered-in child task as a pseudo-root in tree view when its parent is filtered out', async () => {
    const taskService = new TaskService();
    const parent = taskService.createTask({ title: 'Unmatched Parent', status: 'backlog' });
    taskService.createTask({ title: 'Matched Child', status: 'in_progress', parent_id: parent.id });

    const consoleLogs: string[] = [];
    const originalLog = console.log;
    console.log = (...args: unknown[]) => consoleLogs.push(args.join(' '));

    const originalExit = process.exit;
    process.exit = (() => {}) as never;

    try {
      await program.parseAsync(['node', 'test', 'task', 'list', '--tree', '--status', 'in_progress']);
    } finally {
      console.log = originalLog;
      process.exit = originalExit;
    }

    const output = consoleLogs.join('\n');
    expect(output).toContain('Found 1 task(s) in tree view');
    expect(output).toContain('Matched Child');
  });

  it('should show error on invalid status', async () => {
    const consoleLogs: string[] = [];
    const originalLog = console.log;
    console.log = (...args: unknown[]) => consoleLogs.push(args.join(' '));

    const consoleErrors: string[] = [];
    const originalError = console.error;
    console.error = (...args: unknown[]) => consoleErrors.push(args.join(' '));

    let exitCode: number | undefined;
    const originalExit = process.exit;
    process.exit = ((code?: number) => {
      exitCode = code;
    }) as never;

    try {
      await program.parseAsync(['node', 'test', 'task', 'list', '--status', 'invalid_status']);
    } finally {
      console.log = originalLog;
      console.error = originalError;
      process.exit = originalExit;
    }

    expect(exitCode).toBe(1);
    const output = consoleErrors.join('\n');
    expect(output).toContain('Invalid status');
  });

  it('should output tree JSON with --tree and --json options', async () => {
    const taskService = new TaskService();
    const parent = taskService.createTask({ title: 'Root Task', status: 'ready' });
    taskService.createTask({ title: 'Child Task', status: 'ready', parent_id: parent.id });

    const consoleLogs: string[] = [];
    const originalLog = console.log;
    console.log = (...args: unknown[]) => consoleLogs.push(args.join(' '));

    const originalExit = process.exit;
    process.exit = (() => {}) as never;

    try {
      await program.parseAsync(['node', 'test', 'task', 'list', '--tree', '--json']);
    } finally {
      console.log = originalLog;
      process.exit = originalExit;
    }

    const parsed = JSON.parse(consoleLogs[0]);
    expect(parsed.viewMode).toBe('tree');
    expect(parsed.tasks).toBeDefined();
    const rootTask = parsed.tasks.find((t: { title: string }) => t.title === 'Root Task');
    expect(rootTask).toBeDefined();
    expect(rootTask.children).toHaveLength(1);
    expect(rootTask.children[0].title).toBe('Child Task');
  });

  it('should include a filtered-in child task as pseudo-root in tree JSON when its parent is filtered out', async () => {
    const taskService = new TaskService();
    const parent = taskService.createTask({ title: 'Unmatched Parent JSON', status: 'backlog' });
    taskService.createTask({ title: 'Matched Child JSON', status: 'in_progress', parent_id: parent.id });

    const consoleLogs: string[] = [];
    const originalLog = console.log;
    console.log = (...args: unknown[]) => consoleLogs.push(args.join(' '));

    const originalExit = process.exit;
    process.exit = (() => {}) as never;

    try {
      await program.parseAsync(['node', 'test', 'task', 'list', '--tree', '--json', '--status', 'in_progress']);
    } finally {
      console.log = originalLog;
      process.exit = originalExit;
    }

    const parsed = JSON.parse(consoleLogs[0]);
    expect(parsed.totalCount).toBe(1);
    expect(parsed.tasks).toHaveLength(1);
    expect(parsed.tasks[0].title).toBe('Matched Child JSON');
  });

  it('should not duplicate a matched grandchild when an ancestor further up already matches the filter', async () => {
    const taskService = new TaskService();
    const grandparent = taskService.createTask({ title: 'Matched Grandparent', status: 'in_progress' });
    const parent = taskService.createTask({
      title: 'Unmatched Parent',
      status: 'backlog',
      parent_id: grandparent.id,
    });
    taskService.createTask({ title: 'Matched Grandchild', status: 'in_progress', parent_id: parent.id });

    const consoleLogs: string[] = [];
    const originalLog = console.log;
    console.log = (...args: unknown[]) => consoleLogs.push(args.join(' '));

    const originalExit = process.exit;
    process.exit = (() => {}) as never;

    try {
      await program.parseAsync(['node', 'test', 'task', 'list', '--tree', '--json', '--status', 'in_progress']);
    } finally {
      console.log = originalLog;
      process.exit = originalExit;
    }

    const parsed = JSON.parse(consoleLogs[0]);
    // Grandparent matches the filter and is a real root, so its full (unfiltered)
    // subtree — including the excluded Parent and the matched Grandchild — renders
    // under it. Grandchild's immediate parent is excluded from the result set, but
    // walking the full ancestor chain finds Grandparent already in the result set,
    // so Grandchild must NOT also be promoted to a separate pseudo-root.
    expect(parsed.tasks).toHaveLength(1);
    expect(parsed.tasks[0].title).toBe('Matched Grandparent');
    expect(parsed.tasks[0].children).toHaveLength(1);
    expect(parsed.tasks[0].children[0].title).toBe('Unmatched Parent');
    expect(parsed.tasks[0].children[0].children).toHaveLength(1);
    expect(parsed.tasks[0].children[0].children[0].title).toBe('Matched Grandchild');
  });

  it('should include assignees in tree JSON output', async () => {
    const taskService = new TaskService();
    const parent = taskService.createTask({ title: 'Root Assignees Task', status: 'ready', assignees: 'alice,bob' });
    taskService.createTask({
      title: 'Child Assignees Task',
      status: 'ready',
      parent_id: parent.id,
      assignees: 'charlie',
    });

    const consoleLogs: string[] = [];
    const originalLog = console.log;
    console.log = (...args: unknown[]) => consoleLogs.push(args.join(' '));

    const originalExit = process.exit;
    process.exit = (() => {}) as never;

    try {
      await program.parseAsync(['node', 'test', 'task', 'list', '--tree', '--json']);
    } finally {
      console.log = originalLog;
      process.exit = originalExit;
    }

    const parsed = JSON.parse(consoleLogs[0]);
    const rootTask = parsed.tasks.find((t: { title: string }) => t.title === 'Root Assignees Task');
    expect(rootTask).toBeDefined();
    expect(rootTask.assignees).toBe('alice,bob');
    expect(rootTask.children).toHaveLength(1);
    expect(rootTask.children[0].assignees).toBe('charlie');
  });

  it('should include null assignees in tree JSON output when not set', async () => {
    const taskService = new TaskService();
    taskService.createTask({ title: 'No Assignees Tree Task', status: 'ready' });

    const consoleLogs: string[] = [];
    const originalLog = console.log;
    console.log = (...args: unknown[]) => consoleLogs.push(args.join(' '));

    const originalExit = process.exit;
    process.exit = (() => {}) as never;

    try {
      await program.parseAsync(['node', 'test', 'task', 'list', '--tree', '--json']);
    } finally {
      console.log = originalLog;
      process.exit = originalExit;
    }

    const parsed = JSON.parse(consoleLogs[0]);
    const task = parsed.tasks.find((t: { title: string }) => t.title === 'No Assignees Tree Task');
    expect(task).toBeDefined();
    expect(task).toHaveProperty('assignees');
    expect(task.assignees).toBeNull();
  });

  it('should display priority from DB column in normal list view', async () => {
    const taskService = new TaskService();
    taskService.createTask({ title: 'Task With Priority', status: 'ready', priority: 'high' });

    const consoleLogs: string[] = [];
    const originalLog = console.log;
    console.log = (...args: unknown[]) => consoleLogs.push(args.join(' '));

    const originalExit = process.exit;
    process.exit = (() => {}) as never;

    try {
      await program.parseAsync(['node', 'test', 'task', 'list']);
    } finally {
      console.log = originalLog;
      process.exit = originalExit;
    }

    const output = consoleLogs.join('\n');
    expect(output).toContain('Task With Priority');
    expect(output).toContain('Priority:');
    expect(output).toContain('high');
  });

  it('should not display metadata section when task has no metadata', async () => {
    const taskService = new TaskService();
    taskService.createTask({ title: 'Task Without Meta', status: 'ready' });

    const consoleLogs: string[] = [];
    const originalLog = console.log;
    console.log = (...args: unknown[]) => consoleLogs.push(args.join(' '));

    const originalExit = process.exit;
    process.exit = (() => {}) as never;

    try {
      await program.parseAsync(['node', 'test', 'task', 'list']);
    } finally {
      console.log = originalLog;
      process.exit = originalExit;
    }

    const output = consoleLogs.join('\n');
    expect(output).toContain('Task Without Meta');
    expect(output).not.toContain('Metadata:');
  });

  it('should include priority and metadata in JSON output', async () => {
    const taskService = new TaskService();
    const metadataService = new MetadataService();
    const task = taskService.createTask({ title: 'JSON Meta Task', status: 'ready', priority: 'medium' });
    metadataService.setMetadata({ task_id: task.id, key: 'assignee', value: 'alice' });

    const consoleLogs: string[] = [];
    const originalLog = console.log;
    console.log = (...args: unknown[]) => consoleLogs.push(args.join(' '));

    const originalExit = process.exit;
    process.exit = (() => {}) as never;

    try {
      await program.parseAsync(['node', 'test', 'task', 'list', '--json']);
    } finally {
      console.log = originalLog;
      process.exit = originalExit;
    }

    const parsed = JSON.parse(consoleLogs[0]);
    expect(parsed.tasks).toHaveLength(1);
    const taskData = parsed.tasks[0];
    expect(taskData.priority).toBe('medium');
    expect(taskData.metadata).toBeDefined();
    expect(taskData.metadata).toHaveLength(1);
    expect(taskData.metadata[0].key).toBe('assignee');
    expect(taskData.metadata[0].value).toBe('alice');
  });

  it('should include priority in tree JSON output', async () => {
    const taskService = new TaskService();
    taskService.createTask({ title: 'Root With Priority', status: 'ready', priority: 'high' });

    const consoleLogs: string[] = [];
    const originalLog = console.log;
    console.log = (...args: unknown[]) => consoleLogs.push(args.join(' '));

    const originalExit = process.exit;
    process.exit = (() => {}) as never;

    try {
      await program.parseAsync(['node', 'test', 'task', 'list', '--tree', '--json']);
    } finally {
      console.log = originalLog;
      process.exit = originalExit;
    }

    const parsed = JSON.parse(consoleLogs[0]);
    const rootTask = parsed.tasks.find((t: { title: string }) => t.title === 'Root With Priority');
    expect(rootTask).toBeDefined();
    expect(rootTask.priority).toBe('high');
  });

  it('should display priority from DB column in tree view', async () => {
    const taskService = new TaskService();
    taskService.createTask({ title: 'Tree Priority Task', status: 'ready', priority: 'high' });

    const consoleLogs: string[] = [];
    const originalLog = console.log;
    console.log = (...args: unknown[]) => consoleLogs.push(args.join(' '));

    const originalExit = process.exit;
    process.exit = (() => {}) as never;

    try {
      await program.parseAsync(['node', 'test', 'task', 'list', '--tree']);
    } finally {
      console.log = originalLog;
      process.exit = originalExit;
    }

    const output = consoleLogs.join('\n');
    expect(output).toContain('Tree Priority Task');
    expect(output).toContain('Priority:');
    expect(output).toContain('high');
  });

  it('should not display metadata section in tree view when task has no metadata', async () => {
    const taskService = new TaskService();
    taskService.createTask({ title: 'Tree No Meta Task', status: 'ready' });

    const consoleLogs: string[] = [];
    const originalLog = console.log;
    console.log = (...args: unknown[]) => consoleLogs.push(args.join(' '));

    const originalExit = process.exit;
    process.exit = (() => {}) as never;

    try {
      await program.parseAsync(['node', 'test', 'task', 'list', '--tree']);
    } finally {
      console.log = originalLog;
      process.exit = originalExit;
    }

    const output = consoleLogs.join('\n');
    expect(output).toContain('Tree No Meta Task');
    expect(output).not.toContain('Metadata:');
  });

  it('should display priority from DB column for child tasks in tree view', async () => {
    const taskService = new TaskService();
    const parent = taskService.createTask({ title: 'Parent Task Tree', status: 'ready' });
    taskService.createTask({ title: 'Child Task Tree', status: 'ready', parent_id: parent.id, priority: 'medium' });

    const consoleLogs: string[] = [];
    const originalLog = console.log;
    console.log = (...args: unknown[]) => consoleLogs.push(args.join(' '));

    const originalExit = process.exit;
    process.exit = (() => {}) as never;

    try {
      await program.parseAsync(['node', 'test', 'task', 'list', '--tree']);
    } finally {
      console.log = originalLog;
      process.exit = originalExit;
    }

    const output = consoleLogs.join('\n');
    expect(output).toContain('Parent Task Tree');
    expect(output).toContain('Child Task Tree');
    expect(output).toContain('Priority:');
    expect(output).toContain('medium');
  });

  it('should include assignees in JSON output', async () => {
    const taskService = new TaskService();
    taskService.createTask({ title: 'Assignees Task', status: 'ready', assignees: 'user1,user2' });

    const consoleLogs: string[] = [];
    const originalLog = console.log;
    console.log = (...args: unknown[]) => consoleLogs.push(args.join(' '));

    const originalExit = process.exit;
    process.exit = (() => {}) as never;

    try {
      await program.parseAsync(['node', 'test', 'task', 'list', '--json']);
    } finally {
      console.log = originalLog;
      process.exit = originalExit;
    }

    const parsed = JSON.parse(consoleLogs[0]);
    expect(parsed.tasks).toHaveLength(1);
    expect(parsed.tasks[0].assignees).toBe('user1,user2');
  });

  it('should have --sort and --order options', () => {
    const taskCommand = program.commands.find((cmd) => cmd.name() === 'task');
    const listCommand = taskCommand?.commands.find((cmd) => cmd.name() === 'list');

    const options = listCommand?.options || [];
    const optionNames = options.map((opt) => opt.long);

    expect(optionNames).toContain('--sort');
    expect(optionNames).toContain('--order');
  });

  it('should sort tasks by title ascending with --sort title --order asc', async () => {
    const taskService = new TaskService();
    taskService.createTask({ title: 'Charlie Task', status: 'ready' });
    taskService.createTask({ title: 'Alice Task', status: 'ready' });
    taskService.createTask({ title: 'Bob Task', status: 'ready' });

    const consoleLogs: string[] = [];
    const originalLog = console.log;
    console.log = (...args: unknown[]) => consoleLogs.push(args.join(' '));

    const originalExit = process.exit;
    process.exit = (() => {}) as never;

    try {
      await program.parseAsync(['node', 'test', 'task', 'list', '--sort', 'title', '--order', 'asc', '--json']);
    } finally {
      console.log = originalLog;
      process.exit = originalExit;
    }

    const parsed = JSON.parse(consoleLogs[0]);
    expect(parsed.tasks).toHaveLength(3);
    expect(parsed.tasks[0].title).toBe('Alice Task');
    expect(parsed.tasks[1].title).toBe('Bob Task');
    expect(parsed.tasks[2].title).toBe('Charlie Task');
    expect(parsed.sort).toBe('title');
    expect(parsed.order).toBe('asc');
  });

  it('should sort tasks by id ascending with --sort id --order asc', async () => {
    const taskService = new TaskService();
    taskService.createTask({ title: 'Task 1', status: 'ready' });
    taskService.createTask({ title: 'Task 2', status: 'ready' });
    taskService.createTask({ title: 'Task 3', status: 'ready' });

    const consoleLogs: string[] = [];
    const originalLog = console.log;
    console.log = (...args: unknown[]) => consoleLogs.push(args.join(' '));

    const originalExit = process.exit;
    process.exit = (() => {}) as never;

    try {
      await program.parseAsync(['node', 'test', 'task', 'list', '--sort', 'id', '--order', 'asc', '--json']);
    } finally {
      console.log = originalLog;
      process.exit = originalExit;
    }

    const parsed = JSON.parse(consoleLogs[0]);
    expect(parsed.tasks).toHaveLength(3);
    expect(parsed.tasks[0].title).toBe('Task 1');
    expect(parsed.tasks[1].title).toBe('Task 2');
    expect(parsed.tasks[2].title).toBe('Task 3');
  });

  it('should show error on invalid sort field', async () => {
    const consoleLogs: string[] = [];
    const originalLog = console.log;
    console.log = (...args: unknown[]) => consoleLogs.push(args.join(' '));

    const consoleErrors: string[] = [];
    const originalError = console.error;
    console.error = (...args: unknown[]) => consoleErrors.push(args.join(' '));

    let exitCode: number | undefined;
    const originalExit = process.exit;
    process.exit = ((code?: number) => {
      exitCode = code;
    }) as never;

    try {
      await program.parseAsync(['node', 'test', 'task', 'list', '--sort', 'invalid_field']);
    } finally {
      console.log = originalLog;
      console.error = originalError;
      process.exit = originalExit;
    }

    expect(exitCode).toBe(1);
    const output = consoleErrors.join('\n');
    expect(output).toContain('Invalid sort field');
  });

  it('should show error on invalid sort order', async () => {
    const consoleLogs: string[] = [];
    const originalLog = console.log;
    console.log = (...args: unknown[]) => consoleLogs.push(args.join(' '));

    const consoleErrors: string[] = [];
    const originalError = console.error;
    console.error = (...args: unknown[]) => consoleErrors.push(args.join(' '));

    let exitCode: number | undefined;
    const originalExit = process.exit;
    process.exit = ((code?: number) => {
      exitCode = code;
    }) as never;

    try {
      await program.parseAsync(['node', 'test', 'task', 'list', '--order', 'invalid_order']);
    } finally {
      console.log = originalLog;
      console.error = originalError;
      process.exit = originalExit;
    }

    expect(exitCode).toBe(1);
    const output = consoleErrors.join('\n');
    expect(output).toContain('Invalid sort order');
  });

  it('should default to created_at desc when no sort options provided (JSON)', async () => {
    const taskService = new TaskService();
    taskService.createTask({ title: 'First', status: 'ready' });
    taskService.createTask({ title: 'Second', status: 'ready' });

    const consoleLogs: string[] = [];
    const originalLog = console.log;
    console.log = (...args: unknown[]) => consoleLogs.push(args.join(' '));

    const originalExit = process.exit;
    process.exit = (() => {}) as never;

    try {
      await program.parseAsync(['node', 'test', 'task', 'list', '--json']);
    } finally {
      console.log = originalLog;
      process.exit = originalExit;
    }

    const parsed = JSON.parse(consoleLogs[0]);
    expect(parsed.sort).toBe('created_at');
    expect(parsed.order).toBe('desc');
    // Default: newest first
    expect(parsed.tasks[0].title).toBe('Second');
    expect(parsed.tasks[1].title).toBe('First');
  });

  it('should sort tasks by priority descending with --sort priority --order desc', async () => {
    const taskService = new TaskService();
    taskService.createTask({ title: 'Low Task', status: 'ready', priority: 'low' });
    taskService.createTask({ title: 'No Priority Task', status: 'ready' });
    taskService.createTask({ title: 'Critical Task', status: 'ready', priority: 'critical' });
    taskService.createTask({ title: 'High Task', status: 'ready', priority: 'high' });
    taskService.createTask({ title: 'Medium Task', status: 'ready', priority: 'medium' });

    const consoleLogs: string[] = [];
    const originalLog = console.log;
    console.log = (...args: unknown[]) => consoleLogs.push(args.join(' '));

    const originalExit = process.exit;
    process.exit = (() => {}) as never;

    try {
      await program.parseAsync(['node', 'test', 'task', 'list', '--sort', 'priority', '--order', 'desc', '--json']);
    } finally {
      console.log = originalLog;
      process.exit = originalExit;
    }

    const parsed = JSON.parse(consoleLogs[0]);
    expect(parsed.tasks).toHaveLength(5);
    expect(parsed.tasks[0].title).toBe('Critical Task');
    expect(parsed.tasks[1].title).toBe('High Task');
    expect(parsed.tasks[2].title).toBe('Medium Task');
    expect(parsed.tasks[3].title).toBe('Low Task');
    expect(parsed.tasks[4].title).toBe('No Priority Task');
    expect(parsed.sort).toBe('priority');
    expect(parsed.order).toBe('desc');
  });

  it('should sort tasks by priority ascending with --sort priority --order asc', async () => {
    const taskService = new TaskService();
    taskService.createTask({ title: 'Low Task', status: 'ready', priority: 'low' });
    taskService.createTask({ title: 'No Priority Task', status: 'ready' });
    taskService.createTask({ title: 'Critical Task', status: 'ready', priority: 'critical' });

    const consoleLogs: string[] = [];
    const originalLog = console.log;
    console.log = (...args: unknown[]) => consoleLogs.push(args.join(' '));

    const originalExit = process.exit;
    process.exit = (() => {}) as never;

    try {
      await program.parseAsync(['node', 'test', 'task', 'list', '--sort', 'priority', '--order', 'asc', '--json']);
    } finally {
      console.log = originalLog;
      process.exit = originalExit;
    }

    const parsed = JSON.parse(consoleLogs[0]);
    expect(parsed.tasks).toHaveLength(3);
    expect(parsed.tasks[0].title).toBe('No Priority Task');
    expect(parsed.tasks[1].title).toBe('Low Task');
    expect(parsed.tasks[2].title).toBe('Critical Task');
    expect(parsed.sort).toBe('priority');
    expect(parsed.order).toBe('asc');
  });

  it('should display assignees in console output when assignees is set', async () => {
    const taskService = new TaskService();
    taskService.createTask({ title: 'Assignees Display Task', status: 'ready', assignees: 'alice,bob' });

    const consoleLogs: string[] = [];
    const originalLog = console.log;
    console.log = (...args: unknown[]) => consoleLogs.push(args.join(' '));

    const originalExit = process.exit;
    process.exit = (() => {}) as never;

    try {
      await program.parseAsync(['node', 'test', 'task', 'list']);
    } finally {
      console.log = originalLog;
      process.exit = originalExit;
    }

    const output = consoleLogs.join('\n');
    expect(output).toContain('alice,bob');
  });

  it('should filter tasks by multiple statuses (comma-separated)', async () => {
    const taskService = new TaskService();
    taskService.createTask({ title: 'Ready Task', status: 'ready' });
    taskService.createTask({ title: 'Backlog Task', status: 'backlog' });
    taskService.createTask({ title: 'Done Task', status: 'done' });

    const consoleLogs: string[] = [];
    const originalLog = console.log;
    console.log = (...args: unknown[]) => consoleLogs.push(args.join(' '));
    const originalExit = process.exit;
    process.exit = (() => {}) as never;

    try {
      await program.parseAsync(['node', 'test', 'task', 'list', '--status', 'ready,backlog']);
    } finally {
      console.log = originalLog;
      process.exit = originalExit;
    }

    const output = consoleLogs.join('\n');
    expect(output).toContain('Ready Task');
    expect(output).toContain('Backlog Task');
    expect(output).not.toContain('Done Task');
  });

  it('should show error on invalid status in comma-separated list', async () => {
    const consoleLogs: string[] = [];
    const originalLog = console.log;
    console.log = (...args: unknown[]) => consoleLogs.push(args.join(' '));
    const consoleErrors: string[] = [];
    const originalError = console.error;
    console.error = (...args: unknown[]) => consoleErrors.push(args.join(' '));
    const originalExit = process.exit;
    let exitCode: number | undefined;
    process.exit = ((code: number) => {
      exitCode = code;
    }) as never;

    try {
      await program.parseAsync(['node', 'test', 'task', 'list', '--status', 'ready,invalid_status']);
    } finally {
      console.log = originalLog;
      console.error = originalError;
      process.exit = originalExit;
    }

    expect(exitCode).toBe(1);
    const output = consoleErrors.join('\n');
    expect(output).toContain('Invalid status');
  });

  it('should output JSON format with multiple statuses', async () => {
    const taskService = new TaskService();
    taskService.createTask({ title: 'Ready Task', status: 'ready' });
    taskService.createTask({ title: 'In Progress Task', status: 'in_progress' });
    taskService.createTask({ title: 'Done Task', status: 'done' });

    const consoleLogs: string[] = [];
    const originalLog = console.log;
    console.log = (...args: unknown[]) => consoleLogs.push(args.join(' '));
    const originalExit = process.exit;
    process.exit = (() => {}) as never;

    try {
      await program.parseAsync(['node', 'test', 'task', 'list', '--status', 'ready,in_progress', '--json']);
    } finally {
      console.log = originalLog;
      process.exit = originalExit;
    }

    const output = consoleLogs.join('\n');
    const jsonOutput = JSON.parse(output);
    expect(jsonOutput.totalCount).toBe(2);
    expect(jsonOutput.tasks.some((t: { status: string }) => t.status === 'ready')).toBe(true);
    expect(jsonOutput.tasks.some((t: { status: string }) => t.status === 'in_progress')).toBe(true);
    expect(jsonOutput.tasks.every((t: { status: string }) => t.status !== 'done')).toBe(true);
  });

  it('should have --dep-tree option', () => {
    const taskCommand = program.commands.find((cmd) => cmd.name() === 'task');
    const listCommand = taskCommand?.commands.find((cmd) => cmd.name() === 'list');

    const options = listCommand?.options || [];
    const optionNames = options.map((opt) => opt.long);

    expect(optionNames).toContain('--dep-tree');
  });

  it('should display dependency tree with --dep-tree option', async () => {
    const taskService = new TaskService();
    const taskBlockService = new TaskBlockService();

    const taskA = taskService.createTask({ title: 'Task A Blocker', status: 'ready' });
    const taskB = taskService.createTask({ title: 'Task B Blocked', status: 'ready' });
    taskBlockService.addBlock({ blocker_task_id: taskA.id, blocked_task_id: taskB.id });

    const consoleLogs: string[] = [];
    const originalLog = console.log;
    console.log = (...args: unknown[]) => consoleLogs.push(args.join(' '));
    const originalExit = process.exit;
    process.exit = (() => {}) as never;

    try {
      await program.parseAsync(['node', 'test', 'task', 'list', '--dep-tree']);
    } finally {
      console.log = originalLog;
      process.exit = originalExit;
    }

    const output = consoleLogs.join('\n');
    expect(output).toContain('dependency tree view');
    expect(output).toContain('Task A Blocker');
    expect(output).toContain('Task B Blocked');
  });

  it('should show blocker as root and blocked as child in dep-tree', async () => {
    const taskService = new TaskService();
    const taskBlockService = new TaskBlockService();

    const blocker = taskService.createTask({ title: 'Root Blocker', status: 'ready' });
    const blocked = taskService.createTask({ title: 'Blocked Child', status: 'backlog' });
    taskBlockService.addBlock({ blocker_task_id: blocker.id, blocked_task_id: blocked.id });

    const consoleLogs: string[] = [];
    const originalLog = console.log;
    console.log = (...args: unknown[]) => consoleLogs.push(args.join(' '));
    const originalExit = process.exit;
    process.exit = (() => {}) as never;

    try {
      await program.parseAsync(['node', 'test', 'task', 'list', '--dep-tree']);
    } finally {
      console.log = originalLog;
      process.exit = originalExit;
    }

    const output = consoleLogs.join('\n');
    // Root blocker should appear; blocked child should appear indented beneath it
    expect(output).toContain('Root Blocker');
    expect(output).toContain('Blocked Child');
  });

  it('should output dep-tree JSON with --dep-tree --json options', async () => {
    const taskService = new TaskService();
    const taskBlockService = new TaskBlockService();

    const taskA = taskService.createTask({ title: 'Dep Root', status: 'ready' });
    const taskB = taskService.createTask({ title: 'Dep Child', status: 'ready' });
    taskBlockService.addBlock({ blocker_task_id: taskA.id, blocked_task_id: taskB.id });

    const consoleLogs: string[] = [];
    const originalLog = console.log;
    console.log = (...args: unknown[]) => consoleLogs.push(args.join(' '));

    const originalExit = process.exit;
    process.exit = (() => {}) as never;

    try {
      await program.parseAsync(['node', 'test', 'task', 'list', '--dep-tree', '--json']);
    } finally {
      console.log = originalLog;
      process.exit = originalExit;
    }

    const parsed = JSON.parse(consoleLogs[0]);
    expect(parsed.viewMode).toBe('dep-tree');
    expect(parsed.tasks).toBeDefined();

    // Task A (blocker) should be a root with Task B as a child in blocks
    const rootTask = parsed.tasks.find((t: { title: string }) => t.title === 'Dep Root');
    expect(rootTask).toBeDefined();
    expect(rootTask.blocks).toHaveLength(1);
    expect(rootTask.blocks[0].title).toBe('Dep Child');
  });

  it('should display multi-level dependency chain in dep-tree', async () => {
    const taskService = new TaskService();
    const taskBlockService = new TaskBlockService();

    const taskA = taskService.createTask({ title: 'Chain A', status: 'ready' });
    const taskB = taskService.createTask({ title: 'Chain B', status: 'ready' });
    const taskC = taskService.createTask({ title: 'Chain C', status: 'ready' });
    taskBlockService.addBlock({ blocker_task_id: taskA.id, blocked_task_id: taskB.id });
    taskBlockService.addBlock({ blocker_task_id: taskB.id, blocked_task_id: taskC.id });

    const consoleLogs: string[] = [];
    const originalLog = console.log;
    console.log = (...args: unknown[]) => consoleLogs.push(args.join(' '));

    const originalExit = process.exit;
    process.exit = (() => {}) as never;

    try {
      await program.parseAsync(['node', 'test', 'task', 'list', '--dep-tree', '--json']);
    } finally {
      console.log = originalLog;
      process.exit = originalExit;
    }

    const parsed = JSON.parse(consoleLogs[0]);
    const rootTask = parsed.tasks.find((t: { title: string }) => t.title === 'Chain A');
    expect(rootTask).toBeDefined();
    expect(rootTask.blocks).toHaveLength(1);
    expect(rootTask.blocks[0].title).toBe('Chain B');
    expect(rootTask.blocks[0].blocks).toHaveLength(1);
    expect(rootTask.blocks[0].blocks[0].title).toBe('Chain C');
  });

  it('should show tasks without block relationships as standalone roots in dep-tree', async () => {
    const taskService = new TaskService();
    const taskBlockService = new TaskBlockService();

    taskService.createTask({ title: 'Standalone Task', status: 'ready' });
    const taskB = taskService.createTask({ title: 'Blocker Task', status: 'ready' });
    const taskC = taskService.createTask({ title: 'Blocked Task', status: 'ready' });
    taskBlockService.addBlock({ blocker_task_id: taskB.id, blocked_task_id: taskC.id });

    const consoleLogs: string[] = [];
    const originalLog = console.log;
    console.log = (...args: unknown[]) => consoleLogs.push(args.join(' '));

    const originalExit = process.exit;
    process.exit = (() => {}) as never;

    try {
      await program.parseAsync(['node', 'test', 'task', 'list', '--dep-tree', '--json']);
    } finally {
      console.log = originalLog;
      process.exit = originalExit;
    }

    const parsed = JSON.parse(consoleLogs[0]);
    // Standalone Task should be a root (not blocked by anyone)
    const standalone = parsed.tasks.find((t: { title: string }) => t.title === 'Standalone Task');
    expect(standalone).toBeDefined();
    expect(standalone.blocks).toHaveLength(0);

    // Blocker Task should be a root with Blocked Task as child
    const blocker = parsed.tasks.find((t: { title: string }) => t.title === 'Blocker Task');
    expect(blocker).toBeDefined();
    expect(blocker.blocks).toHaveLength(1);

    // Blocked Task should NOT be a root
    const blocked = parsed.tasks.find((t: { title: string }) => t.title === 'Blocked Task');
    expect(blocked).toBeUndefined();
  });

  it('should NOT display [child] label in dep-tree', async () => {
    const taskService = new TaskService();

    const parentTask = taskService.createTask({ title: 'Parent Task', status: 'ready' });
    taskService.createTask({
      title: 'Child Task',
      status: 'backlog',
      parent_id: parentTask.id,
    });

    const consoleLogs: string[] = [];
    const originalLog = console.log;
    console.log = (...args: unknown[]) => consoleLogs.push(args.join(' '));
    const originalExit = process.exit;
    process.exit = (() => {}) as never;

    try {
      await program.parseAsync(['node', 'test', 'task', 'list', '--dep-tree']);
    } finally {
      console.log = originalLog;
      process.exit = originalExit;
    }

    const output = consoleLogs.join('\n');
    expect(output).toContain('Parent Task');
    expect(output).not.toContain('[child]');
  });

  it('should display only [blocks] relationships in dep-tree (not [child])', async () => {
    const taskService = new TaskService();
    const taskBlockService = new TaskBlockService();

    const taskA = taskService.createTask({ title: 'Task A (blocker)', status: 'ready' });
    const taskB = taskService.createTask({ title: 'Task B (blocked)', status: 'ready' });
    taskService.createTask({
      title: 'Task A-1 (child)',
      status: 'backlog',
      parent_id: taskA.id,
    });

    taskBlockService.addBlock({ blocker_task_id: taskA.id, blocked_task_id: taskB.id });

    const consoleLogs: string[] = [];
    const originalLog = console.log;
    console.log = (...args: unknown[]) => consoleLogs.push(args.join(' '));
    const originalExit = process.exit;
    process.exit = (() => {}) as never;

    try {
      await program.parseAsync(['node', 'test', 'task', 'list', '--dep-tree']);
    } finally {
      console.log = originalLog;
      process.exit = originalExit;
    }

    const output = consoleLogs.join('\n');
    expect(output).toContain('Task A (blocker)');
    expect(output).toContain('Task B (blocked)');
    expect(output).toContain('[blocks]');
    expect(output).not.toContain('[child]');
  });

  it('should output only blocking relationships in dep-tree JSON (no children field)', async () => {
    const taskService = new TaskService();
    const taskBlockService = new TaskBlockService();

    const taskA = taskService.createTask({ title: 'Task A Root', status: 'ready' });
    const taskB = taskService.createTask({ title: 'Task B Blocked', status: 'ready' });
    taskService.createTask({
      title: 'Task A-1 Child',
      status: 'backlog',
      parent_id: taskA.id,
    });

    taskBlockService.addBlock({ blocker_task_id: taskA.id, blocked_task_id: taskB.id });

    const consoleLogs: string[] = [];
    const originalLog = console.log;
    console.log = (...args: unknown[]) => consoleLogs.push(args.join(' '));
    const originalExit = process.exit;
    process.exit = (() => {}) as never;

    try {
      await program.parseAsync(['node', 'test', 'task', 'list', '--dep-tree', '--json']);
    } finally {
      console.log = originalLog;
      process.exit = originalExit;
    }

    const parsed = JSON.parse(consoleLogs[0]);
    expect(parsed.viewMode).toBe('dep-tree');

    const rootTask = parsed.tasks.find((t: { title: string }) => t.title === 'Task A Root');
    expect(rootTask).toBeDefined();
    expect(rootTask.blocks).toHaveLength(1);
    expect(rootTask.blocks[0].title).toBe('Task B Blocked');
    expect(rootTask.children).toBeUndefined();
  });

  it('should show tasks with parent_id at root level in dep-tree if not blocked', async () => {
    const taskService = new TaskService();

    const parentTask = taskService.createTask({ title: 'Root Parent', status: 'ready' });
    taskService.createTask({
      title: 'Child Task With Parent',
      status: 'backlog',
      parent_id: parentTask.id,
    });

    const consoleLogs: string[] = [];
    const originalLog = console.log;
    console.log = (...args: unknown[]) => consoleLogs.push(args.join(' '));
    const originalExit = process.exit;
    process.exit = (() => {}) as never;

    try {
      await program.parseAsync(['node', 'test', 'task', 'list', '--dep-tree', '--json']);
    } finally {
      console.log = originalLog;
      process.exit = originalExit;
    }

    const parsed = JSON.parse(consoleLogs[0]);
    // Both parent and child should be at root level since neither is blocked by another task
    const titles = parsed.tasks.map((t: { title: string }) => t.title);
    expect(titles).toContain('Root Parent');
    expect(titles).toContain('Child Task With Parent');
    // No children field on dep-tree nodes
    parsed.tasks.forEach((t: { children?: unknown }) => {
      expect(t.children).toBeUndefined();
    });
  });

  it('should have --priority option', () => {
    const taskCommand = program.commands.find((cmd) => cmd.name() === 'task');
    const listCommand = taskCommand?.commands.find((cmd) => cmd.name() === 'list');

    const options = listCommand?.options || [];
    const optionNames = options.map((opt) => opt.long);

    expect(optionNames).toContain('--priority');
  });

  it('should filter tasks by single priority', async () => {
    const taskService = new TaskService();
    taskService.createTask({ title: 'High Priority Task', status: 'ready', priority: 'high' });
    taskService.createTask({ title: 'Low Priority Task', status: 'ready', priority: 'low' });
    taskService.createTask({ title: 'No Priority Task', status: 'ready' });

    const consoleLogs: string[] = [];
    const originalLog = console.log;
    console.log = (...args: unknown[]) => consoleLogs.push(args.join(' '));
    const originalExit = process.exit;
    process.exit = (() => {}) as never;

    try {
      await program.parseAsync(['node', 'test', 'task', 'list', '--priority', 'high']);
    } finally {
      console.log = originalLog;
      process.exit = originalExit;
    }

    const output = consoleLogs.join('\n');
    expect(output).toContain('High Priority Task');
    expect(output).not.toContain('Low Priority Task');
    expect(output).not.toContain('No Priority Task');
  });

  it('should filter tasks by multiple priorities (comma-separated)', async () => {
    const taskService = new TaskService();
    taskService.createTask({ title: 'Critical Task', status: 'ready', priority: 'critical' });
    taskService.createTask({ title: 'High Task', status: 'ready', priority: 'high' });
    taskService.createTask({ title: 'Medium Task', status: 'ready', priority: 'medium' });
    taskService.createTask({ title: 'Low Task', status: 'ready', priority: 'low' });

    const consoleLogs: string[] = [];
    const originalLog = console.log;
    console.log = (...args: unknown[]) => consoleLogs.push(args.join(' '));
    const originalExit = process.exit;
    process.exit = (() => {}) as never;

    try {
      await program.parseAsync(['node', 'test', 'task', 'list', '--priority', 'critical,high']);
    } finally {
      console.log = originalLog;
      process.exit = originalExit;
    }

    const output = consoleLogs.join('\n');
    expect(output).toContain('Critical Task');
    expect(output).toContain('High Task');
    expect(output).not.toContain('Medium Task');
    expect(output).not.toContain('Low Task');
  });

  it('should show error on invalid priority', async () => {
    const consoleLogs: string[] = [];
    const originalLog = console.log;
    console.log = (...args: unknown[]) => consoleLogs.push(args.join(' '));
    const consoleErrors: string[] = [];
    const originalError = console.error;
    console.error = (...args: unknown[]) => consoleErrors.push(args.join(' '));
    let exitCode: number | undefined;
    const originalExit = process.exit;
    process.exit = ((code?: number) => {
      exitCode = code;
    }) as never;

    try {
      await program.parseAsync(['node', 'test', 'task', 'list', '--priority', 'invalid_priority']);
    } finally {
      console.log = originalLog;
      console.error = originalError;
      process.exit = originalExit;
    }

    expect(exitCode).toBe(1);
    const output = consoleErrors.join('\n');
    expect(output).toContain('Invalid priority');
  });

  it('should include priority in JSON output filters', async () => {
    const taskService = new TaskService();
    taskService.createTask({ title: 'High Task JSON', status: 'ready', priority: 'high' });

    const consoleLogs: string[] = [];
    const originalLog = console.log;
    console.log = (...args: unknown[]) => consoleLogs.push(args.join(' '));
    const originalExit = process.exit;
    process.exit = (() => {}) as never;

    try {
      await program.parseAsync(['node', 'test', 'task', 'list', '--priority', 'high', '--json']);
    } finally {
      console.log = originalLog;
      process.exit = originalExit;
    }

    const parsed = JSON.parse(consoleLogs[0]);
    expect(parsed.filters.priority).toBe('high');
    expect(parsed.tasks).toHaveLength(1);
    expect(parsed.tasks[0].title).toBe('High Task JSON');
  });

  it('should include priority filter in empty JSON output', async () => {
    const consoleLogs: string[] = [];
    const originalLog = console.log;
    console.log = (...args: unknown[]) => consoleLogs.push(args.join(' '));
    const originalExit = process.exit;
    process.exit = (() => {}) as never;

    try {
      await program.parseAsync(['node', 'test', 'task', 'list', '--priority', 'critical', '--json']);
    } finally {
      console.log = originalLog;
      process.exit = originalExit;
    }

    const parsed = JSON.parse(consoleLogs[0]);
    expect(parsed.totalCount).toBe(0);
    expect(parsed.filters.priority).toBe('critical');
    expect(parsed.tasks).toHaveLength(0);
  });

  it('should have --archived option', () => {
    const taskCommand = program.commands.find((cmd) => cmd.name() === 'task');
    const listCommand = taskCommand?.commands.find((cmd) => cmd.name() === 'list');

    const options = listCommand?.options || [];
    const optionNames = options.map((opt) => opt.long);

    expect(optionNames).toContain('--archived');
  });

  it('should not show archived tasks by default', async () => {
    const taskService = new TaskService();
    taskService.createTask({ title: 'Active Task', status: 'ready' });
    const archivedTask = taskService.createTask({ title: 'Archived Task', status: 'done' });
    taskService.archiveTasksBefore(new Date(Date.now() + 1000).toISOString(), ['done']);

    const consoleLogs: string[] = [];
    const originalLog = console.log;
    console.log = (...args: unknown[]) => consoleLogs.push(args.join(' '));
    const originalExit = process.exit;
    process.exit = (() => {}) as never;

    try {
      await program.parseAsync(['node', 'test', 'task', 'list', '--all']);
    } finally {
      console.log = originalLog;
      process.exit = originalExit;
    }

    const output = consoleLogs.join('\n');
    expect(output).toContain('Active Task');
    expect(output).not.toContain('Archived Task');
    void archivedTask;
  });

  it('should show archived tasks with --archived flag', async () => {
    const taskService = new TaskService();
    taskService.createTask({ title: 'Active Task', status: 'ready' });
    taskService.createTask({ title: 'Done Task For Archive', status: 'done' });
    taskService.archiveTasksBefore(new Date(Date.now() + 1000).toISOString(), ['done']);

    const consoleLogs: string[] = [];
    const originalLog = console.log;
    console.log = (...args: unknown[]) => consoleLogs.push(args.join(' '));
    const originalExit = process.exit;
    process.exit = (() => {}) as never;

    try {
      await program.parseAsync(['node', 'test', 'task', 'list', '--archived', '--json']);
    } finally {
      console.log = originalLog;
      process.exit = originalExit;
    }

    const parsed = JSON.parse(consoleLogs[0]);
    const titles = parsed.tasks.map((t: { title: string }) => t.title);
    expect(titles).toContain('Active Task');
    expect(titles).toContain('Done Task For Archive');
  });

  it('should filter tasks by an existing numeric tag ID', async () => {
    const taskService = new TaskService();
    const tagService = new TagService();
    const taskTagService = new TaskTagService();

    const tagged = taskService.createTask({ title: 'Tagged Task', status: 'ready' });
    taskService.createTask({ title: 'Untagged Task', status: 'ready' });
    const tag = tagService.createTag({ name: 'bug' });
    taskTagService.addTagToTask({ task_id: tagged.id, tag_id: tag.id });

    const consoleLogs: string[] = [];
    const originalLog = console.log;
    console.log = (...args: unknown[]) => consoleLogs.push(args.join(' '));
    const originalExit = process.exit;
    process.exit = (() => {}) as never;

    try {
      await program.parseAsync(['node', 'test', 'task', 'list', '--tag', String(tag.id)]);
    } finally {
      console.log = originalLog;
      process.exit = originalExit;
    }

    const output = consoleLogs.join('\n');
    expect(output).toContain('Tagged Task');
    expect(output).not.toContain('Untagged Task');
  });

  it('should filter tasks by an existing tag name', async () => {
    const taskService = new TaskService();
    const tagService = new TagService();
    const taskTagService = new TaskTagService();

    const tagged = taskService.createTask({ title: 'Feature Task', status: 'ready' });
    taskService.createTask({ title: 'Other Task', status: 'ready' });
    const tag = tagService.createTag({ name: 'feature' });
    taskTagService.addTagToTask({ task_id: tagged.id, tag_id: tag.id });

    const consoleLogs: string[] = [];
    const originalLog = console.log;
    console.log = (...args: unknown[]) => consoleLogs.push(args.join(' '));
    const originalExit = process.exit;
    process.exit = (() => {}) as never;

    try {
      await program.parseAsync(['node', 'test', 'task', 'list', '--tag', 'feature']);
    } finally {
      console.log = originalLog;
      process.exit = originalExit;
    }

    const output = consoleLogs.join('\n');
    expect(output).toContain('Feature Task');
    expect(output).not.toContain('Other Task');
  });

  it('should show error when filtering by a non-existent numeric tag ID', async () => {
    const consoleLogs: string[] = [];
    const originalLog = console.log;
    console.log = (...args: unknown[]) => consoleLogs.push(args.join(' '));

    const consoleErrors: string[] = [];
    const originalError = console.error;
    console.error = (...args: unknown[]) => consoleErrors.push(args.join(' '));

    let exitCode: number | undefined;
    const originalExit = process.exit;
    process.exit = ((code?: number) => {
      exitCode = code;
    }) as never;

    try {
      await program.parseAsync(['node', 'test', 'task', 'list', '--tag', '999999']);
    } finally {
      console.log = originalLog;
      console.error = originalError;
      process.exit = originalExit;
    }

    expect(exitCode).toBe(1);
    const output = consoleErrors.join('\n');
    expect(output).toContain('Tag with ID "999999" not found');
  });

  it('should show error when filtering by a non-existent tag name', async () => {
    const consoleLogs: string[] = [];
    const originalLog = console.log;
    console.log = (...args: unknown[]) => consoleLogs.push(args.join(' '));

    const consoleErrors: string[] = [];
    const originalError = console.error;
    console.error = (...args: unknown[]) => consoleErrors.push(args.join(' '));

    let exitCode: number | undefined;
    const originalExit = process.exit;
    process.exit = ((code?: number) => {
      exitCode = code;
    }) as never;

    try {
      await program.parseAsync(['node', 'test', 'task', 'list', '--tag', 'nonexistent-tag']);
    } finally {
      console.log = originalLog;
      console.error = originalError;
      process.exit = originalExit;
    }

    expect(exitCode).toBe(1);
    const output = consoleErrors.join('\n');
    expect(output).toContain('Tag with name "nonexistent-tag" not found');
  });

  it('should resolve a digit-leading tag name by name, not a truncated numeric ID', async () => {
    const taskService = new TaskService();
    const tagService = new TagService();
    const taskTagService = new TaskTagService();

    const tagged = taskService.createTask({ title: 'Release Task', status: 'ready' });
    taskService.createTask({ title: 'Non Release Task', status: 'ready' });
    const tag = tagService.createTag({ name: '2024release' });
    taskTagService.addTagToTask({ task_id: tagged.id, tag_id: tag.id });

    const consoleLogs: string[] = [];
    const originalLog = console.log;
    console.log = (...args: unknown[]) => consoleLogs.push(args.join(' '));
    const originalExit = process.exit;
    process.exit = (() => {}) as never;

    try {
      await program.parseAsync(['node', 'test', 'task', 'list', '--tag', '2024release']);
    } finally {
      console.log = originalLog;
      process.exit = originalExit;
    }

    const output = consoleLogs.join('\n');
    expect(output).toContain('Release Task');
    expect(output).not.toContain('Non Release Task');
  });

  it('should filter tasks by single --meta key=value', async () => {
    const taskService = new TaskService();
    const metadataService = new MetadataService();

    const task1 = taskService.createTask({ title: 'Task in Prod', status: 'ready' });
    const task2 = taskService.createTask({ title: 'Task in Staging', status: 'ready' });

    metadataService.setMetadata({ task_id: task1.id, key: 'env', value: 'production' });
    metadataService.setMetadata({ task_id: task2.id, key: 'env', value: 'staging' });

    const consoleLogs: string[] = [];
    const originalLog = console.log;
    console.log = (...args: unknown[]) => consoleLogs.push(args.join(' '));
    const originalExit = process.exit;
    process.exit = (() => {}) as never;

    try {
      await program.parseAsync(['node', 'test', 'task', 'list', '--meta', 'env=production']);
    } finally {
      console.log = originalLog;
      process.exit = originalExit;
    }

    const output = consoleLogs.join('\n');
    expect(output).toContain('Task in Prod');
    expect(output).not.toContain('Task in Staging');
  });

  it('should filter tasks by multiple repeatable --meta key=value options (AND logic)', async () => {
    const taskService = new TaskService();
    const metadataService = new MetadataService();

    const task1 = taskService.createTask({ title: 'Task Prod Backend', status: 'ready' });
    const task2 = taskService.createTask({ title: 'Task Prod Frontend', status: 'ready' });
    const task3 = taskService.createTask({ title: 'Task Staging Backend', status: 'ready' });

    metadataService.setMetadata({ task_id: task1.id, key: 'env', value: 'production' });
    metadataService.setMetadata({ task_id: task1.id, key: 'team', value: 'backend' });

    metadataService.setMetadata({ task_id: task2.id, key: 'env', value: 'production' });
    metadataService.setMetadata({ task_id: task2.id, key: 'team', value: 'frontend' });

    metadataService.setMetadata({ task_id: task3.id, key: 'env', value: 'staging' });
    metadataService.setMetadata({ task_id: task3.id, key: 'team', value: 'backend' });

    const consoleLogs: string[] = [];
    const originalLog = console.log;
    console.log = (...args: unknown[]) => consoleLogs.push(args.join(' '));
    const originalExit = process.exit;
    process.exit = (() => {}) as never;

    try {
      await program.parseAsync(['node', 'test', 'task', 'list', '--meta', 'env=production', '--meta', 'team=backend']);
    } finally {
      console.log = originalLog;
      process.exit = originalExit;
    }

    const output = consoleLogs.join('\n');
    expect(output).toContain('Task Prod Backend');
    expect(output).not.toContain('Task Prod Frontend');
    expect(output).not.toContain('Task Staging Backend');
  });

  it('should error when --meta argument does not contain "="', async () => {
    const consoleErrors: string[] = [];
    const originalError = console.error;
    console.error = (...args: unknown[]) => consoleErrors.push(args.join(' '));

    const originalLog = console.log;
    console.log = () => {};

    let exitCode: number | undefined;
    const originalExit = process.exit;
    process.exit = ((code?: number) => {
      exitCode = code;
    }) as never;

    try {
      await program.parseAsync(['node', 'test', 'task', 'list', '--meta', 'invalid_no_equal']);
    } finally {
      console.log = originalLog;
      console.error = originalError;
      process.exit = originalExit;
    }

    expect(exitCode).toBe(1);
    const output = consoleErrors.join('\n');
    expect(output).toContain('Invalid metadata filter: invalid_no_equal');
    expect(output).toContain('Format must be key=value');
  });

  it('should filter tasks by --unblocked', async () => {
    const taskService = new TaskService();
    const taskBlockService = new TaskBlockService();

    const blocker = taskService.createTask({ title: 'Active Blocker', status: 'in_progress' });
    const blockedTask = taskService.createTask({ title: 'Blocked Task', status: 'ready' });
    taskService.createTask({ title: 'Free Task', status: 'ready' });

    taskBlockService.addBlock({ blocker_task_id: blocker.id, blocked_task_id: blockedTask.id });

    const consoleLogs: string[] = [];
    const originalLog = console.log;
    console.log = (...args: unknown[]) => consoleLogs.push(args.join(' '));
    const originalExit = process.exit;
    process.exit = (() => {}) as never;

    try {
      await program.parseAsync(['node', 'test', 'task', 'list', '--unblocked']);
    } finally {
      console.log = originalLog;
      process.exit = originalExit;
    }

    const output = consoleLogs.join('\n');
    expect(output).toContain('Free Task');
    expect(output).not.toContain('Blocked Task');
  });

  it('should include meta and unblocked in JSON output filters', async () => {
    const taskService = new TaskService();
    const metadataService = new MetadataService();

    const task = taskService.createTask({ title: 'JSON Meta Task', status: 'ready' });
    metadataService.setMetadata({ task_id: task.id, key: 'env', value: 'production' });

    const consoleLogs: string[] = [];
    const originalLog = console.log;
    console.log = (...args: unknown[]) => consoleLogs.push(args.join(' '));
    const originalExit = process.exit;
    process.exit = (() => {}) as never;

    try {
      await program.parseAsync(['node', 'test', 'task', 'list', '--meta', 'env=production', '--unblocked', '--json']);
    } finally {
      console.log = originalLog;
      process.exit = originalExit;
    }

    expect(consoleLogs.length).toBeGreaterThan(0);
    const parsed = JSON.parse(consoleLogs[0]);
    expect(parsed.filters.meta).toEqual(['env=production']);
    expect(parsed.filters.unblocked).toBe(true);
  });

  describe('children summary', () => {
    async function run(args: string[]): Promise<string> {
      const logs: string[] = [];
      const originalLog = console.log;
      console.log = (...a: unknown[]) => logs.push(a.join(' '));
      const originalExit = process.exit;
      process.exit = (() => {}) as never;
      try {
        await program.parseAsync(['node', 'test', 'task', 'list', ...args]);
      } finally {
        console.log = originalLog;
        process.exit = originalExit;
      }
      return logs.join('\n');
    }

    function seed() {
      const ts = new TaskService();
      const parent = ts.createTask({ title: 'Parent', status: 'in_progress' });
      ts.createTask({ title: 'C1', status: 'done', parent_id: parent.id });
      ts.createTask({ title: 'C2', status: 'done', parent_id: parent.id });
      ts.createTask({ title: 'C3', status: 'closed', parent_id: parent.id });
      ts.createTask({ title: 'C4', status: 'backlog', parent_id: parent.id });
      const archived = ts.createTask({ title: 'C5', status: 'done', parent_id: parent.id });
      getDatabase().exec(`UPDATE tasks SET is_archived = 1 WHERE id = ${archived.id}`);
      ts.createTask({ title: 'Leaf', status: 'ready' });
      return parent;
    }

    it('prints a Children line only for tasks that have children', async () => {
      const parent = seed();
      const output = stripVTControlCharacters(await run([]));
      const rowsWithChildren = output.split(/─{10,}/).filter((row) => row.includes('Children:'));
      expect(rowsWithChildren).toHaveLength(1);
      expect(rowsWithChildren[0].trimStart().startsWith(`[${parent.id}] Parent`)).toBe(true);
      expect(rowsWithChildren[0]).toContain('Children: 4 (backlog 1, done 2, closed 1)');
    });

    it('adds children to JSON for parents only, leaving other tasks unchanged', async () => {
      const parent = seed();
      const parsed = JSON.parse(await run(['--json']));
      const byTitle = Object.fromEntries(parsed.tasks.map((t: { title: string }) => [t.title, t]));
      expect(byTitle['Parent'].children).toEqual({
        total: 4,
        by_status: { backlog: 1, done: 2, closed: 1 },
        completed: 3,
      });
      expect(byTitle['Leaf']).not.toHaveProperty('children');
      expect(byTitle['C4']).not.toHaveProperty('children');
      expect(byTitle['C4'].parent_id).toBe(parent.id);
    });

    it('counts direct children only, not grandchildren', async () => {
      const ts = new TaskService();
      const parent = ts.createTask({ title: 'Parent', status: 'in_progress' });
      const child = ts.createTask({ title: 'Child', status: 'ready', parent_id: parent.id });
      ts.createTask({ title: 'Grandchild', status: 'done', parent_id: child.id });
      const parsed = JSON.parse(await run(['--json']));
      const byTitle = Object.fromEntries(parsed.tasks.map((t: { title: string }) => [t.title, t]));
      expect(byTitle['Parent'].children).toEqual({ total: 1, by_status: { ready: 1 }, completed: 0 });
      expect(byTitle['Child'].children).toEqual({ total: 1, by_status: { done: 1 }, completed: 1 });
    });

    it('is not affected by status filters that hide the children', async () => {
      seed();
      const parsed = JSON.parse(await run(['--json', '--status', 'in_progress']));
      expect(parsed.tasks).toHaveLength(1);
      expect(parsed.tasks[0].children.total).toBe(4);
    });

    it('does not change --tree JSON', async () => {
      seed();
      const parsed = JSON.parse(await run(['--json', '--tree']));
      const parent = parsed.tasks.find((t: { title: string }) => t.title === 'Parent');
      expect(parent.children.map((c: { title: string }) => c.title)).toEqual(['C1', 'C2', 'C3', 'C4']);
      expect(JSON.stringify(parsed)).not.toContain('"by_status"');
    });
  });
});
