# Controls Module — Product Requirements Document

**Module:** Controls (The Cognitive Control Plane)
**Author:** Newfoundation AI Research Lab — CTO & Lead Engineer
**Version:** 1.0
**Date:** 2026-02-16
**Status:** First module to build

---

## 1. Why Controls First

OpenCode.ai is a pre-existing product. It already provides:
- Agent configuration and switching
- Skill discovery from `SKILL.md` files on the filesystem
- Tool execution via MCP servers
- Permission boundaries (`allow/ask/deny`)
- Plugin hooks for lifecycle customization
- Headless server + SDK for programmatic invocation

**None of that works without something to discover.** Controls is the artifact layer that gives OpenCode its capabilities. Without Controls, OpenCode is an empty shell. Every other module (Gateway, Store, Gardener) either reads from or writes to Controls.

---

## 2. Module Definition

**Controls** is the meta-cognitive layer of newOS. It is a filesystem directory tree containing standardized artifacts — agents, skills, tools, programs, models, A2UI component definitions, and triggers. These artifacts are **the only part of the system that evolves over time**.

Controls has two sub-concerns:
1. **The Artifact Layer** — the files themselves (static, human/machine-authored)
2. **The Cognitive LSP** — an ephemeral in-memory index that makes the artifacts queryable at sub-millisecond speed

### What Controls IS
- A directory of Markdown/YAML/JSON/TypeScript files
- An ephemeral SQLite index rebuilt from those files
- An MCP tool (`searchfs`) that OpenCode queries

### What Controls IS NOT
- A database
- A server with its own API
- A framework
- Anything that "thinks" — Controls is purely a read surface

---

## 3. Filesystem Layout

```
~/newOS/Controls/
├── agents/                    # Agent persona definitions
│   ├── default-plan.agent.md  # Default conservative planning agent
│   └── ...
├── models/                    # Model registry cards
│   ├── claude-sonnet.model.md # Frontier planning model
│   ├── qwen-1.5b.model.md    # Navigator search model
│   └── ...
├── skills/                    # OpenCode-native SKILL.md files
│   ├── searchfs-query/
│   │   └── SKILL.md           # Interface: Controls → OpenCode Core
│   ├── controls-promote/
│   │   └── SKILL.md           # Interface: Gardener → Controls
│   ├── trigger-resolve/
│   │   └── SKILL.md           # Interface: Gateway → Controls
│   ├── trace-index/
│   │   └── SKILL.md           # Interface: Controls → Store
│   ├── voice-listen/
│   │   └── SKILL.md
│   ├── voice-commit/
│   │   └── SKILL.md
│   ├── ui-confirm/
│   │   └── SKILL.md
│   ├── ui-clarify-form/
│   │   └── SKILL.md
│   └── safe-execute/
│       └── SKILL.md
├── programs/                  # Raw executable functions
│   └── ...
├── tools/                     # MCP tool cards + local wrappers
│   ├── filesystem-read.tool.md
│   └── ...
├── a2ui/                      # A2UI component catalogue
│   ├── media-gallery.json
│   ├── voice-indicator.json
│   ├── confirm-dialog.json
│   └── ...
├── workflows/                 # Deterministic execution plans
│   └── ...
└── triggers/                  # Trigger definitions
    └── ...
```

### Leveraging OpenCode's Native Skill Discovery

OpenCode discovers skills by walking up from the current working directory to the git worktree root, loading any `SKILL.md` found in `.opencode/skills/<name>/SKILL.md`. For newOS, we configure OpenCode to also load from `~/newOS/Controls/skills/`.

> [!IMPORTANT]
> Each `SKILL.md` **must** satisfy OpenCode's naming rules:
> - Located at `<discovery_path>/skills/<skill-name>/SKILL.md`
> - Contains required YAML frontmatter: `name` and `description`
> - Skill name must be lowercase with hyphens

---

## 4. Universal Pointer Contract

Every artifact file in Controls starts with a YAML frontmatter card header designed for fast LLM triage. The body is human-readable detail.

### Required Fields (all kinds)

