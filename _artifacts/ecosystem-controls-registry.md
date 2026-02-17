# newOS Controls Registry — Ecosystem Integration

> **Updated**: 2026-02-17  
> **Total Artifacts**: 72 (31 new from ecosystem plugins)

---

## Agents (5)

Sub-agents delegated to by the pipeline for specialized work.

| ID | Name | Model | Source | Description |
|----|------|-------|--------|-------------|
| `default-plan` | Planner | claude-sonnet | Core | Fallback planning agent, builds EffectDAGs from intents |
| `oracle` | Oracle | gemini-2.5-pro | Oh-My-OpenCode | High-reasoning architectural advisor (read-only) |
| `librarian` | Librarian | claude-sonnet | Oh-My-OpenCode | Context retrieval and documentation specialist |
| `reviewer` | Reviewer | claude-sonnet | Oh-My-OpenCode + Workspace | Read-only code quality and security reviewer |
| `explorer` | Explorer | qwen-1.5b | Oh-My-OpenCode | Codebase topology mapper and navigator |

---

## Tools (10)

Atomic operations with defined inputs/outputs.

| ID | Name | Type | Source | Description |
|----|------|------|--------|-------------|
| `filesystem-read` | Filesystem Read | local | Core | Read files and directories |
| `git-worktree` | Git Worktree | local | Opencode Workspace | Branch-isolated file operations |
| `ast-analyze` | AST Analyzer | local | Micode | AST-aware code analysis via tree-sitter |
| `marble-place` | Marble Place | ui | Core | Interactive map display (KDE Marble / OSM) |
| `web-search` | Web Search (Cited) | remote | websearch-cited | Cited web search with bibliography |
| `context-prune` | Context Prune | local | DCP | Distill/summarize tool outputs, prune obsolete context |
| `type-inject` | Type Inject | local | type-inject | TypeScript/Svelte type lookup and injection |
| `pty-spawn` | PTY Spawn | local | opencode-pty | Interactive persistent terminal (50k-line ring buffer) |
| `devcontainer-exec` | DevContainer Exec | local | devcontainers | Container-isolated command execution |
| `morph-fast-apply` | Morph Fast Apply | remote | morph-fast-apply | High-speed lazy code merge (10,500 tok/sec) |

---

## Skills (29)

Composed workflows — primary unit of intelligence growth.

### Core Skills (20)
| ID | Description |
|----|-------------|
| `controls-promote` | Write new artifacts to Controls |
| `gardener-evaluate` | Evaluate session quality |
| `job-intake` | Accept and validate incoming jobs |
| `queue-worker` | Process jobs from the queue |
| `safe-execute` | Execute tools with safety checks |
| `searchfs-query` | Query the capability index |
| `session-commit` | Commit a session to Store |
| `session-write` | Write session markdown |
| `text-ingest` | Ingest text input |
| `trace-index` | Index trace signals into RLM scores |
| `trace-scan` | Scan traces for patterns |
| `trigger-resolve` | Resolve trigger definitions |
| `ui-bridge` | Bridge between pipeline and UI |
| `ui-clarify-form` | Render clarification forms |
| `ui-confirm` | Render confirmation dialogs |
| `ui-render` | Render UI components |
| `ui-respond` | Send responses to UI |
| `voice-commit` | Commit voice sessions |
| `voice-ingest` | Ingest voice input |
| `voice-listen` | Listen for voice input |

### Ecosystem Skills (9)
| ID | Source | Description |
|----|--------|-------------|
| `parallel-executor` | Oh-My-OpenCode | Execute independent DAG steps concurrently |
| `model-router` | Oh-My-OpenCode | Route LLM calls to optimal model by task |
| `agent-broadcast` | Subtask2 | Async inter-agent messaging via JSONL bus |
| `memory-store` | Supermemory | Cross-session vector memory (store/recall/init) |
| `context-compact` | Micode | Aggressive context compaction at 50% threshold |
| `schedule-task` | Scheduler | Natural-language recurring task scheduling |
| `worktree-lifecycle` | Worktree | Create/merge/discard worktree flow with hooks |
| `rpi-enforce` | Micode | Research-Plan-Implement phase gate enforcement |
| `skill-load` | Skillful | On-demand skill loading by intent |

---

## Triggers (4)

Event-driven activation rules — all new from ecosystem.

