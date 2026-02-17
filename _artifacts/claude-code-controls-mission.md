# Claude Code Mission: Build the Controls Module

## Objective
Build the **entire Controls module** for newOS — the Cognitive Control Plane. This includes:
1. The filesystem artifact layer (`~/newOS/Controls/`)
2. The Cognitive LSP indexer daemon (`~/newOS/Core/controls-mcp/`)
3. All artifact files (agents, models, skills, tools, A2UI components, triggers)
4. The bootstrap script
5. The `launchd` plist for daemon supervision
6. Verification that everything works end-to-end

**Do NOT stop until every acceptance criterion passes.**

---

## System Context

- **OS**: macOS
- **Runtime**: Bun 1.3.3 (at `~/.bun/bin/bun`)
- **VCS**: Jujutsu (jj) 0.38.0 (at `/opt/homebrew/bin/jj`)
- **Workspace**: `~/newOS/` already exists with `.jj` repo init, PRIVATE/PUBLIC/SHARED/SYSTEM dirs
- **`~/newOS/Controls/` does NOT exist yet** — you must create it
- **`~/newOS/Core/` does NOT exist yet** — you must create it
- **Existing artifacts in repo**: `_artifacts/skills/` has draft SKILL.md files for `searchfs-query`, `controls-promote`, `trigger-resolve`, `trace-index` — use these as reference but write the final versions into `~/newOS/Controls/skills/`

---

## Phase 1: Bootstrap & Directory Scaffold

### 1.1 Create the Controls directory tree

```
~/newOS/Controls/
├── agents/
├── models/
├── skills/
│   ├── searchfs-query/
│   ├── controls-promote/
│   ├── trigger-resolve/
│   ├── trace-index/
│   ├── voice-listen/
│   ├── voice-commit/
│   ├── ui-confirm/
│   ├── ui-clarify-form/
│   └── safe-execute/
├── programs/
├── tools/
├── a2ui/
├── workflows/
└── triggers/
```

### 1.2 Create the Core directory for the MCP server

```
~/newOS/Core/
└── controls-mcp/
    ├── package.json
    ├── tsconfig.json
    ├── server.ts          # Main MCP server entry point
    ├── indexer.ts          # File watcher + frontmatter parser + SQLite indexer
    ├── schemas.ts          # All Zod schemas (CapabilityCard, SearchfsInput/Output, etc.)
    ├── query.ts            # searchfs query engine (FTS5, tag matching, scoring)
    └── tools/
        ├── searchfs.ts         # searchfs MCP tool handler
        ├── controls-promote.ts # controls_promote MCP tool handler
        ├── trigger-resolve.ts  # trigger_resolve MCP tool handler
        └── trace-index.ts      # trace_index MCP tool handler
```

### 1.3 Create the bootstrap script

