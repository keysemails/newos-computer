---
name: trace-index
description: >
  Index a completed session trace from the Store into the Controls Cognitive
  LSP for cross-referencing. This enables the Navigator to factor past
  execution history into capability scoring — e.g., preferring tools that
  succeeded recently over tools that failed. This is the interface through
  which Controls reads from the Store to enrich context-aware search.
tags: [domain:core, interface:store, module:controls]
inputs:
  session_filepath: string    # Path to session-<uuid>.md in the Store
  session_data:
    intent: string            # Original user intent
    jj_commit_hash: string    # Cryptographic proof of state mutation
    artifacts_generated: string[]  # Filepaths of generated artifacts
    valence: number           # +1 (success) or -1 (failure)
    capabilities_used: string[]  # IDs of capabilities invoked
    duration_ms: number       # Total execution time
outputs:
  indexed: boolean            # Whether the trace was indexed
  capabilities_updated: string[]  # Capability IDs whose scores were adjusted
---

# trace-index

## Purpose

When a session completes and is written to the Store, the Controls Cognitive
LSP needs to know about it so it can adjust capability relevance scores.
This is a **feedback signal** — successful tool/skill uses boost their
`relevance_score` in future `searchfs` queries; failures decrease it.

## When To Use

The Committer calls this skill after:
1. An `EffectDAG` step completes (success or failure)
2. The full session trace is appended to `Store/<space>/traces/trace.jsonl`
3. The `jj commit` is finalized

This happens **synchronously** — the Committer updates the LSP in the same
transaction as writing the trace, so the Navigator never sees stale data.

## Scoring Logic

The Cognitive LSP maintains an in-memory score table alongside the capabilities
index. When a trace is indexed:

```
for each capability_id in session.capabilities_used:
  if session.valence > 0:
    score[capability_id] += 0.1 * valence
  else:
    score[capability_id] += 0.05 * valence  # failures decay slower

  # Recency bias: recent uses contribute more
  score[capability_id] *= recency_factor(session.timestamp)
```

These scores feed into the `relevance_score` field returned by `searchfs`.

## Invariant

> The scoring table is ephemeral like the rest of the SQLite index. If the
> indexer restarts, scores reset to neutral. The Gardener handles long-term
> learning by promoting proven patterns to permanent Controls artifacts.

## SQLite Extension

```sql
CREATE TABLE IF NOT EXISTS capability_scores (
  capability_id TEXT PRIMARY KEY REFERENCES capabilities(id),
  success_count INTEGER DEFAULT 0,
  failure_count INTEGER DEFAULT 0,
  cumulative_score REAL DEFAULT 0.0,
  last_used_at INTEGER,
  last_session_hash TEXT
);
```

## Example

After a successful session that used `filesystem-read` and `media-gallery`:

```
→ trace-index({
    session_filepath: "~/newOS/Store/04_engineering/.../session-abc123.md",
    session_data: {
      intent: "Show me my recent photos",
      jj_commit_hash: "a1b2c3d4",
      artifacts_generated: [],
      valence: 1,
      capabilities_used: ["filesystem-read", "media-gallery"],
      duration_ms: 1200
    }
  })

← {
    indexed: true,
    capabilities_updated: ["filesystem-read", "media-gallery"]
  }
```

Next time `searchfs` is called, `filesystem-read` and `media-gallery` will
rank slightly higher for similar intents.

## MCP Tool Binding

```
MCP Server: newos-controls
Tool Name:  trace_index
Permission: allow (write to ephemeral index only, no persistent state)
```

## Trace Events Emitted

- `trace_indexed` — session_filepath, capabilities_used count, valence
- `capability_score_updated` — capability_id, old_score, new_score
