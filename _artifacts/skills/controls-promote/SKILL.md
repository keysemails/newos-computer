---
name: controls-promote
description: >
  Promote a proven execution pattern from the Store into the Controls layer
  as a permanent artifact. This is the interface through which the Gardener
  (Module 6) writes new capabilities — memory.md, program.py, belief.md,
  skill.md, or agent.md — back into Controls, enabling recursive
  self-improvement. Every promotion is atomically committed via jj.
tags: [domain:core, interface:gardener, module:controls]
inputs:
  artifact_kind: string  # agent|skill|plan|model|tool|function
  artifact_content: string  # Full file content (frontmatter + body)
  source_session: string    # session-<uuid> that originated this artifact
  source_trace_hash: string # jj commit hash proving provenance
  target_path: string?      # Optional: override default placement
outputs:
  artifact_id: string     # ID of the new artifact
  filepath: string        # Where it was written in Controls
  jj_commit_hash: string  # Commit hash of the promotion
  indexed: boolean        # Whether the Cognitive LSP has picked it up
---

# controls-promote

## Purpose

This skill is the **write interface** to Controls. It is used exclusively by
the Gardener daemon to promote successful execution patterns from the Store
into permanent Controls artifacts. This closes the recursive feedback loop:

```
User intent → Controls → Planner → Execution → Store → Gardener → Controls
```

## When To Use

The Gardener invokes this skill when:
- A session in the Store has a high valence score (+1)
- The execution path contains a reusable pattern not yet in Controls
- A new tool/skill/agent combination proved effective and should be permanent

## Artifact Types That Can Be Promoted

| Kind | File | Purpose |
|---|---|---|
| `memory` | `memory.md` | Factual knowledge extracted from sessions |
| `program` | `program.py` | Executable function extracted from a session |
| `belief` | `belief.md` | Heuristic or decision rule |
| `skill` | `SKILL.md` | New OpenCode-native skill with Zod-typed I/O |
| `agent` | `.agent.md` | New agent persona |

## Safety Constraints

- **Requires approval**: This skill is configured as `"ask"` in OpenCode
  permissions — the Committer will request user approval before writing
- **Atomic commit**: Every promotion is wrapped in `jj commit -m "Gardener:
  promote <artifact_id> from session-<uuid>"`
- **Provenance tracking**: The `source_session` and `source_trace_hash` fields
  cryptographically link the new artifact to the session that inspired it
- **Validation**: The artifact content is validated against the Universal
  Pointer Contract (YAML frontmatter) before writing. Invalid artifacts
  are rejected with a structured error.

## Flow

```
Gardener detects high-valence session in Store
  │
  ▼
Extracts reusable pattern → generates artifact content
  │
  ▼
Calls controls-promote(artifact_kind, artifact_content, ...)
  │
  ▼
Committer evaluates: permission = "ask"
  │
  ▼
A2UI shows approval surface to user (via ui.sock)
  │
  ├─ User rejects → log, no-op
  │
  ▼
Write file to Controls/<kind>/<name>
  │
  ▼
jj commit -m "Gardener: promote <id>"
  │
  ▼
Cognitive LSP @parcel/watcher picks up new file
  │
  ▼
UPSERT into bun:sqlite → available via searchfs
```

## MCP Tool Binding

```
MCP Server: newos-controls
Tool Name:  controls_promote
Permission: ask (requires user approval)
```

## Trace Events Emitted

- `controls_promote_requested` — artifact_kind, source_session
- `controls_promote_approved` / `controls_promote_rejected`
- `controls_promote_committed` — filepath, jj_commit_hash
- `controls_promote_indexed` — artifact_id, indexed_at