```yaml
---
id: <stable unique identifier>
kind: agent | skill | plan | model | tool | function | trigger | a2ui-component
name: <human-readable name>
description: <1-2 line description for LLM card-pass scoring>
version: <semver>
tags: [<domain:tag>, ...]
inputs:                    # Optional: Zod-compatible schema
  <param>: <type>
outputs:                   # Optional: Zod-compatible schema
  <param>: <type>
links: [<id>, ...]         # Optional: references to other artifacts
---
```

### Type-Specific Extensions

**Agent** (`.agent.md`):
```yaml
model_ref: <model id>
allowed_tools: [<tool id>, ...]
allowed_paths: [<path>, ...]
default_skills: [<skill id>, ...]
system_prompt: |
  <multi-line prompt>
```

**Model** (`.model.md`):
```yaml
provider: anthropic | openai | local
latency_tier: fast | medium | slow
cost_tier: free | cheap | expensive
strengths: [<strength>, ...]
constraints: [<constraint>, ...]
when_to_use: <description>
```

**Tool** (`.tool.md`):
```yaml
type: mcp | local | shell
side_effects: [read | write | network | shell]
auth_required: boolean
safe_mode: <description of read-only fallback>
command: <shell command or MCP endpoint>
```

**Trigger** (`.trigger.md`):
```yaml
source: fswatch | cron | webhook | manual
match: <path glob | cron schedule | endpoint>
target_agent: <agent id>
target_skill: <skill id>
policy:
  dedupe_key: <template>
  concurrency_key: <key>
  rate_limit: <n/interval>
  retry: { max_attempts: 3, backoff: exponential }
```

**A2UI Component** (`.json`):
```json
{
  "id": "media-gallery",
  "kind": "a2ui-component",
  "name": "Media Gallery",
  "description": "Responsive grid display for photos, videos, and audio files",
  "props": {
    "items": { "type": "array", "items": { "type": "object", "properties": { "url": "string", "type": "string", "thumbnail": "string", "title": "string" } } },
    "layout": { "type": "string", "enum": ["grid", "list", "masonry"] },
    "columns": { "type": "number", "default": 3 }
  },
  "events": ["item-click", "item-select"]
}
```

---

## 5. Cognitive LSP (Ephemeral Index)

### 5.1 Purpose

OpenCode must not read the entire Controls directory tree on every query. The Cognitive LSP is a **Bun daemon** that:
1. Watches `~/newOS/Controls/` via `@parcel/watcher` (C++ FSEvents bindings)
2. Parses frontmatter from every artifact file
3. Projects into an **ephemeral in-memory `bun:sqlite`** database
4. Exposes a `searchfs` MCP tool that OpenCode's Navigator queries

### 5.2 Native Technology Leverage

| Technology | How It's Used | Why This Specific Choice |
|---|---|---|
| **`@parcel/watcher`** | Watches `~/newOS/Controls/` for file changes | Kernel-level C++ FSEvents bindings. No polling. No dropped events. No race conditions. The only macOS watcher that hooks directly into FSEvents at the kernel level. |
| **`bun:sqlite`** | In-memory ephemeral database | Built into Bun runtime — zero external dependency. Sub-millisecond queries. WAL mode not needed since write-to-read is synchronous within the same process. |
| **Bun runtime** | Executes the indexer daemon | Native TypeScript execution without build step. 4× faster startup than Node. Built-in test runner. |
| **Zod** | Validates frontmatter on parse | Guarantees type safety at the Controls boundary. If a malformed file is dropped in, Zod throws a typed error — the system doesn't corrupt. |
| **`launchd`** | Supervises the indexer daemon | `KeepAlive` restarts on crash. Log routing to `~/.newos/logs/indexer.jsonl`. Socket activation optional. |
| **MCP** | Exposes `searchfs` to OpenCode | OpenCode natively speaks MCP. One tool, versioned schema, no sprawling surface area. |

### 5.3 Invariant

> **If the indexer process dies, the SQLite database vanishes. On restart, it rebuilds from the raw text files in ≤10ms. The filesystem is always the source of truth.**

### 5.4 SQLite Schema

