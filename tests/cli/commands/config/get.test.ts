import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import { Command } from 'commander';
import { setupConfigGetCommand, DEFAULT_BOARD_PORT } from '../../../../src/cli/commands/config/get';
import * as configModule from '../../../../src/db/config';

describe('setupConfigGetCommand', () => {
  let program: Command;
  let consoleLogSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    program = new Command();
    program.exitOverride();
    setupConfigGetCommand(program);
    consoleLogSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(process, 'exit').mockImplementation(() => {
      throw new Error('process.exit');
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('should register the config get command', () => {
    const configCommand = program.commands.find((cmd) => cmd.name() === 'config');
    expect(configCommand).toBeDefined();

    const getCommand = configCommand?.commands.find((cmd) => cmd.name() === 'get');
    expect(getCommand).toBeDefined();
    expect(getCommand?.description()).toBe('Get resolved config values from .agkan.yml');
  });

  it('should have --json option', () => {
    const configCommand = program.commands.find((cmd) => cmd.name() === 'config');
    const getCommand = configCommand?.commands.find((cmd) => cmd.name() === 'get');
    const optionNames = (getCommand?.options || []).map((o) => o.long);
    expect(optionNames).toContain('--json');
  });

  it('should output full config as JSON', async () => {
    vi.spyOn(configModule, 'loadConfig').mockReturnValue({ board: { port: 9090 } });
    vi.spyOn(configModule, 'resolveDatabasePath').mockReturnValue('/fake/path/data.db');

    await program.parseAsync(['node', 'agkan', 'config', 'get', '--json']);

    const output = consoleLogSpy.mock.calls.map((c) => c[0]).join('');
    const parsed = JSON.parse(output);
    expect(parsed.success).toBe(true);
    expect(parsed.config.board.port).toBe(9090);
    expect(parsed.config.path).toBe('/fake/path/data.db');
    expect(parsed.config.database.journalMode).toBe('wal');
  });

  it('includes the resolved model catalog in the JSON output', async () => {
    vi.spyOn(configModule, 'loadConfig').mockReturnValue({});
    vi.spyOn(configModule, 'resolveDatabasePath').mockReturnValue('/fake/data.db');

    await program.parseAsync(['node', 'agkan', 'config', 'get', '--json']);

    const output = consoleLogSpy.mock.calls.map((c) => c[0]).join('');
    const parsed = JSON.parse(output);
    expect(parsed.config.modelCatalog).toEqual([
      { cli: 'claude', model: 'fable', efforts: ['low', 'medium', 'high', 'xhigh', 'max'] },
      { cli: 'claude', model: 'opus', efforts: ['low', 'medium', 'high', 'xhigh', 'max'] },
      { cli: 'claude', model: 'sonnet', efforts: ['low', 'medium', 'high', 'xhigh', 'max'] },
      { cli: 'claude', model: 'haiku', efforts: ['low', 'medium', 'high', 'xhigh', 'max'] },
      { cli: 'claude', model: 'claude-opus-5-6', efforts: ['low', 'medium', 'high', 'xhigh', 'max'] },
      { cli: 'claude', model: 'claude-sonnet-5-6', efforts: ['low', 'medium', 'high', 'xhigh', 'max'] },
      {
        cli: 'codex',
        model: 'gpt-6.3-astra',
        efforts: ['low', 'medium', 'high', 'xhigh', 'max', 'ultra', 'persistent'],
      },
      { cli: 'codex', model: 'gpt-6.2-sol', efforts: ['low', 'medium', 'high', 'xhigh', 'max', 'ultra'] },
      { cli: 'codex', model: 'gpt-6.2-astra', efforts: ['low', 'medium', 'high', 'xhigh', 'max', 'ultra'] },
      { cli: 'codex', model: 'gpt-6.1-terra', efforts: ['low', 'medium', 'high', 'xhigh', 'max', 'ultra'] },
      { cli: 'codex', model: 'gpt-6.1-sol', efforts: ['low', 'medium', 'high', 'xhigh', 'max', 'ultra'] },
      { cli: 'codex', model: 'gpt-6-astra', efforts: ['low', 'medium', 'high', 'xhigh', 'max', 'ultra'] },
      { cli: 'codex', model: 'gpt-6-sol', efforts: ['low', 'medium', 'high', 'xhigh', 'max', 'ultra'] },
      { cli: 'codex', model: 'gpt-6-luna', efforts: ['low', 'medium', 'high', 'xhigh', 'max'] },
      { cli: 'codex', model: 'gpt-5.6-sol', efforts: ['low', 'medium', 'high', 'xhigh', 'max', 'ultra'] },
      { cli: 'codex', model: 'gpt-5.6-terra', efforts: ['low', 'medium', 'high', 'xhigh', 'max', 'ultra'] },
      { cli: 'codex', model: 'gpt-5.6-luna', efforts: ['low', 'medium', 'high', 'xhigh', 'max'] },
      { cli: 'agy', model: 'gemini-4-argon', efforts: ['low', 'medium', 'high'] },
      { cli: 'agy', model: 'gemini-4-hydrogen', efforts: ['low', 'medium', 'high', 'xhigh'] },
      { cli: 'agy', model: 'gemini-pro-orchestrator-g1-pro', efforts: [] },
      { cli: 'agy', model: 'gemini-3.8-flash', efforts: ['low', 'medium', 'high'] },
      { cli: 'agy', model: 'claude-opus-5-5', efforts: ['low', 'medium', 'high'] },
      { cli: 'agy', model: 'claude-sonnet-5-5', efforts: ['low', 'medium', 'high'] },
      { cli: 'agy', model: 'gpt-oss-120b-medium', efforts: [] },
      { cli: 'grok', model: 'grok-4.7', efforts: ['low', 'medium', 'high', 'xhigh'] },
      { cli: 'grok', model: 'grok-4.7-build-fast', efforts: ['low', 'medium', 'high', 'xhigh'] },
      { cli: 'grok', model: 'grok-4.6', efforts: ['low', 'medium', 'high', 'xhigh'] },
      { cli: 'grok', model: 'grok-4.5', efforts: ['low', 'medium', 'high'] },
    ]);
  });

  it('resolves the configured model catalog by dot notation', async () => {
    vi.spyOn(configModule, 'loadConfig').mockReturnValue({
      modelCatalog: [{ cli: 'codex', model: 'gpt-5.6-sol', efforts: ['low'] }],
    });
    vi.spyOn(configModule, 'resolveDatabasePath').mockReturnValue('/fake/data.db');

    await program.parseAsync(['node', 'agkan', 'config', 'get', 'modelCatalog', '--json']);

    const output = consoleLogSpy.mock.calls.map((c) => c[0]).join('');
    expect(JSON.parse(output).value).toEqual([{ cli: 'codex', model: 'gpt-5.6-sol', efforts: ['low'] }]);
  });

  it('prints one text line per catalog row', async () => {
    vi.spyOn(configModule, 'loadConfig').mockReturnValue({
      modelCatalog: [{ cli: 'codex', model: 'gpt-5.6-sol', efforts: ['none', 'low'] }],
    });
    vi.spyOn(configModule, 'resolveDatabasePath').mockReturnValue('/fake/data.db');

    await program.parseAsync(['node', 'agkan', 'config', 'get']);

    const output = consoleLogSpy.mock.calls.map((c) => c[0]).join('\n');
    expect(output).toContain('modelCatalog: codex gpt-5.6-sol (none, low)');
  });

  it('should apply default board port when not specified', async () => {
    vi.spyOn(configModule, 'loadConfig').mockReturnValue({});
    vi.spyOn(configModule, 'resolveDatabasePath').mockReturnValue('/default/path/data.db');

    await program.parseAsync(['node', 'agkan', 'config', 'get', '--json']);

    const output = consoleLogSpy.mock.calls.map((c) => c[0]).join('');
    const parsed = JSON.parse(output);
    expect(parsed.config.board.port).toBe(DEFAULT_BOARD_PORT);
    expect(parsed.config.agent).toBe('claude');
  });

  it('outputs codex when configured as the agent', async () => {
    vi.spyOn(configModule, 'loadConfig').mockReturnValue({ agent: 'codex' });
    vi.spyOn(configModule, 'resolveDatabasePath').mockReturnValue('/default/path/data.db');

    await program.parseAsync(['node', 'agkan', 'config', 'get', 'agent', '--json']);

    const output = consoleLogSpy.mock.calls.map((c) => c[0]).join('');
    expect(JSON.parse(output).value).toBe('codex');
  });

  it('outputs resolved version 2 phase agents, models, and efforts', async () => {
    vi.spyOn(configModule, 'loadConfig').mockReturnValue({
      version: 2,
      models: {
        planning: { agent: 'claude', model: 'fable', effort: 'high' },
        run: { agent: 'codex', model: 'gpt-5.6-sol', effort: 'medium' },
      },
    });
    vi.spyOn(configModule, 'resolveDatabasePath').mockReturnValue('/fake/data.db');

    await program.parseAsync(['node', 'agkan', 'config', 'get', '--json']);

    const parsed = JSON.parse(consoleLogSpy.mock.calls.map((c) => c[0]).join(''));
    expect(parsed.config.version).toBe(2);
    expect(parsed.config.models.planning).toEqual({ agent: 'claude', model: 'fable', effort: 'high' });
    expect(parsed.config.models.run).toEqual({ agent: 'codex', model: 'gpt-5.6-sol', effort: 'medium' });
  });

  it('resolves a version 2 phase agent by dot notation', async () => {
    vi.spyOn(configModule, 'loadConfig').mockReturnValue({
      version: 2,
      models: { run: { agent: 'codex', model: 'gpt-5.6-sol' } },
    });
    vi.spyOn(configModule, 'resolveDatabasePath').mockReturnValue('/fake/data.db');

    await program.parseAsync(['node', 'agkan', 'config', 'get', 'models.run.agent', '--json']);

    expect(JSON.parse(consoleLogSpy.mock.calls.map((c) => c[0]).join('')).value).toBe('codex');
  });

  it('outputs agent-specific model settings by dot notation', async () => {
    vi.spyOn(configModule, 'loadConfig').mockReturnValue({
      agent: 'codex',
      models: {
        claude: { run: { model: 'claude-sonnet' } },
        codex: { run: { model: 'gpt-codex' } },
      },
    });
    vi.spyOn(configModule, 'resolveDatabasePath').mockReturnValue('/fake/data.db');

    await program.parseAsync(['node', 'agkan', 'config', 'get', 'models.codex.run.model', '--json']);

    const output = consoleLogSpy.mock.calls.map((c) => c[0]).join('');
    expect(JSON.parse(output).value).toBe('gpt-codex');
  });

  it('outputs agy when configured as the agent', async () => {
    vi.spyOn(configModule, 'loadConfig').mockReturnValue({ agent: 'agy' });
    vi.spyOn(configModule, 'resolveDatabasePath').mockReturnValue('/default/path/data.db');

    await program.parseAsync(['node', 'agkan', 'config', 'get', 'agent', '--json']);

    const output = consoleLogSpy.mock.calls.map((c) => c[0]).join('');
    expect(JSON.parse(output).value).toBe('agy');
  });

  it('outputs agy-specific model settings by dot notation', async () => {
    vi.spyOn(configModule, 'loadConfig').mockReturnValue({
      agent: 'agy',
      models: {
        agy: { run: { model: 'gemini-3.8-flash-high' } },
      },
    });
    vi.spyOn(configModule, 'resolveDatabasePath').mockReturnValue('/fake/data.db');

    await program.parseAsync(['node', 'agkan', 'config', 'get', 'models.agy.run.model', '--json']);

    const output = consoleLogSpy.mock.calls.map((c) => c[0]).join('');
    expect(JSON.parse(output).value).toBe('gemini-3.8-flash-high');
  });

  it('outputs grok when configured as the agent', async () => {
    vi.spyOn(configModule, 'loadConfig').mockReturnValue({ agent: 'grok' });
    vi.spyOn(configModule, 'resolveDatabasePath').mockReturnValue('/default/path/data.db');

    await program.parseAsync(['node', 'agkan', 'config', 'get', 'agent', '--json']);

    const output = consoleLogSpy.mock.calls.map((c) => c[0]).join('');
    expect(JSON.parse(output).value).toBe('grok');
  });

  it('outputs grok-specific model settings by dot notation', async () => {
    vi.spyOn(configModule, 'loadConfig').mockReturnValue({
      agent: 'grok',
      models: {
        grok: { run: { model: 'grok-4.6' } },
      },
    });
    vi.spyOn(configModule, 'resolveDatabasePath').mockReturnValue('/fake/data.db');

    await program.parseAsync(['node', 'agkan', 'config', 'get', 'models.grok.run.model', '--json']);

    const output = consoleLogSpy.mock.calls.map((c) => c[0]).join('');
    expect(JSON.parse(output).value).toBe('grok-4.6');
  });

  it('should output specific key value', async () => {
    vi.spyOn(configModule, 'loadConfig').mockReturnValue({ board: { port: 7777 } });
    vi.spyOn(configModule, 'resolveDatabasePath').mockReturnValue('/fake/data.db');

    await program.parseAsync(['node', 'agkan', 'config', 'get', 'board.port', '--json']);

    const output = consoleLogSpy.mock.calls.map((c) => c[0]).join('');
    const parsed = JSON.parse(output);
    expect(parsed.success).toBe(true);
    expect(parsed.key).toBe('board.port');
    expect(parsed.value).toBe(7777);
  });

  it('outputs explicit database journal mode by dot notation', async () => {
    vi.spyOn(configModule, 'loadConfig').mockReturnValue({ database: { journalMode: 'delete' } });
    vi.spyOn(configModule, 'resolveDatabasePath').mockReturnValue('/fake/data.db');
    await program.parseAsync(['node', 'agkan', 'config', 'get', 'database.journalMode', '--json']);
    expect(JSON.parse(consoleLogSpy.mock.calls.map((c) => c[0]).join('')).value).toBe('delete');
  });

  it('includes the journal mode in text output', async () => {
    vi.spyOn(configModule, 'loadConfig').mockReturnValue({});
    vi.spyOn(configModule, 'resolveDatabasePath').mockReturnValue('/fake/data.db');
    await program.parseAsync(['node', 'agkan', 'config', 'get']);
    expect(consoleLogSpy).toHaveBeenCalledWith('database.journalMode: wal');
  });

  it('should error on unknown key', async () => {
    vi.spyOn(configModule, 'loadConfig').mockReturnValue({});
    vi.spyOn(configModule, 'resolveDatabasePath').mockReturnValue('/fake/data.db');

    await expect(program.parseAsync(['node', 'agkan', 'config', 'get', 'nonexistent.key', '--json'])).rejects.toThrow(
      'process.exit'
    );
  });
});
