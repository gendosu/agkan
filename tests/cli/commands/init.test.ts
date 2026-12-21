/**
 * Tests for init command handler
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { Command } from 'commander';
import fs from 'fs';
import path from 'path';
import { setupInitCommand } from '../../../src/cli/commands/init';
import { createProgram } from '../../helpers/command-test-utils';

vi.mock('../../../src/db/config', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../src/db/config')>();
  return {
    ...actual,
    getConfigFileName: vi.fn(() => '.agkan.yml'),
    getDefaultDirName: vi.fn(() => '.agkan'),
  };
});

import { getConfigFileName, getDefaultDirName } from '../../../src/db/config';

const mockGetConfigFileName = vi.mocked(getConfigFileName);
const mockGetDefaultDirName = vi.mocked(getDefaultDirName);

describe('setupInitCommand', () => {
  let program: Command;
  let logs: string[];
  let originalLog: typeof console.log;
  let originalCwd: typeof process.cwd;
  let tmpDir: string;

  beforeEach(() => {
    vi.clearAllMocks();
    mockGetConfigFileName.mockReturnValue('.agkan.yml');
    mockGetDefaultDirName.mockReturnValue('.agkan');
    program = createProgram(setupInitCommand);

    logs = [];
    originalLog = console.log;
    console.log = (...args: unknown[]) => logs.push(args.join(' '));

    // Create a temporary directory for each test
    tmpDir = fs.mkdtempSync(path.join('/tmp', 'agkan-init-test-'));

    originalCwd = process.cwd;
    process.cwd = () => tmpDir;
  });

  afterEach(() => {
    console.log = originalLog;
    process.cwd = originalCwd;

    // Clean up temporary directory
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('documents WAL default and DELETE override in the generated template', async () => {
    await program.parseAsync(['node', 'agkan', 'init']);
    const content = fs.readFileSync(path.join(tmpDir, '.agkan.yml'), 'utf8');
    expect(content).toContain('#   journalMode: wal');
    expect(content).toContain('network filesystems');
  });

  it('should register the init command', () => {
    const initCommand = program.commands.find((cmd) => cmd.name() === 'init');
    expect(initCommand).toBeDefined();
    expect(initCommand?.description()).toBe('Initialize agkan configuration and data directory');
  });

  it('should create .agkan.yml when it does not exist', async () => {
    await program.parseAsync(['node', 'test', 'init']);

    const configPath = path.join(tmpDir, '.agkan.yml');
    expect(fs.existsSync(configPath)).toBe(true);
  });

  it('should create .agkan directory when it does not exist', async () => {
    await program.parseAsync(['node', 'test', 'init']);

    const dirPath = path.join(tmpDir, '.agkan');
    expect(fs.existsSync(dirPath)).toBe(true);
    expect(fs.statSync(dirPath).isDirectory()).toBe(true);
  });

  it('should write default config content to .agkan.yml', async () => {
    await program.parseAsync(['node', 'test', 'init']);

    const configPath = path.join(tmpDir, '.agkan.yml');
    const content = fs.readFileSync(configPath, 'utf8');
    expect(content).toContain('path:');
    expect(content).toContain('.agkan/data.db');
    expect(content).toContain('version: 2');
    expect(content).toContain('planning:\n    agent: claude\n    model: fable\n    effort: high');
    expect(content).toContain('run:\n    agent: codex\n    model: gpt-6-astra\n    effort: high');
    expect(content).toContain('# modelCatalog:');
    expect(content).toContain('#     model: claude-opus-5-6\n#     efforts: [low, medium, high, xhigh, max]');
    expect(content).toContain('#     model: claude-sonnet-5-6\n#     efforts: [low, medium, high, xhigh, max]');
    expect(content).toContain('cli: agy');
    expect(content).toContain('#     model: gemini-4-hydrogen\n#     efforts: [low, medium, high, xhigh]');
    expect(content).toContain('#     model: gemini-pro-orchestrator-g1-pro\n#     efforts: []');
    expect(content).toContain('#     model: claude-opus-5-5\n#     efforts: [low, medium, high]');
    expect(content).toContain('#     model: claude-sonnet-5-5\n#     efforts: [low, medium, high]');
    expect(content).toContain('cli: grok');
    expect(content).toContain('#     model: grok-4.7\n#     efforts: [low, medium, high, xhigh]');
    expect(content).toContain('#     model: grok-4.7-build-fast\n#     efforts: [low, medium, high, xhigh]');
    expect(content).toContain(
      '#     model: gpt-6.3-astra\n#     efforts: [low, medium, high, xhigh, max, ultra, persistent]'
    );
    expect(content).toContain('#     model: gpt-6.2-sol\n#     efforts: [low, medium, high, xhigh, max, ultra]');
    expect(content).toContain('#     model: gpt-6.2-astra\n#     efforts: [low, medium, high, xhigh, max, ultra]');
    expect(content).toContain('#     model: gpt-6.1-terra\n#     efforts: [low, medium, high, xhigh, max, ultra]');
    expect(content).toContain('#     model: gpt-6.1-sol\n#     efforts: [low, medium, high, xhigh, max, ultra]');
    expect(content).toContain('#     model: gpt-6-sol\n#     efforts: [low, medium, high, xhigh, max, ultra]');
    expect(content).toContain('#     model: gpt-6-luna\n#     efforts: [low, medium, high, xhigh, max]');
  });

  it('should display success messages after creation', async () => {
    await program.parseAsync(['node', 'test', 'init']);

    expect(logs.some((l) => l.includes('.agkan.yml'))).toBe(true);
    expect(logs.some((l) => l.includes('.agkan'))).toBe(true);
  });

  it('documents Codex sandboxed automatic review and explicit permission modes in the generated config', async () => {
    await program.parseAsync(['node', 'test', 'init']);
    const content = fs.readFileSync(path.join(tmpDir, '.agkan.yml'), 'utf8');
    expect(content).toContain('Codex unset/auto: on-request + approvals_reviewer="auto_review" + workspace-write');
    expect(content).toContain('sandbox_workspace_write.network_access=true');
    expect(content).toContain(
      'Codex default/acceptEdits/other values: on-request + workspace-write; preserve the configured reviewer'
    );
    expect(content).toContain('Codex dontAsk: never + workspace-write (no automatic approval review)');
    expect(content).toContain('Codex plan: never + read-only (no reviewer or workspace-write network override)');
    expect(content).toContain(
      'Only explicit Codex skipPermissions/bypassPermissions disables approvals and sandboxing'
    );
    expect(content).toContain('--approve-for-me (verified with 0.159.2)');
    expect(content).toContain('Unsupported/unverified CLIs fail to launch');
    expect(content).toContain('administrator/account restrictions still apply');
    expect(content).toContain('rejection requires a safer alternative or a reasoned user question, never bypass');
    expect(content).toContain('resolve routine planning/run-all choices autonomously and record assumptions');
    expect(content).toContain('Approval review and agent questions are separate');
    expect(content).toContain('planning command normally updates tasks in workspace-write');
  });

  it('should skip creating .agkan.yml if it already exists', async () => {
    const configPath = path.join(tmpDir, '.agkan.yml');
    const originalContent = 'path: custom/path/data.db\n';
    fs.writeFileSync(configPath, originalContent);

    await program.parseAsync(['node', 'test', 'init']);

    const content = fs.readFileSync(configPath, 'utf8');
    expect(content).toBe(originalContent);
  });

  it('should skip creating .agkan directory if it already exists', async () => {
    const dirPath = path.join(tmpDir, '.agkan');
    fs.mkdirSync(dirPath);
    const markerFile = path.join(dirPath, 'marker.txt');
    fs.writeFileSync(markerFile, 'existing');

    await program.parseAsync(['node', 'test', 'init']);

    expect(fs.existsSync(markerFile)).toBe(true);
  });

  it('should display skip messages when files already exist', async () => {
    const configPath = path.join(tmpDir, '.agkan.yml');
    fs.writeFileSync(configPath, 'path: custom/path\n');
    const dirPath = path.join(tmpDir, '.agkan');
    fs.mkdirSync(dirPath);

    await program.parseAsync(['node', 'test', 'init']);

    expect(logs.some((l) => l.includes('skip') || l.includes('Skip') || l.includes('already'))).toBe(true);
  });

  it('should create common tags on first init', async () => {
    await program.parseAsync(['node', 'test', 'init']);

    // Verify database was initialized and can be accessed
    const { getDatabase } = await import('../../../src/db/connection');
    const db = getDatabase();

    const stmt = db.prepare('SELECT COUNT(*) as count FROM tags');
    const result = stmt.get() as { count: number };

    expect(result.count).toBeGreaterThanOrEqual(7);
  });

  it('should create specific default tags', async () => {
    await program.parseAsync(['node', 'test', 'init']);

    const { getDatabase } = await import('../../../src/db/connection');
    const db = getDatabase();

    const expectedTags = ['bug', 'security', 'improvement', 'test', 'performance', 'refactor', 'docs'];
    const checkStmt = db.prepare('SELECT COUNT(*) as count FROM tags WHERE name = ?');

    for (const tagName of expectedTags) {
      const result = checkStmt.get(tagName) as { count: number };
      expect(result.count).toBe(1);
    }
  });

  it('should not duplicate tags if init is run again', async () => {
    await program.parseAsync(['node', 'test', 'init']);

    const { getDatabase } = await import('../../../src/db/connection');
    const db = getDatabase();

    const countBefore = (db.prepare('SELECT COUNT(*) as count FROM tags').get() as { count: number }).count;

    // Run init again
    await program.parseAsync(['node', 'test', 'init']);

    const countAfter = (db.prepare('SELECT COUNT(*) as count FROM tags').get() as { count: number }).count;

    expect(countAfter).toBe(countBefore);
  });

  it('should create .claude/settings.local.json with agkan SessionStart hook', async () => {
    await program.parseAsync(['node', 'test', 'init']);

    const settingsPath = path.join(tmpDir, '.claude', 'settings.local.json');
    expect(fs.existsSync(settingsPath)).toBe(true);

    const config = JSON.parse(fs.readFileSync(settingsPath, 'utf8'));
    expect(config.hooks.SessionStart).toBeDefined();
    expect(config.hooks.SessionStart[0].hooks[0].command).toBe('agkan context --hook');
    expect(config.hooks.SessionStart[0].matcher).toBe('startup|resume|clear|compact');
  });

  it('should be idempotent when init is run twice (Claude hook not duplicated)', async () => {
    await program.parseAsync(['node', 'test', 'init']);
    await program.parseAsync(['node', 'test', 'init']);

    const settingsPath = path.join(tmpDir, '.claude', 'settings.local.json');
    const config = JSON.parse(fs.readFileSync(settingsPath, 'utf8'));
    expect(config.hooks.SessionStart).toHaveLength(1);
  });

  it('should preserve existing settings.local.json entries when merging', async () => {
    const claudeDir = path.join(tmpDir, '.claude');
    fs.mkdirSync(claudeDir);
    const settingsPath = path.join(claudeDir, 'settings.local.json');
    fs.writeFileSync(settingsPath, JSON.stringify({ permissions: { allow: ['Bash(ls:*)'] } }, null, 2));

    await program.parseAsync(['node', 'test', 'init']);

    const config = JSON.parse(fs.readFileSync(settingsPath, 'utf8'));
    expect(config.permissions.allow).toEqual(['Bash(ls:*)']);
    expect(config.hooks.SessionStart[0].hooks[0].command).toBe('agkan context --hook');
  });
});