```sql
CREATE TABLE IF NOT EXISTS capabilities (
  id          TEXT PRIMARY KEY,
  kind        TEXT NOT NULL CHECK (kind IN (
                'agent', 'skill', 'plan', 'model',
                'tool', 'function', 'trigger', 'a2ui-component'
              )),
  name        TEXT NOT NULL,
  description TEXT,
  inputs      TEXT,         -- JSON serialized Zod-compatible schema
  outputs     TEXT,         -- JSON serialized Zod-compatible schema
  tags        TEXT,         -- JSON array of "domain:tag" strings
  links       TEXT,         -- JSON array of linked capability IDs
  filepath    TEXT NOT NULL UNIQUE,
  file_hash   TEXT NOT NULL, -- SHA-256 for change detection
  updated_at  INTEGER NOT NULL DEFAULT (unixepoch())
);

CREATE INDEX idx_capabilities_kind ON capabilities(kind);
CREATE INDEX idx_capabilities_tags ON capabilities(tags);

CREATE TABLE IF NOT EXISTS dependencies (
  source_id TEXT NOT NULL REFERENCES capabilities(id),
  target_id TEXT NOT NULL REFERENCES capabilities(id),
  relation  TEXT NOT NULL CHECK (relation IN (
    'requires', 'provides', 'extends', 'chains-to'
  )),
  PRIMARY KEY (source_id, target_id, relation)
);
```

### 5.5 Indexer Flow

```
File event (create/modify/delete)
  │
  ▼
@parcel/watcher callback
  │
  ▼
Read file → compute SHA-256
  │
  ├─ Hash unchanged? → skip
  │
  ▼
Parse YAML frontmatter (gray-matter)
  │
  ▼
Validate against Zod CapabilityCardSchema
  │
  ├─ Invalid? → log warning, skip
  │
  ▼
UPSERT into bun:sqlite
  │
  ▼
Parse `links` field → UPSERT dependencies
  │
  ▼
Emit structured log event
```

### 5.6 `searchfs` MCP Tool Specification

```typescript
// MCP Tool: searchfs
// Registered as a single MCP server: newos-controls

import { z } from "zod";

export const SearchfsInputSchema = z.object({
  intent: z.string().describe("Natural language description of what's needed"),
  kind: z.enum([
    "agent", "skill", "plan", "model",
    "tool", "function", "trigger", "a2ui-component"
  ]).optional().describe("Filter by artifact kind"),
  tags: z.array(z.string()).optional().describe("Filter by tags"),
  input_requires: z.string().optional().describe("Required input type"),
  output_provides: z.string().optional().describe("Required output type"),
  limit: z.number().default(10).describe("Max results to return")
});

export const SearchfsOutputSchema = z.object({
  results: z.array(z.object({
    id: z.string(),
    kind: z.string(),
    name: z.string(),
    description: z.string(),
    inputs: z.record(z.any()).nullable(),
    outputs: z.record(z.any()).nullable(),
    filepath: z.string(),
    relevance_score: z.number().describe("0-1 relevance to intent"),
    tags: z.array(z.string())
  })),
  total_indexed: z.number(),
  query_time_ms: z.number()
});

export type SearchfsInput = z.infer<typeof SearchfsInputSchema>;
export type SearchfsOutput = z.infer<typeof SearchfsOutputSchema>;
```

**Query strategy** (deterministic, no LLM in the hot loop):
1. If `kind` filter provided → `WHERE kind = ?`
2. If `tags` filter provided → `WHERE tags LIKE ?` for each tag
3. If `input_requires` / `output_provides` → JSON path match on inputs/outputs
4. Text match `intent` against `name || ' ' || description` using SQLite FTS5
5. Score and rank results
6. Return top `limit` results

---

## 6. Interfaces with Other Modules

Controls has exactly **4 interfaces** — one with each other module:

| Interface | Direction | Mechanism | Skill |
|---|---|---|---|
| **OpenCode Core** | Core reads Controls | MCP `searchfs` tool | `searchfs-query` |
| **Gateway** | Gateway reads trigger definitions | Filesystem read + `@parcel/watcher` | `trigger-resolve` |
| **Gardener** | Gardener writes new artifacts to Controls | Filesystem write + `jj commit` | `controls-promote` |
| **Store** | Indexer reads Store traces for session context | Filesystem read | `trace-index` |

