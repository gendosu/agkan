# Configuration

Full configuration reference for agkan, covering `.agkan.yml` fields, database path resolution, test mode behavior, and per-project setup.

## Table of Contents

- [Database Storage Location](#database-storage-location)
  - [Configuration File: `.agkan.yml`](#configuration-file-agkanyml)
  - [Path Specification](#path-specification)
  - [Environment Variable Configuration](#environment-variable-configuration)
  - [Git Worktrees](#git-worktrees)
  - [Default Behavior](#default-behavior)
  - [Per-Project Management](#per-project-management)
- [Board Settings](#board-settings)
- [Agent Settings](#agent-settings)
- [Model Catalog](#model-catalog)
- [Models Settings](#models-settings)
- [Permission Mode Settings](#permission-mode-settings)

## Database Storage Location

agkan allows customization of the database storage location via a configuration file.

### Configuration File: `.agkan.yml`

Create a `.agkan.yml` file in your project root directory to specify the database storage location.

**Configuration Example:**

```yaml
# Path to database file
path: ./.agkan/data.db
```

### SQLite journal mode

```yaml
database:
  journalMode: wal # wal (default) or delete
```

New and existing file databases automatically migrate to WAL on connection, including test databases. Invalid types and values are rejected before opening the database. `agkan config get database.journalMode` displays the requested mode. Worktree config sharing and database path precedence are unchanged.

WAL requires a local filesystem on one host. For network filesystems, configure `delete` before the first connection. If migration encounters another connection, stop Board / CLI processes and retry. WAL uses synchronous=FULL. Do not copy a live DB file alone or delete its sidecars. The public connection API has no read-only option; writer contention remains. See the [migration and backup guide](../docs/sqlite-wal.md).

### Path Specification

- **Relative Path**: Resolved relative to the current directory
  ```yaml
  path: ./data/kanban.db
  path: ./.agkan/data.db
  ```

- **Absolute Path**: Used as-is
  ```yaml
  path: /home/user/.config/akan/data.db
  ```

### Environment Variable Configuration

agkan supports the `AGENT_KANBAN_DB_PATH` environment variable for specifying the database location. This is particularly useful in CI/CD environments and for managing multiple environments.

**Setting the Environment Variable:**

```bash
# Use a custom database path
export AGENT_KANBAN_DB_PATH=/path/to/your/database.db
agkan task list

# Use absolute path
export AGENT_KANBAN_DB_PATH=/home/user/.config/akan/data.db

# Use relative path
export AGENT_KANBAN_DB_PATH=./custom/location/data.db
```

**Priority Order:**

The database path is resolved in the following priority order:

**Normal Mode (when `NODE_ENV` is not `test`):**
1. **Environment Variable** (highest priority): `AGENT_KANBAN_DB_PATH`
2. **Configuration File** (fallback): `path` field in `.agkan.yml`
3. **Default Path** (lowest priority): `.agkan/data.db`

**Test Mode (when `NODE_ENV=test`):**
1. **Environment Variable** (highest priority): `AGENT_KANBAN_DB_PATH`
2. **Configuration File** (fallback): `path` field in `.agkan-test.yml`
3. **Default Path** (lowest priority): `.agkan-test/data.db`

**Test Mode Explanation:**

Test mode (`NODE_ENV=test`) automatically isolates test data from production data:

- Uses separate configuration file: `.agkan-test.yml` instead of `.agkan.yml`
- Uses separate default directory: `.agkan-test/` instead of `.agkan/`
- Environment variable still takes highest priority in test mode
- Prevents accidental mixing of test and production data
- Inside a git worktree, test mode keeps using the worktree's own `.agkan-test.yml` / `.agkan-test/` (see [Git Worktrees](#git-worktrees))

**Use Cases:**

1. **CI/CD Pipeline:**
   ```bash
   # Use temporary database for CI tests
   export AGENT_KANBAN_DB_PATH=/tmp/ci-test-db.db
   agkan task list
   ```

2. **Multiple Environments:**
   ```bash
   # Development environment
   export AGENT_KANBAN_DB_PATH=./dev/data.db

   # Staging environment
   export AGENT_KANBAN_DB_PATH=./staging/data.db

   # Production environment
   export AGENT_KANBAN_DB_PATH=./prod/data.db
   ```

3. **Testing:**
   ```bash
   # Automated tests with isolated database
   NODE_ENV=test pnpm test
   # Uses .agkan-test/data.db by default

   # Override with custom test database
   NODE_ENV=test AGENT_KANBAN_DB_PATH=/tmp/test.db pnpm test
   ```

### Git Worktrees

When agkan runs inside a directory created by `git worktree add`, it does not look for `.agkan.yml` in the worktree itself. It reads the `.git` file that git places in the worktree (`gitdir: <main>/.git/worktrees/<name>`), resolves the main repository root from it, and uses that root as the project root:

- `.agkan.yml` (or `.agkan-test.yml` in test mode) is read from the main repository root
- A relative `path` in that file, and the default `.agkan/data.db`, are resolved from the main repository root
- `.agkan/board.pid` and the board's `.agkan/config.yml` are also resolved from the main repository root

So every worktree of a repository shares the main checkout's configuration and database without any extra setup.

`AGENT_KANBAN_DB_PATH` keeps the highest priority inside a worktree, and a relative value is still resolved from the current directory, not from the main repository root.

Regular repositories (where `.git` is a directory), submodules, and directories that are not under git are not affected: the current directory remains the project root.

Notes:

- Only the current directory's `.git` file is inspected, so run agkan from the worktree's top-level directory, as you would in a regular repository.
- Test mode (`NODE_ENV=test`) never redirects to the main repository: each worktree keeps its own `.agkan-test.yml` and `.agkan-test/`, so test runs in different worktrees stay isolated.
- `agkan init` always initializes the current directory. Run it in the main repository root; a `.agkan.yml` created inside a worktree is not read.

### Default Behavior

If no `.agkan.yml` file exists and no environment variable is set, the database is created in:

```
<project-root>/.agkan/data.db
```

In test mode (`NODE_ENV=test`), the default location is:

```
<project-root>/.agkan-test/data.db
```

`<project-root>` is the current directory, or the main repository root when running inside a git worktree (see [Git Worktrees](#git-worktrees)).

### Per-Project Management

To manage separate tasks for different projects, place `.agkan.yml` in each project root:

```bash
# Project A
cd /path/to/projectA
cat > .agkan.yml << EOF
path: ./.agkan/data.db
EOF

# Project B
cd /path/to/projectB
cat > .agkan.yml << EOF
path: ./.agkan/data.db
EOF
```

This enables independent task management for each project.

## Board Settings

The `board` section in `.agkan.yml` allows you to customize the behavior of the `agkan board` command.

### Available Fields

| Field | Type | Default | Description |
|-------|------|---------|-------------|
| `board.port` | number | `8080` | Port number for the board web server |
| `board.title` | string | `"agkan Board"` | Title displayed in the board UI |

### Configuration Example

```yaml
# Path to database file
path: ./.agkan/data.db

# Board settings
board:
  port: 8080
  title: "My Project Board"
```

### Field Details

- **`board.port`**: Specifies the TCP port on which the board web server listens. Useful when the default port `8080` is already in use.
  ```yaml
  board:
    port: 8080
  ```

- **`board.title`**: Sets the title shown in the board UI. Helps distinguish boards when managing multiple projects.
  ```yaml
  board:
    title: "My Project Board"
  ```

## Agent Settings

In version 2, `models.<phase>.agent` selects the CLI independently for planning and run. The top-level `agent` is a fallback when a phase omits `agent`; it remains the single selected CLI for version 1 configurations.

### Available Values

| Value | Description |
|-------|-------------|
| (not set) | Defaults to `claude` |
| `claude` | Use Claude Code CLI |
| `codex` | Use OpenAI Codex CLI |
| `agy` | Use agy CLI |
| `grok` | Use xAI Grok CLI |

```yaml
# Default
agent: claude

# Use OpenAI Codex CLI
agent: codex

# Use agy CLI
agent: agy

# Use xAI Grok CLI
agent: grok
```

Each agent CLI must be installed and authenticated separately. Setting `agent` to any other value raises an error: `Invalid agent "<value>". Must be one of: claude, codex, agy, grok`.

> **agy side effect**: unlike claude and codex, agy has no per-session flag for registering a completion hook — it only ever reads one global `~/.gemini/config/hooks.json`, shared by every agy invocation on the machine. Running a board session with `agent: agy` merges a `board-stop` entry into that file (any other named hooks already there are preserved). This is only written while the board itself has hooks enabled; a manually-run `agy` outside the board is unaffected because the hook checks board-specific environment variables before doing anything.

> **grok side effect**: like agy, grok loads hooks globally from `~/.grok/hooks/*.json`. Running a board session with `agent: grok` writes `~/.grok/hooks/agkan-board-stop.json` containing a Stop hook (existing files like `herdr.json` are preserved untouched). This is only written while the board itself has hooks enabled; a manually-run `grok` outside the board is unaffected because the hook checks board-specific environment variables before doing anything.

## Model Catalog

The `modelCatalog` list in `.agkan.yml` defines which model a task may select, which cli runs it, and which effort values that model accepts. It is the single source of truth for the `agkan task add` / `agkan task update` flags, the `POST` / `PATCH /api/tasks` validation, and the Board's model/effort dropdowns.

### Format

```yaml
modelCatalog:
  - cli: claude
    model: fable
    efforts: [low, medium, high, xhigh, max]
```

| Field | Type | Description |
|-------|------|-------------|
| `cli` | string | `claude`, `codex`, `agy`, or `grok`. The cli that runs a task which selects this model |
| `model` | string | Value passed through to the cli's `--model` flag. Displayed as `cli[model]` |
| `efforts` | string[] | Effort values selectable for this model. May be empty (no effort override for that row) |

### Built-in Default

Omitting `modelCatalog` uses this catalog:

| cli | model | efforts |
|-----|-------|---------|
| claude | `fable` | `low`, `medium`, `high`, `xhigh`, `max` |
| claude | `opus` | `low`, `medium`, `high`, `xhigh`, `max` |
| claude | `sonnet` | `low`, `medium`, `high`, `xhigh`, `max` |
| claude | `haiku` | `low`, `medium`, `high`, `xhigh`, `max` |
| claude | `claude-opus-5-6` | `low`, `medium`, `high`, `xhigh`, `max` |
| claude | `claude-sonnet-5-6` | `low`, `medium`, `high`, `xhigh`, `max` |
| codex | `gpt-6.3-astra` | `low`, `medium`, `high`, `xhigh`, `max`, `ultra`, `persistent` |
| codex | `gpt-6.2-sol` | `low`, `medium`, `high`, `xhigh`, `max`, `ultra` |
| codex | `gpt-6.2-astra` | `low`, `medium`, `high`, `xhigh`, `max`, `ultra` |
| codex | `gpt-6.1-terra` | `low`, `medium`, `high`, `xhigh`, `max`, `ultra` |
| codex | `gpt-6.1-sol` | `low`, `medium`, `high`, `xhigh`, `max`, `ultra` |
| codex | `gpt-6-astra` | `low`, `medium`, `high`, `xhigh`, `max`, `ultra` |
| codex | `gpt-6-sol` | `low`, `medium`, `high`, `xhigh`, `max`, `ultra` |
| codex | `gpt-6-luna` | `low`, `medium`, `high`, `xhigh`, `max` |
| codex | `gpt-5.6-sol` | `low`, `medium`, `high`, `xhigh`, `max`, `ultra` |
| codex | `gpt-5.6-terra` | `low`, `medium`, `high`, `xhigh`, `max`, `ultra` |
| codex | `gpt-5.6-luna` | `low`, `medium`, `high`, `xhigh`, `max` |
| agy | `gemini-4-argon` | `low`, `medium`, `high` |
| agy | `gemini-4-hydrogen` | `low`, `medium`, `high`, `xhigh` |
| agy | `gemini-pro-orchestrator-g1-pro` | (none) |
| agy | `gemini-3.8-flash` | `low`, `medium`, `high` |
| agy | `claude-opus-5-5` | `low`, `medium`, `high` |
| agy | `claude-sonnet-5-5` | `low`, `medium`, `high` |
| agy | `gpt-oss-120b-medium` | (none) |
| grok | `grok-4.7` | `low`, `medium`, `high`, `xhigh` |
| grok | `grok-4.7-build-fast` | `low`, `medium`, `high`, `xhigh` |
| grok | `grok-4.6` | `low`, `medium`, `high`, `xhigh` |
| grok | `grok-4.5` | `low`, `medium`, `high` |

`agy models` lists most ids with effort baked in (e.g. `gemini-4-argon-high`), but the agy CLI also accepts the bare id with a separate `--effort` flag, so each of those rows carries the bare id and the efforts of its listed variants (`gemini-4-hydrogen` also offers `xhigh`). `gemini-pro-orchestrator-g1-pro` is listed without effort variants, and `gpt-oss-120b-medium` is a fixed variant that rejects `--effort`, so they accept none.

### Validation

Setting `modelCatalog` **replaces the built-in catalog entirely** — rows are not merged. An empty list is valid and means no task-level override can be selected. agkan raises an error when:

- `modelCatalog` is not a list
- a row's `cli` is not `claude`, `codex`, `agy`, or `grok`
- a row's `model` is empty, or `efforts` is not a list of non-empty strings
- the same `model` name appears in more than one row, even across different `cli` values (a model name must identify its cli unambiguously)

### How a task uses the catalog

- Selecting a model on a task also selects the cli that runs it, overriding the phase default for that task only.
- An effort is valid only if it appears in the selected task model's row. With no task model selected, validation uses that phase's resolved model, or the union of rows for that phase's resolved agent when no model is configured.
- Running a task whose stored model is no longer in the catalog fails with a 400 rather than falling back to the default cli. The Board's detail panel shows such a value as `(not in catalog) <model>` so it can be corrected.
- Version 2 phase model and effort values are validated against a catalog row with the same cli. Version 1 preserves the legacy pass-through behavior.

## Models Settings

Version 2 groups `agent`, `model`, and `effort` under each phase. `pr` uses the `run` bundle.

### Available Fields

| Field | Type | Default | Description |
|-------|------|---------|-------------|
| `models.<phase>.agent` | string | top-level `agent`, then `claude` | CLI for `planning` or `run` |
| `models.<phase>.model` | string | selected CLI default | Model passed to the selected CLI |
| `models.<phase>.effort` | string | selected CLI default | Effort accepted by that model's catalog row |

`<phase>` is `planning` or `run`; `agent` is `claude`, `codex`, `agy`, or `grok`. The configured model must belong to that agent in `modelCatalog`, and effort must be accepted by the same row. An unsupported config version, mismatched model, or invalid effort is reported as a configuration error.

Launch precedence is: task model/effort override, version 2 phase bundle, then version 1/default behavior. Board single run, Bulk Run, and `task run-all` share this resolution.
When a task selects a different model under version 2, the phase effort is not inherited. Set a task effort explicitly if that model needs one.

### Configuration Example

```yaml
version: 2

models:
  planning:
    agent: claude
    model: fable
    effort: high
  run:
    agent: codex
    model: gpt-6-astra
    effort: high
```

### Version 1 compatibility and migration

An omitted version means version 1. Existing agent-specific settings keep their previous meaning:

```yaml
version: 1 # optional
agent: claude
models:
  claude:
    planning:
      model: opus
      effort: high
    run:
      model: sonnet
```

To migrate, add `version: 2`, move each phase directly under `models`, and add its `agent`. The legacy flat `models.planning` / `models.run` fallback also remains unchanged in version 1. Future unsupported versions are rejected instead of being interpreted as version 1 or 2. `agkan init` now writes version 2 with Claude/Fable/high for planning and Codex/gpt-6-astra/high for run.

Use `agkan config get`, `agkan config get models.planning.agent`, or JSON output to inspect the resolved version and both phase bundles.

## Permission Mode Settings

The `permissionMode` field in `.agkan.yml` controls how Claude CLI permission checks are handled when executing tasks from the board.

### Available Values

| Value | Claude CLI flag | Description |
|-------|----------------|-------------|
| (not set) | `--permission-mode auto` | Default. Claude uses auto permission mode |
| `auto` | `--permission-mode auto` | Claude uses auto permission mode |
| `bypassPermissions` | `--permission-mode bypassPermissions` | Bypass all permission checks |
| `acceptEdits` | `--permission-mode acceptEdits` | Automatically accept file edits |
| `dontAsk` | `--permission-mode dontAsk` | Do not ask for permissions |
| `plan` | `--permission-mode plan` | Plan-only mode |
| `default` | `--permission-mode default` | Claude default permission mode |
| `skipPermissions` | `--dangerously-skip-permissions` | Legacy flag (same as bypassing all checks) |

### Configuration Example

```yaml
# Use auto permission mode (default)
permissionMode: auto

# Use legacy --dangerously-skip-permissions flag
permissionMode: skipPermissions
```

> **Breaking Change**: Prior to this feature, `--dangerously-skip-permissions` was always passed. The new default is `--permission-mode auto`. To restore the previous behavior, set `permissionMode: skipPermissions` in your `.agkan.yml`.

### Mapping for other agents

`permissionMode` values are translated to the CLI resolved for each phase or task. For Codex:

| Value | Approval policy / reviewer | Sandbox / additional arguments |
|-------|----------------------------|--------------------------------|
| (not set) / `auto` | `--ask-for-approval on-request --config 'approvals_reviewer="auto_review"'` | `--sandbox workspace-write --config sandbox_workspace_write.network_access=true` |
| `default` / `acceptEdits` / other fallback values | `--ask-for-approval on-request`; preserves the existing Codex reviewer setting | `--sandbox workspace-write --config sandbox_workspace_write.network_access=true` |
| `dontAsk` | `--ask-for-approval never`; no automatic approval review | `--sandbox workspace-write --config sandbox_workspace_write.network_access=true` |
| `plan` | `--ask-for-approval never`; no automatic approval review | `--sandbox read-only`; no reviewer or workspace-write network override |
| `skipPermissions` / `bypassPermissions` | `--dangerously-bypass-approvals-and-sandbox` | Explicitly disables approvals and sandboxing |

Automatic review changes who reviews eligible approval requests while retaining the sandbox boundary. Routine actions within that boundary proceed directly; requests that need approval go to the reviewer. The unset/`auto` mode explicitly selects `auto_review`. With `default`, `acceptEdits`, or a fallback value, agkan preserves Codex's reviewer configuration (normally `user`, for manual approval). `never` removes approval opportunities, so `dontAsk` and `plan` do not invoke automatic review. Full access is limited to the two explicit bypass modes. See [OpenAI Auto-review](https://learn.chatgpt.com/docs/sandboxing/auto-review) and [Agent approvals & security](https://learn.chatgpt.com/docs/agent-approvals-security).

Workspace-write sessions allow network access so the agkan CLI can notify the Board over localhost HTTP. The setting uses the TOML boolean `true`, not the string `"true"`. Codex has no loopback-only option for this setting, so it also enables outbound network access. Read-only `plan` receives no workspace-write network override.

**CLI requirement:** Unset/`auto` needs a Codex CLI supporting `approvals_reviewer="auto_review"` and advertising `--approve-for-me` in `codex --help` (verified with `codex-cli 0.159.2`; this is not a claimed minimum version). Before each auto launch, agkan checks the same `codex` executable used for the session. A missing capability or failed check produces a startup error with the reason; agkan does not silently switch to manual approval or bypass. The help check verifies CLI support, not account eligibility or administrator policy. Those restrictions still apply, and Codex's actual startup errors remain visible in the terminal. Board run-all stops on Codex launch errors, output errors, or nonzero exits and exposes the error or a reference to the task terminal in its status, without automatically retrying the task. Other permission modes do not require this capability check.

Approval dialogs and the agent's own questions are separate. All Codex launch prompts share the following policy across Board planning/run/PR and CLI/Board run-all: inspect the task body, comments, repository, configuration, and implementation first; resolve routine decomposition, priority, Ready decisions, reversible implementation choices, validation, and already-authorized Git operations without repeated confirmation; record assumptions. Questions remain for unresolved requirements that materially change the result, essential information only the user knows, unauthorized major destructive or irreversible actions, and confidential data transmission. Higher-priority instructions, administrator policies, prior permissions, and stop requests remain in effect.

If automatic review rejects an action, the agent must use its reason to find a materially safer alternative. If none is available, it must explain the reason and needed decision to the user. It must not circumvent a rejection through another route or automatically switch to full access. If automatic review is unavailable, the reason must be reported.

The `planning` command normally updates task bodies, priorities, and states under unset/`auto` workspace-write permissions. It does not select `permissionMode: plan`. Explicit `plan` remains read-only and cannot perform those updates.

For `agent: agy`:

| Value | agy CLI flag |
|-------|--------------|
| (not set) / `auto` / `bypassPermissions` / `skipPermissions` | `--dangerously-skip-permissions` |
| `dontAsk` | `--mode accept-edits` |
| `plan` | `--mode plan` |
| `default` / `acceptEdits` | (none; agy's interactive request-review default) |

> agy has no equivalent of Claude's `auto` mode, so `auto` (the default) is approximated with `--dangerously-skip-permissions` to keep board runs non-interactive. Set `permissionMode: default` to have agy pause for approval instead.

For `agent: grok`:

| Value | grok CLI flag |
|-------|---------------|
| (not set) / `auto` | `--permission-mode auto` |
| `bypassPermissions` / `skipPermissions` | `--permission-mode bypassPermissions` |
| `acceptEdits` / `dontAsk` / `plan` / `default` | `--permission-mode <value>` |

Unlike agy, grok natively supports `auto`, so the unset default uses `--permission-mode auto`.