| ID | Event Type | Action | Source | Description |
|----|-----------|--------|--------|-------------|
| `cron-schedule` | `cron` | `schedule-task` | Scheduler | Time-based recurring trigger (launchd/systemd) |
| `fs-watch` | `filesystem` | `job-intake` | Various | Filesystem change detection via @parcel/watcher |
| `webhook-inbound` | `webhook` | `job-intake` | Gateway | HTTP POST webhook with auth + payload matching |
| `session-complete` | `session.committed` | `gardener-evaluate` | Supermemory | Post-session gardener scan + memory persist |

---

## Models (5)

LLM model configurations referenced by agents via `model_ref`.

| ID | Provider | Context | Cost | Source | Best For |
|----|----------|---------|------|--------|----------|
| `claude-sonnet` | Anthropic | 200K | Medium | Core | Planning, synthesis |
| `qwen-1.5b` | Ollama | 32K | Free | Core | Fast local navigation |
| `gemini-2.5-pro` | Google | 1M | Medium | Gemini Auth | Long-context reasoning, Oracle |
| `gpt-5.2-codex` | OpenAI | 200K | High | Codex Auth | Code gen, debugging (effort variants) |
| `o1-preview` | OpenAI | 128K | High | Codex Auth | Deep reasoning, architecture |

---

## A2UI Components (12)

Agent-to-UI JSON schemas for rendering in the shell.

| ID | Source | Description |
|----|--------|-------------|
| `clarify-form` | Core | Multi-field clarification form |
| `confirm-dialog` | Core | Yes/No confirmation dialog |
| `diff-viewer` | Core | Side-by-side diff viewer |
| `media-gallery` | Core | Grid of media items |
| `timeline` | Core | Chronological event timeline |
| `voice-indicator` | Core | Voice activity indicator |
| `approval-card` | Subtask2 | Human-in-the-loop action approval |
| `marble-place` | Core | Interactive map place display |
| `plan-annotator` | Plannotator | Visual plan annotation with markup tools |
| `terminal-monitor` | opencode-pty | Live PTY output viewer (WebSocket stream) |
| `context-usage` | DCP | Token usage and pruning visualizer |
| `brainstorm-form` | Octto | Interactive brainstorming GUI (forms + trees) |

---

## Workflows (2)

Reusable execution plans — all new from ecosystem.

| ID | Source | Description |
|----|--------|-------------|
| `rpi-lifecycle` | Micode | Research→Plan→Implement cycle with phase gates |
| `code-review` | Oh-My-OpenCode | Branch→Review→Merge pipeline with approval card |

---

## Programs (2)

Self-contained executables — all new from ecosystem.

| ID | Language | Source | Description |
|----|----------|--------|-------------|
| `ast-grep-search` | TypeScript | Micode | AST-aware pattern search via tree-sitter |
| `ast-grep-replace` | TypeScript | Micode | AST-aware pattern replacement for refactoring |

---

## Ecosystem Source Index

Plugins integrated and their contributions across registries:

| Plugin | Agents | Tools | Skills | Triggers | Models | A2UI | Workflows | Programs |
|--------|--------|-------|--------|----------|--------|------|-----------|----------|
| Oh-My-OpenCode | 4 | — | 2 | — | — | — | 1 | — |
| Micode | — | — | 2 | — | — | — | 1 | 2 |
| Opencode Workspace | — | — | — | — | — | — | — | — |
| Subtask2 | — | — | 1 | — | — | — | — | — |
| websearch-cited | — | 1 | — | — | — | — | — | — |
| Dynamic Context Pruning | — | 1 | — | — | — | 1 | — | — |
| type-inject | — | 1 | — | — | — | — | — | — |
| opencode-pty | — | 1 | — | — | — | 1 | — | — |
| devcontainers | — | 1 | — | — | — | — | — | — |
| morph-fast-apply | — | 1 | — | — | — | — | — | — |
| Supermemory | — | — | 1 | 1 | — | — | — | — |
| Scheduler | — | — | 1 | 1 | — | — | — | — |
| Worktree | — | — | 1 | — | — | — | — | — |
| Skillful / Agent-Skills | — | — | 1 | — | — | — | — | — |
| Plannotator | — | — | — | — | — | 1 | — | — |
| Octto | — | — | — | — | — | 1 | — | — |
| Gemini Auth | — | — | — | — | 1 | — | — | — |
| OpenAI Codex Auth | — | — | — | — | 2 | — | — | — |
| Notificator | — | — | — | 1 | — | — | — | — |
| **Totals** | **4** | **6** | **9** | **4** | **3** | **4** | **2** | **2** |