Each interface is defined as an OpenCode-native `SKILL.md` file below.

---

## 7. OpenCode Configuration

### `opencode.json`

```json
{
  "default_agent": "plan",
  "permission": {
    "edit": "deny",
    "bash": "ask",
    "webfetch": "allow",
    "newos_searchfs": "allow",
    "newos_controls_promote": "ask",
    "newos_trigger_resolve": "allow",
    "newos_trace_index": "allow"
  },
  "providers": {},
  "tools": {
    "mcp": {
      "newos-controls": {
        "command": "bun",
        "args": ["run", "~/newOS/Core/controls-mcp/server.ts"],
        "description": "newOS Controls indexer — searchfs, promote, trigger-resolve, trace-index"
      }
    }
  }
}
```

### Leveraging OpenCode's Native MCP Support

OpenCode supports MCP servers as tool extensions. Instead of building multiple tool endpoints, we expose **one MCP server** (`newos-controls`) that wraps all 4 interfaces:

- `searchfs` — query the capability index
- `controls_promote` — write a new artifact (Gardener interface)
- `trigger_resolve` — resolve a trigger definition to a target agent+skill
- `trace_index` — index a session trace for cross-referencing

This keeps OpenCode's tool surface small and versioned.

---

## 8. Bootstrap Script

```bash
#!/bin/bash
# ~/newOS/bin/controls-bootstrap.sh
# Scaffolds the Controls directory tree and installs the indexer daemon

set -euo pipefail

CONTROLS_ROOT="${HOME}/newOS/Controls"

# 1. Create directory tree
mkdir -p "${CONTROLS_ROOT}"/{agents,models,skills,programs,tools,a2ui,workflows,triggers}

# 2. Create skill subdirectories (OpenCode-native structure)
for skill in searchfs-query controls-promote trigger-resolve trace-index \
             voice-listen voice-commit ui-confirm ui-clarify-form safe-execute; do
  mkdir -p "${CONTROLS_ROOT}/skills/${skill}"
done

# 3. Initialize jj repository (if not already)
cd "${CONTROLS_ROOT}"
if [ ! -d ".jj" ]; then
  jj git init
  jj commit -m "Controls: initial scaffold"
fi

# 4. Install indexer launchd plist
cat > "${HOME}/Library/LaunchAgents/com.newos.controls-indexer.plist" << 'EOF'
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN"
  "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>com.newos.controls-indexer</string>
  <key>ProgramArguments</key>
  <array>
    <string>/usr/local/bin/bun</string>
    <string>run</string>
    <string>~/newOS/Core/controls-mcp/server.ts</string>
  </array>
  <key>KeepAlive</key>
  <true/>
  <key>RunAtLoad</key>
  <true/>
  <key>StandardOutPath</key>
  <string>~/.newos/logs/controls-indexer.out.log</string>
  <key>StandardErrorPath</key>
  <string>~/.newos/logs/controls-indexer.err.log</string>
  <key>EnvironmentVariables</key>
  <dict>
    <key>CONTROLS_ROOT</key>
    <string>~/newOS/Controls</string>
  </dict>
</dict>
</plist>
EOF

echo "Controls module bootstrapped."
echo "Load indexer: launchctl load ~/Library/LaunchAgents/com.newos.controls-indexer.plist"
```

---

## 9. Acceptance Criteria

1. **Directory scaffold**: Running the bootstrap script creates the full Controls tree
2. **Indexer boot**: `bun run server.ts` starts, watches Controls, builds SQLite index in ≤10ms
3. **Hot reload**: Dropping a new `.SKILL.md` file into `Controls/skills/` makes it discoverable via `searchfs` within 100ms, with zero restart
4. **Crash recovery**: Killing the indexer process → `launchd` restarts it → SQLite rebuilds from files → all capabilities re-indexed automatically
5. **Validation**: A malformed frontmatter file is logged as a warning but does not crash the indexer or corrupt the index
6. **MCP integration**: OpenCode can call `searchfs` via MCP and receive ranked `CapabilityCard[]` results
7. **Version control**: All Controls modifications are trackable via `jj log`

