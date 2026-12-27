# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [3.36.0] - 2026-12-27

### 追加

- `agkan task list` で、子を持つタスクに `Children: N (ステータス別の件数)` を表示し、`task list --json` の該当タスクに `children`（`total` / `by_status` / `completed`）を追加。ボードのカードには `completed/total children done` を表示。集計対象は直接の子（アーカイブ済みを除く）で、一覧の絞り込みの影響を受けない。`done` と `closed` を完了として数える

## [3.35.0] - 2026-12-22

### 追加

- Claude Code の既定モデルカタログに Claude Opus 5.6 と Sonnet 5.6 を追加しました。

## [3.34.1] - 2026-12-19

### 追加

- Board でタスク URL（`/tasks/<id>`）から詳細ペインを開けるようにした。URL は開いているタスクに連動し、共有、再読み込み、ブラウザの戻る・進むに対応する。

## [3.34.0] - 2026-12-12

### 追加
- 組み込みの Codex `modelCatalog` に `gpt-6.3-astra`（effort は `low`, `medium`, `high`, `xhigh`, `max`, `ultra`, `persistent`）を追加し、`agkan init` の設定テンプレートと英語・日本語の設定リファレンス・CLI リファレンスにも載せた (#481)

## [3.33.0] - 2026-11-18

### 追加
- 組み込みの Codex `modelCatalog` に `gpt-6.2-sol`、`gpt-6.2-astra`、`gpt-6.1-terra`（effort は `low`, `medium`, `high`, `xhigh`, `max`, `ultra`）を追加した (#479)
- 組み込みの `agy` `modelCatalog` に `gemini-4-hydrogen`（effort は `low`, `medium`, `high`, `xhigh`）、`gemini-pro-orchestrator-g1-pro`（effort の指定なし）、`claude-opus-5-5`、`claude-sonnet-5-5`（effort は `low`, `medium`, `high`）を追加した (#479)
- 組み込みの Grok `modelCatalog` に `grok-4.7-build-fast`（effort は `low`, `medium`, `high`, `xhigh`）を追加した (#479)
- 追加したモデルを、`agkan init` が生成する設定テンプレートと、日英の設定ドキュメント・CLI リファレンスに掲載した (#479)

### 削除
- `agy models` の一覧から消えた `gemini-3.7-flash`、`claude-sonnet-4-6`、`claude-opus-4-6-thinking` を、組み込みの `agy` `modelCatalog` から削除した。これらを指定したままのタスクや `.agkan.yml` は検証でエラーになる。現行のモデルに変えるか、独自の `modelCatalog` で行を戻す (#479)

## [3.32.0] - 2026-11-06

### 追加
- `.agkan.yml` に `database.journalMode` 設定（既定は `wal`、`delete` も指定可）を追加した。`agkan config get` で表示され、不正な値は DB を開く前に拒否する (#477)

### 変更
- Hono を 4.12.5 から 4.13.16 に更新し、11 月のセキュリティ修正を取り込んだ (#476)

### 修正
- 別プロセスが書き込みロックを保持している間も、Board と CLI の読み取りを継続できるようにした。新規・既存のファイル DB は初回接続時に SQLite WAL に切り替わり、タスク ID とデータは維持される。他の接続と競合して切り替えられない場合は、Board / CLI を停止して再実行するよう案内して失敗する。ネットワークファイルシステムでは初回起動前に `database.journalMode: delete` を設定する。移行・バックアップ・`-wal` / `-shm` の扱いは `docs/sqlite-wal.md` を参照 (#477)

## [3.31.1] - 2026-11-06

### 変更
- スタンドアロンの Bun バイナリのビルド（`build:bun`）に使う Bun を 1.4.0 から 1.4.4 に更新し、最新のセキュリティパッチを取り込んだ (#474)

## [3.31.0] - 2026-11-05

### 追加
- CLI と Board を Bun 上で、スタンドアロンの Bun バイナリとしても実行できるようにした。`build:bun` はホストのプラットフォーム（Linux / macOS、x64 / arm64）向けにバイナリをビルドし、`install:bun` は `~/.local/bin/agkan` にインストールする。Bun 上では SQLite に `bun:sqlite`（Node.js と同じく書き込みロックを最大 5 秒待つ）、Board の端末セッションに `Bun.Terminal` を使う (#471)

### 変更
- 開発用 Node.js の指定を 22.22.0 から 22.23.4 に更新し、最新のセキュリティパッチを取り込んだ。Node.js 22 系は維持している (#778, #472)

### 修正
- Board の端末の実行ログ保存が SQLite の書き込みロック競合に当たった場合は再試行し、保存に失敗してもセッションが中断されないようにした (#471)
- CLI・AI によるタスク作成、タグ変更、ステータス変更の通知が届かない場合も Board に反映するようにした。表示中のタブは 2 秒ごとに再同期し、取得失敗・タイムアウトから復旧する。ドラッグ・ステータス保存中の更新は操作完了後に反映し、タグフィルターを開く際に最新の候補を取得する (#777)
- Board の端末セッションを 50 行ではなくブラウザが最後に報告した高さで開始するようにし、ブラウザが初期レイアウトを縮めた際に Codex 0.166.0 が "index outside of buffer" で異常終了しないようにした。Board 起動後の最初のセッションは引き続き 50 行で開始する (#773)

## [3.30.0] - 2026-10-17

### 追加
- `agy` のモデルカタログに `gemini-4-argon`（effort は `low` / `medium` / `high`）を追加し、`agkan task update --agent-model` や `agkan config` で選択できるようにした。`agkan init` が生成するモデル例と、CLI リファレンス・設定ドキュメントにも掲載した (#467)

## [3.29.0] - 2026-10-16

### 変更
- Board のブラウザタブ名をプロジェクト名主体（`<プロジェクト名> - agkan board`）にした。`--title` / `board.title` があればそれを、なければプロジェクトルートのディレクトリ名を使い、名前が取れない場合は従来どおり `agkan board` にする (#774)

### 修正
- `pr` の一括 run で、セッション終了時にタスクを `done` へ上書きせず `review` に留めるようにした。PR が未マージのタスクが `done` にならなくなり、それに依存するタスクがその変更を含まないまま起動されることがなくなった。すでに `review` / `done` / `closed` のタスクは変更しない

## [3.28.5] - 2026-10-09

### 変更
- Board のターミナルを 50 行に固定するのをやめ、xterm と PTY がパネルサイズに追従するようにした（PTY の起動時は引き続き 50 行）。実 Board で Codex 0.160.1 の稼働中 50 行セッションを縮めても panic しないことを確認済み (#773)

### 修正
- Board のターミナルで選択したテキストを OS 標準のショートカット（macOS は Cmd+C、Windows/Linux は Ctrl+C）でコピーできるようにした。クリップボードへアクセスできない場合は代替処理を使い、選択がない場合の Ctrl+C による中断操作は維持する (#770)

## [3.28.4] - 2026-10-06

### 変更
- `better-sqlite3` を `^11.7.0` から `^13.0.3` に更新し、対応する Node.js の最低バージョンを 20 から 22 に引き上げた（`engines.node` は `>=22.0.0`、CI も Node.js 22 で実行） (#454)
- 日本語版 changelog（`CHANGELOG.ja.md`）に 3.28.1〜3.28.3 の項目を追加した (#456)

### 修正
- ボードページの高さを `calc(100vh - 92px)` ではなく flex で決めるようにし、詳細パネルの下端がビューポート下端に一致して、ターミナルタブの最終行が見切れないようにした (#458)

## [3.28.3] - 2026-10-03

### 修正
- ボードのタスクパネルのターミナルを、パネルの下端に固定するようにした (#453)

## [3.28.2] - 2026-10-01

### 修正
- ボードのターミナルモーダルと PTY セッションの高さを 50 行に固定し、ブラウザ表示と PTY の行数がずれないようにした (#450)
- ボードのタスク詳細パネルで、説明をデフォルトでプレビュー表示にした (#451)

## [3.28.1] - 2026-09-30

### 修正
- 権限モードが未設定または `auto` のとき、Codex の `workspace-write` サンドボックスを維持するようにした。セッションは `on-request` 承認で起動し、承認は自動レビュー（`approvals_reviewer="auto_review"`）が処理する。ボードの一括実行は、Codex の起動失敗やエラー終了時に、同じ Ready タスクを再起動し続けず、理由を表示して停止する (#447)
- Codex のセッションログに長い行があっても、復帰文字による上書きを線形時間で処理することで、ターミナルログの永続化がブロックされないようにした (#448)

## [3.28.0] - 2026-09-30

### 追加
- 組み込みの Codex `modelCatalog` に `gpt-6.1-sol`（effort は `low`, `medium`, `high`, `xhigh`, `max`, `ultra`）を追加し、`agkan init` の設定テンプレートと日英のドキュメントにも記載した (#445)

### 修正
- Codex のボード計画セッションで、計画の完了前にターン完了通知が届いてもセッションを継続するようにした。タスクが `ready` または終了ステータスに到達した場合、もしくは最後の応答が正確に `exit` の場合のみ停止する (#444)
- node-pty が終了コード 0 を返しても、予期しないシグナルによる PTY の終了は失敗として扱うようにした。ユーザー操作とフックによる停止を予期しない終了と区別し、停止元・シグナル・終了コードを実行履歴に記録する (#444)

## [3.27.2] - 2026-09-29

### 修正
- Codex・agy・grok のボードセッションで、ターミナル出力が Claude の作業中または権限確認画面に似ていても、完了フックの通知で停止するようにした。画面判定による停止保留は Claude セッションのみに適用する (#763)

## [3.27.1] - 2026-09-25

### 変更
- `agkan init` が生成する run のモデルを `gpt-5.6-sol` から `gpt-6-astra` に更新し、README と設定例も生成内容に揃えた (#761)

### 修正
- version 2 の `models.planning` / `models.run` に `modelCatalog` にないモデルが設定されていても、ボード画面の表示とタスクのモデル・effort 編集が失敗しないようにした。そのフェーズの起動は従来どおりカタログエラーで失敗する
- `agkan task run-all` が SIGINT（Ctrl+C）または SIGTERM を受けたとき、実行中のエージェントプロセスを停止し、次の ready タスクを起動せず、終了コード 130（SIGINT）/ 143（SIGTERM）で終了するようにした。中断されたタスクは done にされず、その時点のステータスのまま残る

## [3.27.0] - 2026-09-24

### 追加
- 組み込みの `modelCatalog` に grok の `grok-4.7`（effort は `low`, `medium`, `high`, `xhigh`）を `grok-4.6` の前に追加し、`agkan init` が生成するテンプレートの grok の例でも `grok-4.7` を使うようにした。既存の grok の行は変更しない (#759)
- `.agkan.yml` の設定バージョン 2 を追加。`models.planning` と `models.run` がそれぞれ独自の `agent`・`model`・`effort` を選べる。タスク個別の上書きは引き続き最優先で、`pr` は run の設定を使い、フェーズごとの値は `modelCatalog` に対して検証され、未対応の将来のバージョンは明確なエラーになる。`agkan init` は planning に Claude/Fable/high、run に Codex/gpt-5.6-sol/high を生成する。バージョン 1 の設定は引き続き互換 (#758)
- 組み込みの `modelCatalog` に codex の `gpt-6-sol`（effort は `low`, `medium`, `high`, `xhigh`, `max`, `ultra`）と `gpt-6-luna`（同じ一覧から `ultra` を除いたもの）を `gpt-6-astra` の後に追加。既存の codex の行は変更しない (#760)

## [3.26.0] - 2026-09-21

### 追加
- 優先度順に ready タスクを逐次実行する `agkan task run-all` CLIコマンドを追加（Boardの一括「Run all」機能に相当）。1タスクでも失敗すると以降の実行を停止する。`--with-pr` でタスクごとにPRを作成するモードに切替、`--dry-run` で実行順序をプレビュー、`--json` で機械可読な出力に対応 (#747)
- `task find` コマンドおよび Board のフリーテキスト検索が、title/body に加えて `task_metadata.value` にもマッチするようにした。PR URL や外部チケット番号等の汎用的な metadata 値でタスクを検索できる (#727)
- `.agkan.yml` の設定スキーマに任意の `version` フィールドを追加。ファイルに指定がない場合、`loadConfig()` は `1` を返す (#750)
- Board の一括実行が設定エラーで停止したとき、何も表示されないままボタンが元の状態に戻っていた挙動を改善し、停止理由を `Bulk run stopped: <エラー内容>` のアラートで表示するようにした。ページのリロードや新しいタブで過去のエラーが再表示されることはない (#749)
- Board のタスク詳細パネルとタスク追加モーダルの Description を Markdown エディタにした。Write / Preview の切替と、見出し・箇条書き・コードブロック・リンクの挿入ボタンを備える。Description の編集中や未保存の変更がある間は、バックグラウンド更新で詳細パネルが再描画されず、更新警告が表示される (#754)
- Board の依存関係表示（Show dependencies）で、カードにホバーしたときに線を依存の向きで色分けするようにした。ホバーしたカードがブロックしているカード（連鎖を含む）への線は赤、ホバーしたカードをブロックしているカードからの線は青で表示し（従来は強調される線がすべて赤）、該当カードにも同色の枠線を付ける (#751)

### 修正
- Board が `permissionMode` 未設定または `dontAsk` で Codex セッションを起動する際、`workspace-write` サンドボックスのネットワークアクセスを許可するようにした（`--config sandbox_workspace_write.network_access=true`）。サンドボックスが agkan CLI から Board への localhost 通知を遮断していたため、Codex セッション内で `agkan task update <id> status ...` を実行しても DB は更新されるのにカードがリロードまで移動しなかった。Codex にはループバックのみを許可する設定がないため、セッション全体の外部通信が許可される点に注意 (#753)
- agy の起動時に、スラッシュコマンドの代わりに名前ベースのスキル指示（`Use "agkan-subtask" to execute this task`）を渡すようにした。agy は初期プロンプト内のスラッシュコマンドを解釈しないため、スキルが起動されていなかった。Board の単体実行・一括実行、および `agkan task run-all` に適用される。claude / codex / grok のプロンプトは変更なし (#755)
- catalog 行の `efforts` が空の agy モデル（`claude-sonnet-4-6` / `claude-opus-4-6-thinking` / `gpt-oss-120b-medium`）を選んだとき、config やタスクに effort があると Board の実行・一括実行・`agkan task run-all` が起動前に失敗する問題を修正。effort を捨てて、これらのモデルが拒否する `--effort` を付けずに agy を起動するようにした（`gemini-3.8-flash` など effort 対応モデルは従来どおり `--effort` が付く）(#757)
- `.agkan.yml` の `modelCatalog` や `agent` の値が不正なとき、Board の一括実行が ready タスクを理由の分からないまま（サーバーログにのみ出力）1件ずつスキップし続けていた問題を修正し、実行を停止するようにした。タスク個別の model / effort の上書きが catalog に無い場合は、従来どおりそのタスクのみスキップして続行する (#734)
- `models.run.effort` に設定した effort が、設定されたモデルで許可されていない（catalog 外の）とき、Board の一括実行が ready タスクを全てスキップしていた問題を修正し、原因を通知して実行を停止するようにした。タスク個別の model / effort の上書きが原因の場合は、従来どおりそのタスクのみスキップする (#748)

## [3.25.0] - 2026-09-12

### 追加
- git worktree 内で実行した場合に `.agkan.yml` の設定と `.agkan/` データベースディレクトリをメインリポジトリから解決するようにした。worktree の `.git` ポインタを辿ることで `loadConfig()` と `resolveDatabasePath()` が worktree 自体ではなくメインリポジトリを読むようになる。`AGENT_KANBAN_DB_PATH` は引き続き優先され、相対パスの場合は cwd から解決される。通常のリポジトリ・サブモジュール・git 以外のディレクトリは従来通り cwd を使う
- Board の `.agkan/config.yml` ディレクトリと `.agkan/board.pid` もプロジェクトルートから解決するようにし、git worktree から起動した board がメインリポジトリの board 状態を共有するようにした

### 修正
- テストモード（`.agkan-test/`）が worktree の cwd ではなくメインリポジトリに解決されていた不具合を修正。これにより異なる worktree での vitest 実行が同じ `data-<worker>.db` ファイルを共有してしまう問題があった

## [3.24.0] - 2026-09-12

### 追加
- `agent` に `claude` / `codex` / `agy` に加えて `grok` を追加。組み込みの `modelCatalog` に `grok-4.6`（effort: `low`, `medium`, `high`, `xhigh`）および `grok-4.5`（effort: `low`, `medium`, `high`）を追加した。`agent: grok` で起動したボードセッションは、`~/.grok/hooks/agkan-board-stop.json` に Stop フックを登録し（既存の他のフックファイルを壊さない）、ターン完了時（`reason: "end_turn"`）に自動終了する。初期プロンプトは `--` の後ろに位置引数として渡される
- Board のタスク詳細パネルのフィールド（タイトル・説明・ブランチなど）を自動保存するようにした。明示的な保存操作は不要になり、ブランチセレクターの対応とデバウンスされたポーリング更新も追加した (#744)

### 修正
- `agkan task meta set` / `meta delete` が `priority` 以外のキーでは `task.updated_at` を更新していなかった不具合を修正。Board の詳細パネルの再読み込み判定は `task.updated_at` から導出したカード属性を比較しているため、表示中のタスクに対するメタデータのみの書き込み（例: `meta set <id> pr <url>`）が自動リロードを起こさなかった (#719)

## [3.23.0] - 2026-09-09

### 追加
- `agkan task list` に `--meta <key=value>` と `--unblocked` フィルタを追加。`--meta` は繰り返し指定可能で各値は `key=value` 形式である必要がある。どちらのフィルタも `--json` 出力に反映される (#726)

### 変更
- タスクの `body` フィールドの最大長を 10,000 文字から 100,000 文字に拡張（`agkan task add` / `agkan task update`）。`title` の上限（200文字）は変更なし (#740)

## [3.22.0] - 2026-09-06

### 追加
- `.agkan.yml` に `modelCatalog` 設定を追加。タスクが選択できるモデルと、そのモデルで選べる reasoning effort を定義する。このキーを設定すると組み込みのカタログを丸ごと置き換える（行単位のマージはしない）。同じモデル名は 1 度しか書けない。カタログは `agkan config get` にも出力され、`agkan init` のテンプレートにコメントとして書き出される
- 組み込みの `modelCatalog` に codex の行を追加。claude の 4 行の後に `gpt-6-astra`, `gpt-5.6-sol`, `gpt-5.6-terra`（effort は `low`, `medium`, `high`, `xhigh`, `max`, `ultra`）と `gpt-5.6-luna`（同じ一覧から `ultra` を除いたもの）が並ぶ。`.agkan.yml` で `modelCatalog` を設定しなくてもタスクで codex のモデルを選べるようになった
- `agent` に `claude` / `codex` に加えて `agy` を追加。組み込みの `modelCatalog` に `agy models` の14モデルを追加した。各行は effort がモデルID自体に埋め込まれているため既定では effort のオーバーライドを受け付けない（プロジェクト側で `.agkan.yml` に effort を持つ独自の agy 行を定義することは可能で、その場合は agy 汎用の `--effort` フラグがそのまま渡される）。`agent: agy` で起動したボードセッションは、agy 唯一のグローバル設定ファイル `~/.gemini/config/hooks.json` に Stop フックを登録する（claude の `--settings` や codex の `--config notify=` のような起動時フラグが agy には無いため、ユーザーが既に持つ他のフックとマージして書き込む）。これによりセッションは自力で終了できるようになり、初期プロンプトは `agy -i <prompt>` で渡されるため、セッションは以降の入力を受け付ける対話状態のまま維持される。agy には claude の `auto` パーミッションモードに相当するものがないため、`permissionMode` が未設定または `auto` の場合は agy に `--dangerously-skip-permissions` を渡す。agy の対話的な request-review 動作を維持したい場合は `permissionMode: default` を設定する

### 変更
- タスク単位の model / effort の検証を、固定のエイリアス表（`fable`, `opus`, `sonnet`, `haiku`）と effort 表（`low`, `medium`, `high`, `xhigh`, `max`）から `modelCatalog` 基準に変更。planning / run それぞれについて model と effort をペアで検証し、effort は選択したモデルの行に含まれること（モデル未選択ならカタログの effort の和集合に含まれること）を要求する。`agkan task update` と `PATCH /api/tasks/:id` では、指定しなかった側にタスクの保存済みの値を使って検証する
- Board のモデル表示を `claude[Fable]` から `claude[fable]` に変更（`cli[model]` をそのまま表示し、先頭大文字化をやめた）。カタログから消えたモデル / effort が保存されている場合は、詳細パネルで `(not in catalog) <値>` と表示し、既定と区別できるようにした
- タスクの model が `modelCatalog` にない状態での実行を、既定モデルでの起動ではなく失敗にした（`POST /api/claude/tasks/:id/run` は 400、Bulk Run はそのタスクをスキップして続行）

## [3.21.0] - 2026-09-02

### 追加
- `agkan task add` / `agkan task update` に `--model-planning`, `--model-run`, `--effort-planning`, `--effort-run` フラグを追加。タスク実行時に使う Claude のモデルエイリアス（`fable`, `opus`, `sonnet`, `haiku`）と reasoning effort（`low`, `medium`, `high`, `xhigh`, `max`）をタスク単位で指定できる。`task update` で空文字を渡すとクリアされる。値は `agkan task get --json` にも出力され、`agkan task copy` でコピーされ、export/import にも含まれる

### 変更
- タスク単位の Claude model/effort override の保存先を、`task_metadata` の行（`model:planning` / `model:run` / `effort:planning` / `effort:run`）から `tasks` テーブルの専用カラムへ変更。既存の metadata は次回起動時のマイグレーションで自動的に移行され、元の行は削除される
- Codex エージェントのデフォルトモデルを変更。タスク単位のオーバーライドや `.agkan.yml` でモデルが未指定（または空文字に解決される場合）、Codex CLI自身のデフォルトに委ねる代わりに `gpt-5.6-sol` を使用するようにした。**破壊的変更**: agkanは今後常に `--model` をCodexに渡す。Codex CLI自身のデフォルトを使い続けたい場合は `models.codex.planning.model` / `models.codex.run.model` を明示的に設定すること (#14)
- `agkan init` テンプレートおよび `documentation/configuration.md` / `documentation/configuration.ja.md` の codex 設定例のモデル名を `gpt-5.1-codex` から `gpt-5.6-sol` に更新し、ランタイムの既定値と揃えた (#735)

## [3.20.2] - 2026-08-29

### 修正
- CLI で任意のタスクを更新すると、表示中の detail panel が無関係なタスクの更新であっても無条件にリロード（または編集中の警告バー表示）されていた問題を修正。表示中タスク自身のカード（status/updated-at/tags/blocked-by/blocking）が実際に変化した場合のみパネルを更新するようにした。背後のボードカードは従来どおり更新される (#718)

## [3.20.1] - 2026-08-05

### 修正
- Bulk Run で、実行中のタスクに対してユーザーが STOP ボタンを押した際、完了判定コールバックがタスクを `done` に更新してしまう問題を修正。`stopProcess()` が停止時に発火する合成完了イベントは、実際の正常終了と exitCode だけでは区別できなかったことが原因。`PtySessionService` が停止の起点（ユーザー起点 / hook 起点）を区別して記録するようにし、`BulkRunService` はユーザー起点の停止時のみ `done` への自動更新をスキップする（hook 起点の自動完了は維持） (#12)

## [3.20.0] - 2026-08-04

### 追加
- Board のタスク作成モーダルおよび詳細パネルに、planning/run コマンドで使用する Claude モデルをタスク単位で選択できる機能を追加。Fable もモデル選択肢に追加。タスク単位の指定は `.agkan.yml` の設定より優先され、指定がなければ CLI のデフォルトにフォールバックする (#715)
- Board UI に planning/run コマンドの reasoning effort（low/medium/high/xhigh/max）をタスク単位で選択できる機能を追加。モデル選択と同様の優先順位で解決される (#715)
- `Test` GitHub Actions ワークフローに `e2e` ジョブを追加し、18セクション構成の E2E スイート（`pnpm run test:e2e`）を PR および `main` への push のたびに実行するようにした。これまでは `pnpm run test:all` による手動実行のみだった (#641)

### 修正
- Board のカードで dragstart/dragend リスナーが重複登録され、document レベルの dragover リスナーもリークしていた問題を修正。カード数が多いボードでドラッグ操作を行うとリスナーの蓄積によりページがフリーズしていた (#11)

## [3.19.0] - 2026-07-10

### 追加
- `task comment update <comment-id> <content>` CLI コマンドを追加。Board API に既に存在するコメント編集機能と揃えた (#655)
- Board ターミナルセッションにスクリーン状態検知による安全なプロセス終了を追加。hook-stop フローがターミナルのスクリーン状態（ブロック/パーミッションプロンプト、スピナー動作、カーソル消去シーケンス）を検知し、実行中の作業を強制終了せず、安全にアイドル状態のときのみセッションを終了するようにした (#377)

### 修正
- Board の planning セッションが終了しない問題を修正。Stop フックのバックグラウンドジョブガードがすべての `Agent` ツール使用を実行中のバックグラウンドジョブとして扱い、完了判定を `<task-notification>` マーカーのみに依存していたが、同期（フォアグラウンド）実行の Agent はこのマーカーを一切出力しない。Agent の最終 tool_result（エラー・拒否の結果を含む）も完了として認識するようにし、真の非同期起動中はこれまで通りセッションを維持する
- `task purge`・`task archive`・`task unarchive` が BoardEventService に通知せず、Board クライアントが次のフルリフレッシュまで変更を認識できなかった問題を修正 (#628)
- `message.content` が単純な文字列でない場合（コンテンツブロック配列など）に Stop フックが `<task-notification>` マーカーを検出できなかった問題を修正 (#692)

## [3.18.0] - 2026-07-05

### 追加
- `task delete` と `tag delete` に `--dry-run` フラグを追加。影響を受ける子タスク、コメント、タグ関連付け、メタデータエントリ、ブロック関係の件数を事前確認できるようにした (#656)

### 修正
- `isPathSafe` がファイル名に `..` を部分文字列として含む場合（例: `release..notes.md`）に誤って拒否していた問題を修正。実際に `..` というパスセグメントを持つ場合のみ拒否するようにした (#632)
- フックコマンドに埋め込まれた絶対パスがクォートされておらず、インストールパスにスペースが含まれる場合に SessionStart/PreToolUse/PostToolUse/Stop フックが失敗する問題を修正 (#631)
- `task find --status` が無効なステータス値を検証せず受け付け、エラーではなく空の結果を静かに返していた問題を修正 (#630)

## [3.17.1] - 2026-07-05

### 修正
- `task update` のヘルプ文言とエラーメッセージに priority フィールドが含まれていなかった問題を修正 (#657)

### 変更
- `BRANCH_AUTO_GENERATE` 定数を複数ファイルで再定義せず単一の情報源に統合 (#637)
- `task purge` と `task archive` ルート間で重複していた日付パース処理を共通の `resolveBeforeDate` ヘルパーに抽出 (#639)

## [3.17.0] - 2026-07-05

### 追加
- `task add` に `--tag <names-or-ids>` オプションを追加。名前・ID指定でタグを付与しつつタスクを作成できるようにし、別途 `tag attach` を実行する必要をなくした (#650)

### 変更
- **破壊的変更:** `task add` の `-p` 短縮形の意味を `--parent` から `--priority` に変更。`task list` および新たに `-p` 短縮形を追加した `task update --priority` と統一し、全ての task サブコマンドで `-p` が一貫して priority を指すようにした。`task add` で parent を指定する場合は長形式の `--parent` を使用する必要がある (#660)

### 修正
- `task list --json` の0件時出力が通常時とスキーマ不一致だった問題を修正。list/tree view で `sort`/`order` が欠落、tree/dep-tree view で `viewMode` が欠落、`filters` のキーが各 view の通常時出力と一致していなかった (#659)
- `task list` のヘルプ文言を修正。`-s, --status` がカンマ区切りで複数指定できることと有効値一覧を明記し、`--all` のヘルプ文言に `icebox` を含む旨を追記 (#658)

## [3.16.0] - 2026-07-04

### 追加
- `task get` の出力に metadata を表示するようにした。Board の `GET /api/tasks/:id` および `task list` と同じ内容を持つ (#649)

### 修正
- `task add` で `--blocked-by`/`--blocks` の設定に失敗した場合（存在しないIDやサイクルなど）に孤立したタスクがDBに残ってしまう問題を修正。タスク作成とブロック関係の設定を単一トランザクションでラップするようにした (#626)
- Board ターミナルの Enter watchdog が、出力バッファがトランケートされた後に Enter 送信以降の出力を誤って計算する問題を修正。生のバッファインデックスではなく単調増加する累計出力長を追跡するようにした (#695)
- Claude の TUI が固定遅延で送信された Enter をペーストとして吸収し、送信が確定しないままセッションが停止する問題を修正。送信確認までEnterを最大3回リトライするようにした (#695)
- `task purge`/`task archive` のコマンド設定処理を共通化した際に失われていた、それぞれ異なる `--dry-run` ヘルプ文言を復元 (#638)
- vitest のカバレッジ設定で、テストから一度もインポートされないファイルが集計から除外されていた問題と、アンビエント宣言ファイル(`.d.ts`)がレポートに含まれてしまっていた問題を修正 (#644)

## [3.15.2] - 2026-07-04

### 修正
- Board の「Planning」（および Run/PR）ボタンが `Claude起動エラー ... HTTP 500: posix_spawnp failed.` で失敗する問題を修正。node-pty の同梱バイナリ `spawn-helper` が実行ビットを失う（pnpm on macOS がストアからモード 0644 で clone し、インストール毎に +x がリセットされる）ことが原因。サーバー起動時にバイナリの権限を自己修復し、`postinstall` スクリプトがインストール毎に +x を再付与、さらに spawn 失敗時にタスク情報付きでサーバーログを出力するようにした
- archive/unarchive時の `updated_at` がシステム時刻ではなくアプリ生成のISO 8601タイムスタンプを使用するよう修正 (#624)
- export/importでタスクのpriority、branch、archived状態が失われる問題を修正し、これらのフィールドを保持するようにした (#622)
- tree viewおよびCLIの依存関係ツリー表示で、祖先タスクがフィルタで除外された場合にフィルタ後の子タスクが表示されない問題を修正。祖先チェーン全体を辿ってpseudo-rootを決定するようにした (#627)
- Board APIが汎用的なエラーレスポンスを返していた問題を修正し、`AgkanError` のサブタイプを適切なHTTPステータスコードにマッピングするようにした (#625)
- e2eテスト `test_hook_attention.sh` が削除済みの `/api/attention/stream` エンドポイントを参照していた問題を修正し、統合後の `/api/board/stream` エンドポイントを使用するようにした (#671)

## [3.15.1] - 2026-07-03

### 修正
- Board run で /loop 自己再開により実装完了後もセッションが終了しない問題を、タスクが目標statusへ到達した時点で終了するよう修正 (#665)
- Stop hook で、バックグラウンドのsub agent/Bashジョブが実行中でも目標status到達時点で即座に `complete` を送信し、PTYプロセスツリー（実行中のsub agentも含む）ごとkillしてしまう問題を修正。background-jobガードをstatus到達判定より優先するよう変更 (#666)
- sub agentが新しいツール名 `Agent` で実行された場合、または `run_in_background` フラグを明示的に指定しない場合に、Stop hookのbackground-jobガードがそれを認識できず、Board runセッションが実装途中でkillされる（SIGHUP、復旧不能）問題を修正。`BOARD_TARGET_STATUS` 設定時は、無条件complete経路を撤去し、status到達判定のみを終了信号とすることで、未認識のツール呼び出しが実行中でもセッションがkillされず残留する（手動停止で復旧可能）ようにした (#667)
- CLIのエラー出力をstdoutからstderrへ一貫して送るよう修正。core のエラーハンドリング、コマンドエラー、タスク個別のエラーメッセージが対象で、stdoutをパースするスクリプトにエラーテキストが混入しないようにした (#648)
- `task list` のツリー表示・依存関係ツリー表示におけるN+1クエリを解消し、ノードごとのクエリをバッチ読み込みに置き換えることで大規模タスクセットでのパフォーマンスを改善 (#663)

## [3.15.0] - 2026-07-02

### 追加
- `.agkan.yml` に `permissionMode` 設定キーを追加し、ボードのタスク実行時の Claude CLI パーミッションモードを制御できるようにした

### 変更
- Claude CLI のデフォルトパーミッションモードを `--dangerously-skip-permissions` から `--permission-mode auto` に変更。従来の動作を維持するには `.agkan.yml` に `permissionMode: skipPermissions` を設定すること

### 修正
- Board の「Run all」実行中に、プロセスが出力購読登録前に終了した場合・ユーザーが実行中タスクを手動停止した場合・セッションや実行ログが存在しない場合に、ループが途中で停止するバグを修正
- ボードでブランチ入力を自動生成から手動入力モードに切り替えた際、先頭文字が重複する問題を修正
- Run all が表示中タスクの新しいセッションを開始した際のターミナル再接続を修正
- BulkRun 成功時にタスクステータスを自動的に done に更新するよう修正
- stopProcess で done を発行する前に userStoppedTasks をマークするよう修正し、停止順序を正しく保持
- タグ ID/名前解決を統一し、数字始まりの名前の誤解決を防止
- stop hook でトランスクリプト全体の task-notification スキャンによりバックグラウンドジョブの実行検知を修正

## [3.14.1] - 2026-06-13

### 修正
- Board の Planning/Run 実行後、最終アシスタントターンがテキストのみで終わる場合（AskUserQuestion 回答後・バックグラウンドジョブ完了後など）にターミナルセッションが終了しない問題を修正
- プロンプト入力タイミングの問題を修正するため `PROMPT_ENTER_DELAY_MS` を 100ms から 200ms に増加

## [3.14.0] - 2026-05-30

### 追加
- `.agkan.yml` の設定値（デフォルト適用後の解決済み値）を取得する `agkan config get [key]` コマンドを追加
- 現在実行中のタスクに移動できるボードの実行中インジケータードロップダウンを追加
- ボードでテキスト入力によるブランチ名の手動入力に対応
- CLI コマンドのタスクおよびタグ変更時にボードへの通知を追加

### 変更
- Board の Planning/Run ボタンのセッション終了時に `exit` を bash コマンドとして実行するのではなく、プロンプト（ユーザー入力）として送信するよう変更
- ボードの SSE ストリーミングを単一の `/api/board/stream` エンドポイントに統合

### 修正
- ボードの実行中インジケータードロップダウンのスピナーボーダーカラーに CSS 変数を使用するよう修正
- ブロック追加・削除コマンドに `notifyBoard()` を追加
- ボードプロンプトの終了命令から先頭のスラッシュを削除
- ボードで Escape キー押下時、詳細パネルよりもタスク追加モーダルを優先して閉じるよう修正

## [3.13.0] - 2026-05-19

### 追加
- ボードでタスクIDによる検索に対応

### 修正
- タスク完了後にセッションが終了しない問題を修正
- ボード起動の Claude Code プロンプトに /exit 命令を追加

## [3.12.0] - 2026-05-19

### 追加
- コンテキスト出力に agkan タスク管理の必須指示を追加

### 修正
- planning コマンド時はブランチ作成手順をスキップするよう修正

## [3.11.1] - 2026-05-17

### 追加
- `agkan init` 実行時、既存の `settings.local.json` を上書きする前にタイムスタンプ付きバックアップ (`.claude/settings.local.json.agkan-backup-<YYYYMMDDHHmmss>`) を作成するようになりました。バックアップ失敗時はデータ保護のため書き込みを中断します。

## [3.11.0] - 2026-05-17

### 追加
- `agkan context` コマンドを追加。Claude Code の SessionStart hook 用に最小限のセッションブリーフを出力します (`--hook` で `additionalContext` を含む単一行 JSON)。
- `agkan agent-guide --hook` の代替として `agkan context --hook` コマンドを追加

### 変更
- `agkan init` が `.claude/settings.local.json` に SessionStart hook (`agkan context --hook` を呼び出す) を追加するようになりました。マージは冪等で、既存エントリとインデントを保持します。

### 修正
- ボードのブランチドロップダウンの表示件数が10件に固定されていた問題を修正

### 非推奨
- `agkan agent-guide --hook` を非推奨にしました。次のメジャーバージョンで削除予定です。SessionStart hook 用途では `agkan context --hook` を使用してください。`agent-guide` コマンド本体 (`--hook` なし) は引き続き完全リファレンスとして利用できます。

## [3.10.0] - 2026-05-17

### 追加
- タスクテーブルとモデルに `branch` フィールドを追加

### 修正
- Stop hook 入力に存在しない `stop_reason` フィールドではなく `stop_hook_active` を確認するよう修正し、Board の planning 実行で Claude の自動終了が発火しなかった問題を修正

## [3.0.0-rc10] - 2026-04-04

### 追加
- ボードの詳細パネルで「Blocked by」「Blocking」「Parent」関係項目をクリック可能に

### 修正
- ボードの依存関係変更を検出するためポーリングシグネチャに task_blocks を含めるよう修正

## [3.0.0-rc9] - 2026-04-03

### 変更
- エージェントガイドにタスクコピーコマンドを追加

## [3.0.0-rc8] - 2026-04-03

### 追加
- タスクコピーコマンドを追加

### 修正
- ボードの同一カラム内タスクの依存関係矢印レンダリングを修正
- SVGオーバーレイ再作成時に arrowMarkers キャッシュをクリア
- ドラッグ＆ドロップのステータス更新後に古いポーリングで上書きされる問題を修正

## [3.0.0-rc7] - 2026-04-03

### 追加
- ボードのデーモン start/stop/restart サブコマンドを追加
- ボードコマンドを適切なサブコマンド構造に変換
- サーバーステータスとタスクサマリーを表示する status サブコマンドを追加

### 変更
- .npmrc に minimum-release-age 設定を追加

## [3.0.0-rc6] - 2026-04-02

### 修正
- ボードヘッダーの読み込みインジケーターが h1 で改行される問題を修正
- 詳細パネルのコピー ID ボタンのレイアウトとスタイルを修正

## [3.0.0-rc5] - 2026-03-31

### 修正
- ボードヘッダーの実行中インジケーターを h1 タグ内に移動

## [3.0.0-rc4] - 2026-03-31

### 追加
- ボードヘッダーに実行中インジケータースピナーを追加

### 修正
- ボードヘッダーの実行中インジケーターを h1 直後に移動

## [3.0.0-rc3] - 2026-03-31

### 追加
- タスク作成時のデフォルト優先度を medium に設定

### 修正
- ボードのタスク切り替え時のテキストエリアリサイズを double rAF で修正

### リファクタリング
- マイグレーションで pragma_table_info() を addColumnIfNotExists ヘルパーに置き換え
- マイグレーションで sqlite_master を SAVEPOINT ベースの CHECK 制約チェックに置き換え

## [3.0.0-rc2] - 2026-03-30

### 修正
- 詳細パネルの非同期更新警告における再読み込みボタンのサイズを修正

## [3.0.0-rc1] - 2026-03-30

### 追加
- `task list` コマンドに `--priority` フィルタオプションを追加。カンマ区切りで複数指定可能（例: `--priority high` または `--priority critical,high`）(#119)

## [1.4.0] - 2026-03-02

### 追加
- `task update` コマンドに `--json` オプションを追加（`success`、`task`、`counts` フィールドを含む構造化 JSON を出力）

## [1.1.0] - 2026-02-19

### 追加
- アクティブでないタスクを退避する icebox ステータスを追加
- `task update` コマンドにファイルから本文を読み込む `--file` オプションを追加 (`agkan task update <id> body --file <path>`)
- AIエージェント協働ドキュメントの `agent-guide` コマンドを追加

### 修正
- タイムスタンプが同一の場合のタグソート順を確定的に修正

### 変更
- agent guide コンテンツを英語に翻訳
- README のセクション構成を整理

### 削除
- package.json から無効な `akan` bin エイリアスを削除

## [1.0.0] - 2026-02-13

### Added
- Initial release of agkan CLI tool
- Task management commands: `add`, `list`, `get`, `update`, `delete`
- Five task statuses: `backlog`, `ready`, `in_progress`, `done`, `closed`
- Task fields: title, body, author, status, created_at, updated_at
- Attachment system for files
- File service for reading markdown files
- SQLite database backend with better-sqlite3
- Colorized CLI output with chalk
- Status-based filtering and author-based filtering
- Formatted date display
- Comprehensive test suite with vitest
