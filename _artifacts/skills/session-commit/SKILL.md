---
name: session-commit
description: >
  Finalize a completed session by writing the trace, artifacts, and
  valence score to the Store, then executing an atomic jj commit. This
  is the interface through which the OpenCode Core (Committer) writes
  execution results to the Store, creating the permanent record that
  the Gardener later analyzes for recursive self-improvement.
tags: [domain:core, interface:store, module:opencode-core]
inputs:
  session_id: string            # OpenCode session ID
  intent: string                # Original user intent
  space_path: string            # ~/newOS/Store/<domain>/<goal>/<project>/<space>/
  steps_completed: array        # Completed EffectDAG steps with results
    - step_id: string
      action: string
      capability_id: string
      status: string            # completed | failed | skipped
      duration_ms: number
      output_summary: string?
  artifacts_generated: string[] # Filepaths of files created/modified
  valence: number               # +1 (success) or -1 (failure)
outputs:
  session_filepath: string      # Final session-<uuid>.md path in Store
  trace_filepath: string        # trace.jsonl path
  jj_commit_hash: string        # Cryptographic proof of the commit
  gardener_notified: boolean    # Whether the Gardener was signaled
---

# session-commit

## Purpose

This skill writes the final results of a completed cognitive pipeline
to the Store. It is the **last step** in every execution — after all
`EffectDAG` steps have been committed individually, this skill produces
the final session summary and atomic commit.

## When To Use

The Committer invokes this skill after:
1. All `EffectDAG` steps have been executed (or skipped/failed)
2. The Synthesizer agent has produced the final output summary
3. The user has seen the results (via `ui-render`)

## What Gets Written

### 1. Session Markdown (`session-<uuid>.md`)

Human-readable trace of the entire interaction:

```markdown
# Session abc123-def456

**Intent:** Show me my recent photos and videos
**Date:** 2026-02-16T22:00:00Z
**Valence:** +1 (success)
**Duration:** 1,200ms

## Execution Trace

| Step | Action | Capability | Status | Time |
|------|--------|-----------|--------|------|
| 1 | EXECUTE_TOOL | filesystem-read | completed | 450ms |
| 2 | RENDER_UI | media-gallery | completed | 120ms |

## Artifacts Generated

- (none — read-only session)

## JJ Commit

`a1b2c3d4e5f6...`
```

### 2. Trace JSONL (`traces/trace.jsonl`)

Machine-readable append-only log:

```jsonl
{"timestamp":1739743200,"session_id":"abc123","step_id":"1","action":"EXECUTE_TOOL","capability_id":"filesystem-read","status":"completed","duration_ms":450,"jj_commit_hash":"a1b2c3d4"}
{"timestamp":1739743201,"session_id":"abc123","step_id":"2","action":"RENDER_UI","capability_id":"media-gallery","status":"completed","duration_ms":120,"jj_commit_hash":"e5f6g7h8"}
```

### 3. Final Atomic Commit

```bash
jj commit -m "session-abc123: Show me my recent photos (valence: +1)"
```

## Store Path Contract

```
~/newOS/Store/
  └── <domain>/           # e.g., 04_engineering
      └── <goal>/         # e.g., media-browsing
          └── <project>/  # e.g., personal-photos
              └── <space>/
                  ├── session-abc123.md
                  └── traces/
                      └── trace.jsonl
```

The path is derived from the `JobEnvelope.context` fields. If the
directory doesn't exist, the Committer creates it (with `jj` tracking).

## Gardener Signal

After writing, the Committer calls `trace-index` (Controls interface)
to update the Cognitive LSP's capability scores. The Gardener picks
up the new session file asynchronously via `@parcel/watcher` on the Store.

```
session-commit completes
  │
  ├─→ trace-index(session_data) → Updates Cognitive LSP scores (sync)
  │
  └─→ @parcel/watcher fires → Gardener reads new session (async)
```

## Leveraging Native Technologies

- **Jujutsu (`jj`)**: The commit is the session's cryptographic seal.
  `jj log` shows the full history. `jj undo` reverts any session.
  The commit hash is embedded in the session markdown and trace JSONL
  for bidirectional traceability: given a commit hash → find the session;
  given a session → find the commit.

- **Bun filesystem**: `Bun.write()` for atomic file writes. `Bun.file()`
  for append to `trace.jsonl`. No custom file locking needed — writes
  are sequential within the Committer's event loop.

- **`@parcel/watcher`**: The Gardener doesn't poll the Store. FSEvents
  fire when `session-<uuid>.md` is written, and the Gardener reacts.

- **Zod**: The session trace data is validated against `SessionTraceSchema`
  before writing, ensuring the Gardener always receives well-formed input.

## Valence Scoring

The valence score is a simple signal:
- **+1**: All steps completed successfully, user did not reject
- **-1**: Any step failed, or user rejected the plan
- **0**: Partial completion (some steps succeeded, some skipped)

This feeds into the `ralph-rlm` plugin's MCTS scoring via `trace-index`.

## Trace Events Emitted

- `session_commit_started` — session_id, step_count, valence
- `session_markdown_written` — filepath, byte size
- `trace_jsonl_appended` — entry count
- `jj_commit_completed` — commit_hash
- `session_commit_completed` — total_duration_ms