---

## 10. Addendum: FTS5 Full-Text Search

Add SQLite FTS5 virtual table for BM25-ranked keyword search (handles stemming and tokenization automatically):

```sql
CREATE VIRTUAL TABLE capabilities_fts USING fts5(
  name, description,
  content=capabilities,
  content_rowid=rowid
);

-- Sync triggers
CREATE TRIGGER capabilities_ai AFTER INSERT ON capabilities BEGIN
  INSERT INTO capabilities_fts(rowid, name, description)
  VALUES (new.rowid, new.name, new.description);
END;

CREATE TRIGGER capabilities_ad AFTER DELETE ON capabilities BEGIN
  INSERT INTO capabilities_fts(capabilities_fts, rowid, name, description)
  VALUES ('delete', old.rowid, old.name, old.description);
END;

CREATE TRIGGER capabilities_au AFTER UPDATE ON capabilities BEGIN
  INSERT INTO capabilities_fts(capabilities_fts, rowid, name, description)
  VALUES ('delete', old.rowid, old.name, old.description);
  INSERT INTO capabilities_fts(rowid, name, description)
  VALUES (new.rowid, new.name, new.description);
END;
```

### `searchfs` Scoring Formula

```
score = (keyword_match × 0.4) + (tag_match × 0.2) + (rlm_score × 0.3) + (recency × 0.1)
```

> [!NOTE]
> For v1, implement keyword match + tag match only (<50ms). Add `rlm_score` in v1.1 after Gardener produces valence data.

---

## 11. Addendum: Watcher Tuning

- **50ms debounce** on `@parcel/watcher` callback — coalesces rapid file changes (e.g., `jj commit` touching multiple files) into a single index pass
- **60s periodic full re-scan** as safety net in case FSEvents misses events (extremely rare but provides defense-in-depth)
- **WAL mode** on in-memory SQLite — `db.exec("PRAGMA journal_mode = WAL")` — allows concurrent reads during writes (no lock contention between `searchfs` queries and indexer updates)
- **Ignore patterns**: `["**/.DS_Store", "**/node_modules/**", "**/.jj/**"]`

---

## 12. Addendum: Naming Conventions

| Type | File Pattern | Example |
|------|-------------|---------|
| Agent | `<name>.agent.md` | `default-plan.agent.md` |
| Skill | `<name>/SKILL.md` | `voice-listen/SKILL.md` |
| Model | `<name>.model.md` | `claude-sonnet.model.md` |
| Tool | `<name>.tool.md` | `filesystem-read.tool.md` |
| A2UI Component | `<name>.component.json` | `media-gallery.component.json` |
| Workflow | `<name>.plan.md` | `deploy-project.plan.md` |
| Trigger | `<name>.trigger.yaml` | `morning-briefing.trigger.yaml` |

---

## 13. Addendum: `newos` CLI Tool

Convenience commands for Controls management:

```bash
newos add skill voice-listen      # Scaffold a new SKILL.md with frontmatter
newos add tool image-edit         # Scaffold a new .tool.md
newos add trigger morning-brief   # Scaffold a new .trigger.yaml
newos list skills                 # List all skills with id, name, description
newos validate                    # Validate all Controls files against Zod schemas
newos gardener pause              # Stop Gardener promotions
newos gardener review             # Show pending artifacts in staging
```

---

## 14. Addendum: Phased Implementation

1. **v1 (Demo):** Deterministic keyword + tag scorer via FTS5, <50ms. No LLM in the search path.
2. **v1.1:** Add `rlm_score` integration after Gardener produces valence data.
3. **v1.2:** LLM Navigator (Qwen 1.5B) as opt-in deep search for complex/ambiguous intents.
4. **v2:** MCTS exploration when Controls exceeds 500 artifacts.

> [!WARNING]
> LLM Navigator takes ~10s (card pass + deep pass). Use deterministic FTS5 scorer for v1 — it completes in <50ms and is sufficient for <100 artifacts.