Write `~/newOS/bin/controls-bootstrap.sh` that:
1. Creates the full Controls directory tree
2. Creates skill subdirectories
3. Initializes jj repo in Controls if not already done (NOTE: `~/newOS/` already has jj — Controls can be a subdirectory under the same repo, do NOT init a new jj inside Controls — just use the parent's jj)
4. Creates the `launchd` plist at `~/Library/LaunchAgents/com.newos.controls-indexer.plist`
5. Creates log directory at `~/.newos/logs/`

### 1.4 Create the launchd plist

The plist must point to the correct bun path (`~/.bun/bin/bun`) and the server entry at `~/newOS/Core/controls-mcp/server.ts`. Use `KeepAlive: true` and `RunAtLoad: true`.

> **IMPORTANT**: In launchd plists, `~` is NOT expanded. Use the full expanded path with `/Users/sofianedelloue/`.

---

## Phase 2: Artifact Files

### 2.1 Agent Artifacts

Create `~/newOS/Controls/agents/default-plan.agent.md`:

```yaml
---
id: default-plan
kind: agent
name: Default Planning Agent
description: Conservative planning agent that builds EffectDAGs from user intents. Uses frontier model for reasoning and Navigator for capability discovery.
version: 1.0.0
tags: [domain:core, role:planner]
model_ref: claude-sonnet
allowed_tools: [searchfs, filesystem-read]
allowed_paths: ["~/newOS/Controls", "~/newOS/Store"]
default_skills: [searchfs-query, safe-execute]
system_prompt: |
  You are the newOS planning agent. Your role is to:
  1. Receive a user intent from the Gateway
  2. Query Controls via searchfs to discover available capabilities
  3. Synthesize an EffectDAG that achieves the intent
  4. Hand off to the Committer for execution
  
  You have NO disk write access. You are a pure planning function.
  Always reference capabilities by their stable IDs.
---

# Default Planning Agent

The default conservative planner. Reads Controls via `searchfs-query`, builds an EffectDAG, and hands off to the Committer. Uses exactly two LLM inferences: one to plan, one to synthesize the output.
```

### 2.2 Model Artifacts

Create two model cards:

**`~/newOS/Controls/models/claude-sonnet.model.md`**:
```yaml
---
id: claude-sonnet
kind: model
name: Claude Sonnet (Frontier)
description: Anthropic frontier model for complex planning and synthesis. Used by the Planner agent for EffectDAG generation.
version: 1.0.0
tags: [domain:core, tier:frontier]
provider: anthropic
latency_tier: medium
cost_tier: expensive
strengths: [complex-reasoning, code-generation, multi-step-planning, synthesis]
constraints: [rate-limited, requires-api-key, no-local-execution]
when_to_use: Use for initial planning (EffectDAG synthesis) and final output synthesis. Exactly two inferences per session.
---

# Claude Sonnet

Anthropic's frontier model. Reserved for the Planner's two-inference strategy:
1. **Plan inference**: Receives intent + capability graph → outputs EffectDAG
2. **Synthesis inference**: Receives execution results → outputs final user-facing summary
```

**`~/newOS/Controls/models/qwen-1.5b.model.md`**:
```yaml
---
id: qwen-1.5b
kind: model
name: Qwen 1.5B (Navigator)
description: Small local model for fast tree-based traversal of Controls. Scores capability paths via MCTS with ralph-rlm plugin.
version: 1.0.0
tags: [domain:core, tier:navigator]
provider: local
latency_tier: fast
cost_tier: free
strengths: [fast-inference, local-execution, tree-search, capability-scoring]
constraints: [limited-context, no-complex-reasoning, requires-local-gpu]
when_to_use: Use for Navigator bounded traversal — card pass scoring, path ranking, and capability shortlisting. Never for planning or synthesis.
---

# Qwen 1.5B Navigator

Local small model optimized for speed. Partners with `ralph-rlm` plugin for Monte Carlo Tree Search over the Controls capability graph. Runs on local GPU/CPU.
```

### 2.3 Skill Artifacts

Copy and adapt the 4 existing SKILL.md drafts from `_artifacts/skills/` into `~/newOS/Controls/skills/`. Also create the remaining 5 skills:

**Skills to create** (use the existing drafts as templates for style):
- `~/newOS/Controls/skills/searchfs-query/SKILL.md` — from `_artifacts/skills/searchfs-query/SKILL.md`
- `~/newOS/Controls/skills/controls-promote/SKILL.md` — from `_artifacts/skills/controls-promote/SKILL.md`
- `~/newOS/Controls/skills/trigger-resolve/SKILL.md` — from `_artifacts/skills/trigger-resolve/SKILL.md`
- `~/newOS/Controls/skills/trace-index/SKILL.md` — from `_artifacts/skills/trace-index/SKILL.md`
- `~/newOS/Controls/skills/voice-listen/SKILL.md` — **NEW**: Skill for initiating voice capture via the ASR daemon
- `~/newOS/Controls/skills/voice-commit/SKILL.md` — **NEW**: Skill for committing confirmed voice transcriptions as intents
- `~/newOS/Controls/skills/ui-confirm/SKILL.md` — **NEW**: Skill for showing approval/rejection surfaces to the user
- `~/newOS/Controls/skills/ui-clarify-form/SKILL.md` — **NEW**: Skill for showing dynamic forms to gather missing parameters
- `~/newOS/Controls/skills/safe-execute/SKILL.md` — **NEW**: Skill for executing tool actions with permission checking

Each SKILL.md must follow OpenCode's naming convention:
- YAML frontmatter with at minimum `name` and `description`
- Tags, inputs, outputs in frontmatter
- Body with Purpose, When To Use, Example Usage, MCP Tool Binding, Trace Events Emitted

### 2.4 Tool Artifacts

Create `~/newOS/Controls/tools/filesystem-read.tool.md`:
```yaml
---
id: filesystem-read
kind: tool
name: Filesystem Read
description: Read files from the local filesystem filtered by type, date, and path. Returns metadata and optional thumbnails for media files.
version: 1.0.0
tags: [domain:core, capability:read]
type: local
side_effects: [read]
auth_required: false
safe_mode: Returns file metadata only, no content reading
command: "bun run ~/newOS/Core/tools/filesystem-read.ts"
inputs:
  paths: string[]
  types: string[]
  sort: string
  limit: number
outputs:
  files: FileMetadata[]
  total_found: number
---

# Filesystem Read

Reads files from specified paths on the local filesystem. Supports filtering by MIME type, sorting by date/size/name, and returning thumbnails for media files.

## Supported Types
- `image/*` — JPEG, PNG, HEIC, WebP
- `video/*` — MP4, MOV, AVI
- `audio/*` — MP3, WAV, FLAC, AAC
- `text/*` — Markdown, plain text, code files

## Safety
This tool is **read-only**. It never modifies, moves, or deletes files. Permission level: `allow`.
```

### 2.5 A2UI Component Definitions

Create JSON files in `~/newOS/Controls/a2ui/`:

**`media-gallery.json`**:
```json
{
  "id": "media-gallery",
  "kind": "a2ui-component",
  "name": "Media Gallery",
  "description": "Responsive grid display for photos, videos, and audio files",
  "version": "1.0.0",
  "tags": ["domain:media", "ui:display"],
  "props": {
    "items": {
      "type": "array",
      "items": {
        "type": "object",
        "properties": {
          "url": { "type": "string" },
          "type": { "type": "string", "enum": ["image", "video", "audio"] },
          "thumbnail": { "type": "string" },
          "title": { "type": "string" },
          "date": { "type": "string", "format": "date-time" },
          "size": { "type": "number" }
        },
        "required": ["url", "type"]
      }
    },
    "layout": { "type": "string", "enum": ["grid", "list", "masonry"], "default": "grid" },
    "columns": { "type": "number", "default": 3 },
    "showMetadata": { "type": "boolean", "default": true }
  },
  "events": ["item-click", "item-select", "layout-change"]
}
```

**`voice-indicator.json`**:
```json
{
  "id": "voice-indicator",
  "kind": "a2ui-component",
  "name": "Voice Indicator",
  "description": "Listening indicator with live transcript display and voice glow effect",
  "version": "1.0.0",
  "tags": ["domain:voice", "ui:input"],
  "props": {
    "state": { "type": "string", "enum": ["idle", "listening", "processing", "error"] },
    "transcript": { "type": "string", "default": "" },
    "partials": { "type": "string", "default": "" },
    "confidence": { "type": "number", "minimum": 0, "maximum": 1 }
  },
  "events": ["listening-start", "listening-stop", "transcript-confirmed"]
}
```

**`confirm-dialog.json`**:
```json
{
  "id": "confirm-dialog",
  "kind": "a2ui-component",
  "name": "Confirm Dialog",
  "description": "Approval/rejection surface for commit operations. Shows action summary with approve/reject buttons.",
  "version": "1.0.0",
  "tags": ["domain:core", "ui:interaction"],
  "props": {
    "title": { "type": "string" },
    "description": { "type": "string" },
    "actions": {
      "type": "array",
      "items": {
        "type": "object",
        "properties": {
          "label": { "type": "string" },
          "action": { "type": "string", "enum": ["approve", "reject", "modify"] },
          "variant": { "type": "string", "enum": ["primary", "secondary", "danger"] }
        }
      }
    },
    "details": { "type": "object", "description": "Additional context to display" }
  },
  "events": ["action-selected"]
}
```

**`diff-viewer.json`**:
```json
{
  "id": "diff-viewer",
  "kind": "a2ui-component",
  "name": "Diff Viewer",
  "description": "Code and file diff visualization with syntax highlighting",
  "version": "1.0.0",
  "tags": ["domain:engineering", "ui:display"],
  "props": {
    "before": { "type": "string" },
    "after": { "type": "string" },
    "language": { "type": "string", "default": "text" },
    "mode": { "type": "string", "enum": ["unified", "split"], "default": "unified" },
    "filepath": { "type": "string" }
  },
  "events": ["line-click"]
}
```

**`timeline.json`**:
```json
{
  "id": "timeline",
  "kind": "a2ui-component",
  "name": "Timeline",
  "description": "Trace event timeline showing execution steps in chronological order",
  "version": "1.0.0",
  "tags": ["domain:core", "ui:display"],
  "props": {
    "events": {
      "type": "array",
      "items": {
        "type": "object",
        "properties": {
          "timestamp": { "type": "string", "format": "date-time" },
          "type": { "type": "string" },
          "label": { "type": "string" },
          "detail": { "type": "string" },
          "status": { "type": "string", "enum": ["pending", "running", "completed", "failed"] }
        }
      }
    },
    "orientation": { "type": "string", "enum": ["horizontal", "vertical"], "default": "vertical" }
  },
  "events": ["event-click", "event-expand"]
}
```

**`clarify-form.json`**:
```json
{
  "id": "clarify-form",
  "kind": "a2ui-component",
  "name": "Clarify Form",
  "description": "Dynamic form for collecting missing parameters from the user when intent is ambiguous",
  "version": "1.0.0",
  "tags": ["domain:core", "ui:input"],
  "props": {
    "title": { "type": "string" },
    "fields": {
      "type": "array",
      "items": {
        "type": "object",
        "properties": {
          "name": { "type": "string" },
          "label": { "type": "string" },
          "type": { "type": "string", "enum": ["text", "select", "multiselect", "number", "toggle"] },
          "options": { "type": "array", "items": { "type": "string" } },
          "required": { "type": "boolean", "default": false },
          "default": {}
        }
      }
    }
  },
  "events": ["form-submit", "form-cancel"]
}
```

---

## Phase 3: Cognitive LSP — The MCP Server

This is the most important deliverable. Build the Bun-based MCP server at `~/newOS/Core/controls-mcp/`.

### 3.1 `package.json`

```json
{
  "name": "newos-controls-mcp",
  "version": "1.0.0",
  "type": "module",
  "scripts": {
    "start": "bun run server.ts",
    "test": "bun test"
  },
  "dependencies": {
    "@anthropic-ai/sdk": "^0.39.0",
    "@modelcontextprotocol/sdk": "^1.0.0",
    "@parcel/watcher": "^2.5.0",
    "gray-matter": "^4.0.3",
    "zod": "^3.24.0"
  }
}
```

Run `bun install` after creating.

### 3.2 `schemas.ts`

Define all Zod schemas from the PRD:
- `CapabilityCardSchema` — Universal pointer contract
- `SearchfsInputSchema` / `SearchfsOutputSchema`
- `ControlsPromoteInputSchema` / `ControlsPromoteOutputSchema`
- `TriggerResolveInputSchema` / `TriggerResolveOutputSchema`
- `TraceIndexInputSchema` / `TraceIndexOutputSchema`

### 3.3 `indexer.ts`

The core indexer that:
1. On startup, walks `~/newOS/Controls/` recursively, reads every file with frontmatter
2. Parses frontmatter via `gray-matter`
3. Validates against Zod `CapabilityCardSchema`
4. Computes SHA-256 hash of each file
5. UPSERTs into `bun:sqlite` in-memory database
6. Sets up `@parcel/watcher` to watch for changes, applying the same parse→validate→upsert flow
7. Handles file deletion events by removing from the index
8. Logs all events as structured JSON to stderr

**SQLite Schema** (exact from PRD):
```sql
CREATE TABLE IF NOT EXISTS capabilities (
  id          TEXT PRIMARY KEY,
  kind        TEXT NOT NULL CHECK (kind IN (
                'agent', 'skill', 'plan', 'model',
                'tool', 'function', 'trigger', 'a2ui-component'
              )),
  name        TEXT NOT NULL,
  description TEXT,
  inputs      TEXT,
  outputs     TEXT,
  tags        TEXT,
  links       TEXT,
  filepath    TEXT NOT NULL UNIQUE,
  file_hash   TEXT NOT NULL,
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

CREATE TABLE IF NOT EXISTS capability_scores (
  capability_id TEXT PRIMARY KEY REFERENCES capabilities(id),
  success_count INTEGER DEFAULT 0,
  failure_count INTEGER DEFAULT 0,
  cumulative_score REAL DEFAULT 0.0,
  last_used_at INTEGER,
  last_session_hash TEXT
);
```

Also create an **FTS5 virtual table** for full-text search:
```sql
CREATE VIRTUAL TABLE IF NOT EXISTS capabilities_fts USING fts5(
  id, name, description, tags,
  content='capabilities',
  content_rowid='rowid'
);
```

Make sure FTS5 triggers are set up to keep the FTS index in sync with INSERTs/UPDATEs/DELETEs.

### 3.4 `query.ts`

The query engine for `searchfs`. Implements the deterministic query strategy:
1. Apply `kind` filter if provided
2. Apply `tags` filter if provided (JSON `LIKE` match)
3. Apply `input_requires` / `output_provides` JSON path match
4. Full-text search `intent` against FTS5 `name || description`
5. Score results: combine FTS5 rank + capability_scores.cumulative_score
6. Sort by combined score, return top `limit` results
7. Include `query_time_ms` measurement

### 3.5 `server.ts`

The MCP server entry point. Uses `@modelcontextprotocol/sdk` to register 4 tools:
- `searchfs` — calls query engine
- `controls_promote` — writes artifact file, runs `jj commit`
- `trigger_resolve` — matches events against trigger definitions
- `trace_index` — indexes session traces, updates capability scores

The server must:
1. Initialize the indexer (which creates SQLite + does initial scan + starts watcher)
2. Register all 4 MCP tools with their Zod schemas
3. Start the MCP stdio transport
4. Log startup info to stderr

### 3.6 Tool Handlers

**`tools/searchfs.ts`**: Wraps `query.ts`, validates input/output with Zod schemas.

**`tools/controls-promote.ts`**:
1. Validate artifact content against CapabilityCardSchema
2. Determine target path from `artifact_kind` (e.g., `skill` → `Controls/skills/<name>/`)
3. Write file to Controls
4. Run `jj commit -m "Gardener: promote <id>"` inside `~/newOS/`
5. Return artifact ID, filepath, commit hash
6. The watcher will pick up the new file automatically

**`tools/trigger-resolve.ts`**:
1. Query capabilities table for `kind = 'trigger'`
2. Match `event_payload` against each trigger's `match` field based on `source` type
3. Return matched trigger with target agent, skill, and policy

**`tools/trace-index.ts`**:
1. Validate session data
2. For each capability used, UPSERT into `capability_scores`
3. Adjust scores based on valence (+0.1 for success, -0.05 for failure)
4. Return which capabilities were updated

---

## Phase 4: OpenCode Configuration

Create `~/newOS/opencode.json`:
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
        "command": "/Users/sofianedelloue/.bun/bin/bun",
        "args": ["run", "/Users/sofianedelloue/newOS/Core/controls-mcp/server.ts"],
        "description": "newOS Controls indexer — searchfs, promote, trigger-resolve, trace-index"
      }
    }
  }
}
```

---

## Phase 5: Verification

Run these checks and fix any failures before declaring done:

### 5.1 Bootstrap script runs cleanly
```bash
chmod +x ~/newOS/bin/controls-bootstrap.sh
bash ~/newOS/bin/controls-bootstrap.sh
```
Verify all directories exist.

### 5.2 Dependencies install
```bash
cd ~/newOS/Core/controls-mcp && bun install
```

### 5.3 Indexer boots and builds index
```bash
cd ~/newOS/Core/controls-mcp && bun run server.ts
```
Should start without errors, log the number of indexed capabilities, and complete initial scan in ≤10ms. Press Ctrl-C after verifying output.

### 5.4 Hot reload test
While the server is running:
1. Create a new test artifact file in Controls
2. Verify the watcher picks it up and indexes it (check logs)
3. Delete the file and verify removal from index

### 5.5 Validation test
Drop a malformed file (bad frontmatter) into Controls. Verify:
- Warning is logged
- Indexer does NOT crash
- Index is NOT corrupted

### 5.6 MCP tool smoke test
Write a quick Bun test that:
1. Imports the indexer and query modules directly
2. Runs a `searchfs` query
3. Asserts results contain expected capabilities

### 5.7 jj integration
```bash
cd ~/newOS && jj log --limit 5
```
Verify Controls files are tracked.

### 5.8 File count verification
Verify that ALL of these files exist:
- 1 agent file
- 2 model files
- 9 SKILL.md files (one per skill directory)
- 1 tool file
- 6 A2UI JSON files
- opencode.json
- bootstrap script
- launchd plist
- All TypeScript source files in Core/controls-mcp/

---

## CRITICAL RULES

1. **Use Bun, not Node.** All `bun:sqlite`, `Bun.spawn()`, `Bun.file()`, etc.
2. **Use `@parcel/watcher`** for file watching — NOT `fs.watch` or chokidar
3. **The MCP server uses stdio transport** — it reads from stdin, writes to stdout. Logs go to stderr.
4. **All paths must use the expanded home dir** `/Users/sofianedelloue/` in the launchd plist (launchd does not expand `~`)
5. **gray-matter** for YAML frontmatter parsing
6. **Zod** for all validation
7. **SHA-256** for file change detection (use `Bun.CryptoHasher`)
8. **FTS5** for full-text search in SQLite
9. **Do NOT use `cd` commands** — always use absolute paths or cwd parameter
10. **After creating all files, run `bun install` and actually start the server to verify it works**
11. **Fix all errors** — if the server fails to start, debug and fix until it works
12. **Commit with jj** — after everything works, run `jj commit` in `~/newOS/` to snapshot the state

---

## Definition of Done

All 7 acceptance criteria from the PRD must pass:

1. ✅ **Directory scaffold**: Full Controls tree exists
2. ✅ **Indexer boot**: `bun run server.ts` starts, watches Controls, builds SQLite index in ≤10ms
3. ✅ **Hot reload**: New file in Controls is discoverable via searchfs within 100ms, zero restart
4. ✅ **Crash recovery**: Killing indexer → restart rebuilds from files → all re-indexed
5. ✅ **Validation**: Malformed frontmatter logged as warning, no crash, no corruption
6. ✅ **MCP integration**: searchfs returns ranked CapabilityCard[] results
7. ✅ **Version control**: All modifications trackable via `jj log`
