# newOS — Product Requirements Document

**Author:** Newfoundation AI Research Lab — CTO & Lead Engineer
**Version:** 1.0
**Date:** 2026-02-16

---

## 1. Executive Summary

newOS is a **general-purpose agentic operating system** that transforms a local macOS machine into an autonomous cognitive workspace. It uses **OpenCode.ai** as the headless cognitive kernel, exposes a **web UI** for interaction, and accepts **voice input** via Meta's Omnilingual ASR. Outputs are rendered through **A2UI** (Adaptive Agentic UI) React components.

### Design Principles
1. **Filesystem is the only API** — zero persistent databases; all state is version-controlled plain text
2. **Unidirectional data flow** — no module both "thinks" and "does"
3. **Local-first** — all processing on macOS; Darwin-native supervision via `launchd`
4. **Progressive capability expansion** — standardized artifacts in Controls guide the agent's cognition; only Controls evolve

### First Demo Target
> A **voice prompt** triggers the agent, which reads data from the local filesystem (photos, videos, audio files), and renders them via A2UI components in a web UI.

---

## 2. Module Overview

The system is composed of **6 modules** organized into **3 architectural layers**:

```
┌─────────────────────────────────────────────────────────────────┐
│                         CORE (Immutable)                       │
│  ┌──────────┐  ┌──────────────────┐  ┌───────────────────────┐ │
│  │ Module 1 │  │    Module 2      │  │      Module 3         │ │
│  │ Gateway  │  │  OpenCode Kernel │  │    A2UI Renderer      │ │
│  │ & Queue  │  │  (Planner)       │  │    (Web UI)           │ │
│  └──────────┘  └──────────────────┘  └───────────────────────┘ │
└─────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────┐
│                    CONTROLS (Evolving)                          │
│  ┌──────────────────────────────────────────────────────────┐   │
│  │ Module 4: Cognitive Control Plane                        │   │
│  │ Agents │ Models │ Skills │ Programs │ Tools │ A2UI Comps │   │
│  └──────────────────────────────────────────────────────────┘   │
│  ┌──────────────┐  ┌──────────────┐                            │
│  │ Module 5     │  │ Module 6     │                            │
│  │ Navigator    │  │ Gardener     │                            │
│  └──────────────┘  └──────────────┘                            │
└─────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────┐
│                       STORE (Append-only)                      │
│  Downloads/ │ Domain / Goal / Project / Space / session-<uuid> │
└─────────────────────────────────────────────────────────────────┘
```

---

## 3. Module Specifications

---

### Module 1: Gateway & Queueing

**Layer:** Core (immutable)
**Role:** Ingress, normalization, queueing, and dispatch. Translates physical inputs (voice, text, triggers, services) into typed job envelopes and routes them to the OpenCode kernel.

#### 3.1.1 Subcomponents

| Subcomponent | Role | Technology |
|---|---|---|
| **Omnilingual ASR Daemon (`asrd`)** | Captures microphone audio, streams partials, produces final transcription | Meta SeamlessM4T / Whisper, `launchd`-supervised, bound to `~/.newos/run/asr.sock` |
| **Text Prompt Ingress** | Accepts typed text from the Web UI | WebSocket → gateway |
| **Trigger Daemon (`triggerd`)** | Parses cron/fswatch trigger files, emits autonomous intents via `launchd` Calendar intervals | `@parcel/watcher` (C++ FSEvents), `launchd` |
| **Service Webhook Ingress** | Minimal HTTP listener for external events | Bun HTTP server |
| **Canonicalizer** | Deterministic vocabulary preference — maps raw transcripts to canonical project terms using Space-local `vocab/` files | Library/micro-daemon, no LLM |
| **Queue State Machine** | Durable filesystem spool: `ready/` → `running/` → `done/`/`dead/` | Atomic rename on filesystem; optional SQLite-WAL upgrade |

#### 3.1.2 Input Contract (JobEnvelope)

```typescript
import { z } from "zod";

export const JobEnvelopeSchema = z.object({
  id: z.string().uuid(),
  source: z.enum(["OMNILINGUAL_ASR", "TEXT_PROMPT", "TRIGGER", "SERVICE"]),
  intent: z.string().describe("The canonicalized request"),
  context: z.object({
    domain: z.string(),     // e.g., '04_engineering'
    goal: z.string(),
    project: z.string(),
    space: z.string(),      // pwd context
  }),
  timestamp: z.number()
});
export type JobEnvelope = z.infer<typeof JobEnvelopeSchema>;
```

#### 3.1.3 Output
- Writes `JobEnvelope` JSON to `~/.newos/queue/ready/<job_id>.json`
- Worker claims by atomic rename to `running/`

#### 3.1.4 ASR-Specific Flow (Voice Demo)
1. User triggers listening (hotkey/command)
2. `uird` shows "Listening" surface instantly (no LLM)
3. `asrd` emits partials over `asr.sock`; `uird` patches transcript live
4. Canonicalizer runs on partials for display
5. On `speech_end` or stability threshold → canonical text + candidates
6. If ambiguous → `uird` shows chips (candidate intents) + confirm button
7. User confirms → `JobEnvelope` is created and enqueued

#### 3.1.5 Native Technology Leverage
- **`launchd`**: All daemons supervised via `.plist` files in `~/Library/LaunchAgents/` with `KeepAlive` and log routing to `~/.newos/logs/`
- **Unix Domain Sockets**: Zero-network-stack IPC via `.sock` files — 1000× faster than localhost HTTP
- **`@parcel/watcher`**: Kernel-level C++ FSEvents — no polling, no dropped events
- **Filesystem queue**: Atomic renames for job state transitions — inspectable, diffable, no external dependency

#### 3.1.6 Reliability
- Health endpoint: each daemon responds to `ping` on its socket
- Structured logs: JSONL per daemon in `~/.newos/logs/<daemon>.jsonl`
- Crash recovery: `launchd` restarts within milliseconds

---

### Module 2: OpenCode Kernel (Pure Reducer / Planner)

**Layer:** Core (immutable)
**Role:** The LLM reasoning engine. Acts as a **pure function** — receives an intent + capabilities graph, outputs an `EffectDAG`. Has **no disk write access**.

#### 3.2.1 Architecture
OpenCode.ai is the headless cognitive kernel running as a server exposing an OpenAPI SDK. The system uses OpenCode's native:
- **Agents** — configurable persona + tools + model; primary agents + subagents
- **Skills** — `SKILL.md` files with YAML frontmatter; filesystem-discoverable
- **Tools/MCP** — built-in tool system with MCP server compatibility
- **Permissions** — `allow/ask/deny` per action type
- **Plugins** — event hooks and lifecycle customization

#### 3.2.2 Dual-Model Strategy

| Role | Model | Purpose |
|---|---|---|
| **Navigator** | Qwen 1.5B + `ralph-rlm` plugin | Fast tree-based traversal of Controls/ via SQLite LSP. Uses Monte Carlo Tree Search (MCTS) to score capability paths. |
| **Planner** | Frontier model (e.g., Claude 3.5 Sonnet) | Exactly **one inference at start** (plan + build EffectDAG) and **one at end** (synthesize output). |

#### 3.2.3 Input
```
JobEnvelope + Capability Graph Context (from Module 5 / Cognitive LSP)
```

#### 3.2.4 Output Contract (EffectDAG)

```typescript
export const EffectDAGSchema = z.object({
  plan_id: z.string().uuid(),
  synthesis_summary: z.string(),
  steps: z.array(z.object({
    step_id: z.string(),
    capability_id: z.string().describe("References a CapabilityCard ID"),
    action: z.enum(["EXECUTE_TOOL", "WRITE_FILE", "RENDER_UI", "DELEGATE_AGENT"]),
    payload: z.record(z.any()),
    depends_on: z.array(z.string()).describe("step_ids that must complete first"),
    requires_approval: z.boolean()
  }))
});
export type EffectDAG = z.infer<typeof EffectDAGSchema>;
```

#### 3.2.5 Committer (Tool Gateway & Event Ledger)
The Committer is the **single chokepoint** for all side-effects:
1. Receives `EffectDAG` from Planner
2. Evaluates permissions (`allow/ask/deny`)
3. If `ask` → pushes A2UI approval surface to `uird`, pauses
4. If approved → executes, writes files, runs `jj commit`
5. Appends trace to `Store/<space>/traces/trace.jsonl`
6. Synchronously updates the Cognitive LSP (Module 5)

#### 3.2.6 Native Technology Leverage
- **OpenCode SDK**: Headless invocation via Node SDK; session management, tool-calling, multi-agent runtime all native
- **Jujutsu (`jj`)**: Every mutation wrapped in atomic `jj commit` — instant cryptographic undo
- **MCP (Model Context Protocol)**: Standardized sandboxed tool execution; single `newos-mcp` server wraps all daemons

#### 3.2.7 Configuration Defaults
```json
{
  "default_agent": "plan",
  "permission": {
    "edit": "deny",
    "bash": "ask",
    "webfetch": "allow",
    "newos_*": "allow"
  }
}
```

---

### Module 3: A2UI Renderer (Web UI)

**Layer:** Core (immutable)
**Role:** Maintains interactive UI "surfaces" keyed by `surfaceId`; applies JSON patches; forwards user interaction events back to the Gateway.

#### 3.3.1 Architecture
- **UI Daemon (`uird`)**: React-based web application served locally
- Accepts RFC 6902 JSON patches over `~/.newos/run/ui.sock`
- Renders A2UI components dynamically: forms, diff viewers, confirmation chips, media galleries, kanban boards
- Captures user clicks/submissions and sends `UI_EVENT` messages back

#### 3.3.2 UI Patch Contract (Inbound to `uird`)

```typescript
export const UIPatchSchema = z.object({
  type: z.literal("UI_PATCH"),
  surface_id: z.string(),
  patch: z.array(z.object({
    op: z.enum(["add", "replace", "remove", "test"]),
    path: z.string(),
    value: z.any().optional()  // A2UI Component JSON definition
  })),
  interactive: z.boolean().describe("If true, requires user input before Committer continues")
});
export type UIPatch = z.infer<typeof UIPatchSchema>;
```

#### 3.3.3 UI Event Contract (Outbound from `uird`)

```typescript
export const UIEventSchema = z.object({
  type: z.literal("UI_EVENT"),
  surface_id: z.string(),
  action: z.enum(["APPROVE_COMMIT", "REJECT", "FORM_SUBMIT"]),
  payload: z.record(z.any()).optional()
});
export type UIEvent = z.infer<typeof UIEventSchema>;
```

#### 3.3.4 Voice Interface Integration
- **Listening indicator**: Real-time "voice glow" effect during ASR input
- **Live transcript**: Streamed ASR partials patched into the UI in real-time
- **Confirmation**: After canonicalization, shows confirm/disambiguate chips
- **TTS playback**: Agent responses synthesized via Qwen3-TTS and played back

#### 3.3.5 A2UI Component Catalogue (Controls-defined)
The component catalogue lives in `~/newOS/Controls/a2ui/` as JSON-patch surface definitions. Initial components:

| Component | Purpose |
|---|---|
| `voice-listen` | Listening indicator + transcript display |
| `ui-confirm` | Approval/rejection surface for commits |
| `ui-clarify-form` | Dynamic form for missing parameters |
| `media-gallery` | Grid display for photos/videos/audio from filesystem |
| `diff-viewer` | Code/file diff visualization |
| `timeline` | Trace event timeline |

#### 3.3.6 Native Technology Leverage
- **React**: Dynamic rendering via JSON-patch surfaces
- **WebSocket/Unix Socket bridge**: Zero-latency communication between daemon and browser
- **RFC 6902 JSON Patch**: Standard for incremental UI updates

---

### Module 4: Cognitive Control Plane

**Layer:** Controls (evolving)
**Role:** The meta-cognitive layer. Contains all standardized artifacts that guide the agent's cognition. The **only part of the system that evolves** over time.

#### 3.4.1 Filesystem Layout

```
~/newOS/Controls/
├── agents/          # Persona pointers, boundary definitions (.agent.md)
├── models/          # Model registries, routing rules (latency/cost tiers)
├── skills/          # OpenCode-native SKILL.md files (Zod-typed I/O)
├── programs/        # Raw TS/Python executable functions
├── tools/           # MCP tool cards, local capability wrappers
├── a2ui/            # React component catalogue (JSON-patch surfaces)
├── workflows/       # Deterministic executable DAGs (PLAN.md)
└── triggers/        # Trigger definitions (.trigger.md / .trigger.yaml)
```

#### 3.4.2 Pointer Contract (Universal Card Header)
Every pointer file begins with frontmatter optimized for LLM triage:

```yaml
---
id: <stable unique id>
kind: agent | skill | plan | model | tool | function | trigger
name: <human-readable name>
description: <1-2 line description>
inputs: <optional Zod schema>
outputs: <optional Zod schema>
links: <optional list of other ids>
tags: [domain:engineering, ...]
---
```

#### 3.4.3 Type-Specific Extensions

**Agent pointers** add:
- `model_ref` — which model to use
- `allowed_tools` — tool allowlist
- `allowed_paths` — workspace scoping
- `default_skills` — skill IDs

**Skill pointers** (`SKILL.md`):
- Must satisfy OpenCode's frontmatter/naming rules
- Include "trace events emitted" section

**Model pointers** add:
- Provider, latency tier, cost tier, strengths, constraints

**Tool pointers** add:
- MCP capabilities, I/O, side effects, auth, safe modes

**Trigger pointers** add:
- `source`: fswatch | cron | webhook | manual
- `match`: path glob, schedule, endpoint
- `target`: agent ID + entry skill/plan ID
- `policy`: dedupe key, concurrency key, rate limit, retry

#### 3.4.4 CapabilityCard Schema (How the Navigator sees them)

```typescript
export const CapabilityCardSchema = z.object({
  id: z.string(),
  kind: z.enum(["AGENTS", "MODELS", "SKILLS", "PROGRAMS", "TOOLS", "A2UI_COMPONENTS"]),
  name: z.string(),
  description: z.string(),
  inputs: z.record(z.any()),
  outputs: z.record(z.any()),
  rlm_heuristic_score: z.number().describe("Provided by ralph-rlm for pathfinding"),
  filepath: z.string()
});
export type CapabilityCard = z.infer<typeof CapabilityCardSchema>;
```

#### 3.4.5 How Controls Expand (Progressive Capability Growth)
1. **Manual**: Drop a new `.SKILL.md`, `.agent.md`, or `.ts` file into the appropriate Controls subdirectory
2. **Automatic via Gardener (Module 6)**: Background daemon analyzes Store sessions, extracts successful patterns, and promotes them back to Controls as permanent `memory.md`, `program.py`, `belief.md`, `skill.md`, or `agent.md`
3. **Via `searchfs` trigger**: `@parcel/watcher` fires FSEvents notification → Cognitive LSP (Module 5) parses the new file → UPSERT into ephemeral SQLite → available to the Planner within milliseconds

---

### Module 5: Navigator (Cognitive LSP)

**Layer:** Controls (cross-cutting)
**Role:** Replaces vector databases and polling scripts with an ephemeral, sub-millisecond Language Server. Provides the `searchfs` MCP tool that the Planner queries to discover capabilities.

#### 3.5.1 Architecture
- **Indexer daemon** (`indexer.ts`): Uses `@parcel/watcher` to monitor `~/newOS/Controls/`
- On file change → parses Zod frontmatter / YAML → SQL UPSERT into ephemeral `bun:sqlite` in-memory database
- **Invariant**: If process dies, SQLite vanishes. Rebuilds from text files in ~10ms on reboot.

#### 3.5.2 SQLite Schema
```sql
CREATE TABLE capabilities (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL,
  name TEXT NOT NULL,
  description TEXT,
  inputs TEXT,     -- JSON
  outputs TEXT,    -- JSON
  tags TEXT,       -- JSON array
  filepath TEXT NOT NULL,
  updated_at INTEGER
);

CREATE TABLE dependencies (
  source_id TEXT,
  target_id TEXT,
  relation TEXT,
  PRIMARY KEY (source_id, target_id)
);
```

#### 3.5.3 `searchfs` MCP Tool

```typescript
// MCP Tool: searchfs(space_id, query)
// Returns: ranked pointers to relevant agent.md, plan.md, SKILL.md, etc.

function searchfs(
  intent: string,
  requirements?: { inputSchema?: ZodSchema; outputSchema?: ZodSchema }
): CapabilityCard[];
```

#### 3.5.4 Traversal Policy (Navigator Agent)
The Navigator (Qwen 1.5B + `ralph-rlm`) follows a bounded traversal:

1. **Enumerate**: List candidate pointers deterministically (directory listing + grep)
2. **Card pass**: Read only frontmatter; compute scored shortlist
3. **Deep pass**: Open at most K=5 full artifacts
4. **Commit**: Select existing plan or synthesize plan artifact referencing skills/tools by ID
5. **Validate**: Deterministic preflight (tools present, paths allowed, inputs exist)
6. **Execute**: Hand off to Planner (frontier model)
7. **Learn**: Write summaries, update trace

> **Key insight**: Search is always agentic file traversal — navigating pointers and deciding what's best based on the intent. There is likely one inference by a small model at the start and one at the end. To plan and how to synthesize, but all the tree search processes are done by the Qwen 1.5B navigator.

#### 3.5.5 Native Technology Leverage
- **`bun:sqlite`**: Built-in, ultra-fast in-memory SQLite — no external dependency
- **`@parcel/watcher`**: Kernel-level FSEvents — instant cache invalidation
- **Flat ontology**: Folders don't dictate relationships; YAML `tags` do

---

### Module 6: Gardener (Recursive Self-Improvement)

**Layer:** Controls (background)
**Role:** Background daemon that watches the Store. Analyzes completed sessions, extracts successful execution patterns, and promotes them back to Controls as permanent artifacts. **The system literally codes its own upgrades.**

#### 3.6.1 Lifecycle
1. Watches `~/newOS/Store/` for new session traces
2. Evaluates session valence (success/failure score)
3. If session yields a highly-rated execution path:
   - Extracts the reusable logic
   - Promotes to Controls as one of:
     - `memory.md` — factual knowledge
     - `program.py` — executable function
     - `belief.md` — heuristic / decision rule
     - `skill.md` — SKILL.md with Zod-typed I/O
     - `agent.md` — new agent persona

#### 3.6.2 Session Trace Contract (Input from Store)

```typescript
export const SessionTraceSchema = z.object({
  filepath: z.string().regex(
    /^~\/newOS\/Store\/\w+\/\w+\/\w+\/\w+\/session-[a-f0-9\-]+\.md$/
  ),
  session_data: z.object({
    intent: z.string(),
    jj_commit_hash: z.string().describe("Cryptographic proof of state mutation"),
    artifacts_generated: z.array(z.string()),
    valence: z.number().describe("+1 or -1 success score fed back to ralph-rlm")
  })
});
```

#### 3.6.3 Complementary Role with Navigator
- **Navigator** maximizes search efficiency at query time (reads Controls)
- **Gardener** maximizes search efficiency over time (writes to Controls)
- Together they form a **recursive feedback loop**: better Controls → better searches → better sessions → better Controls

#### 3.6.4 Native Technology Leverage
- **`@parcel/watcher`**: Watches Store for new traces
- **`jj`**: All promotions to Controls are atomic commits
- **`ralph-rlm` plugin**: Reinforcement Learning from Memory/Metrics — scores execution paths

---

## 4. The Store (Execution Memory)

**Role:** Append-only hierarchical state storage. Every interaction generates a trace stored at a deterministic path. Ensures absolute traceability without a vector database.

### Path Contract
```
~/newOS/Store/
├── Downloads/                              <-- Centralized file repository
│   ├── <uuid>-<original-filename>.ext      <-- Canonical copy of every uploaded file
│   └── index.jsonl                         <-- Append-only ingest ledger
├── <domain>/<goal>/<project>/<space>/
│   ├── session-<uuid>.md                   <-- Session trace
│   └── assets/                             <-- Symlinks / .asset.md pointers → Downloads/
```

| Level | Description |
|---|---|
| **Domain** | One of 17 invariant life/work domains (e.g., `04_engineering`, `07_finance`) |
| **Goal** | Specific teleological target |
| **Project** | Project within a goal |
| **Space** | Local working context |
| **Session** | Append-only markdown: trace, intent, outputs of a single interaction loop |
| **Downloads** | Central repository for all uploaded/ingested files — shared across all Spaces |

### 4.1 Downloads (Centralized File Repository)

**Role:** Single canonical location for every user-uploaded or system-ingested binary file. Spaces never store heavy files directly — they link to Downloads.

#### Ingest Flow
1. User uploads a file via Web UI or drops it into a Space
2. Gateway writes the file to `~/newOS/Store/Downloads/<uuid>-<original-filename>.ext`
3. Gateway appends an entry to `Downloads/index.jsonl`:
   ```jsonl
   {"id":"<uuid>","filename":"photo.jpg","mime":"image/jpeg","bytes":245760,"source_space":"04_engineering/newos/dev/main","timestamp":1708200000}
   ```
4. A **symlink** (or `.asset.md` pointer) is created in the originating Space's `assets/` directory pointing back to the canonical file in `Downloads/`
5. Navigator (Module 5) indexes the new file via `@parcel/watcher`, making it instantly searchable

#### Asset Pointer Contract (`.asset.md`)
```yaml
---
id: <uuid>
kind: asset
name: photo.jpg
mime: image/jpeg
bytes: 245760
source: Store/Downloads/<uuid>-photo.jpg
linked_from:
  - 04_engineering/newos/dev/main
tags: [type:image, source:upload]
---
```

#### Why Downloads lives inside Store
- **Keeps `jj` history lightweight** — binary files in one git-ignored directory; Spaces only track small pointer files
- **Universal access** — any Space or agent can reference any file without re-uploading
- **Append-only semantics** — matches Store's immutable philosophy; files are never overwritten
- **Single ingest path** — Gateway always writes to `Downloads/` regardless of source (UI upload, voice command, trigger)

### 4.2 Trace Events (minimum set)
- `job_received`
- `registry_listed` (path, count)
- `grep_ran` (query, hits)
- `candidates_scored` (topN with rubric)
- `artifact_opened` (id, depth=card/full)
- `plan_selected` / `plan_synthesized`
- `preflight_ok` / `preflight_fail`
- `step_started` / `step_completed`
- `tool_called` (tool name, args hash, duration)
- `file_written` (path, bytes, diff summary)
- `file_ingested` (download_id, filename, mime, bytes)
- `run_completed` / `run_failed` (reason)

---

## 5. Inter-Module Interactions

### 5.1 End-to-End Data Flow

```mermaid
sequenceDiagram
    participant User
    participant M1 as Module 1: Gateway
    participant M5 as Module 5: Navigator
    participant M2 as Module 2: OpenCode Planner
    participant M3 as Module 3: A2UI Renderer
    participant Store as Store
    participant M6 as Module 6: Gardener

    User->>M1: Voice / Text / Trigger
    M1->>M1: Canonicalize + Create JobEnvelope
    M1->>M1: Enqueue (ready/ → running/)
    M1->>M5: Query searchfs(intent)
    M5-->>M1: CapabilityCard[] (ranked)
    M1->>M2: JobEnvelope + Capabilities
    M2->>M2: Navigator traverses Controls (Qwen 1.5B)
    M2->>M2: Planner synthesizes EffectDAG (Frontier model)
    M2-->>M1: EffectDAG
    M1->>M1: Committer evaluates permissions
    alt Requires approval
        M1->>M3: UI_PATCH (approval surface)
        M3-->>M1: UI_EVENT (approve/reject)
    end
    M1->>M1: Execute steps, jj commit
    M1->>M5: Synchronous LSP update
    M1->>M3: UI_PATCH (render results)
    M1->>Store: Append session trace
    Store-->>M6: Gardener scans new traces
    M6->>M6: Evaluate & extract patterns
    M6->>M5: Promote new artifacts to Controls
```

### 5.2 IPC Map

| From | To | Channel | Protocol |
|---|---|---|---|
| ASR Daemon | Gateway | `~/.newos/run/asr.sock` | JSONL (partials + final) |
| Gateway | UI Daemon | `~/.newos/run/ui.sock` | JSONL (UI_PATCH) |
| UI Daemon | Gateway | `~/.newos/run/ui.sock` | JSONL (UI_EVENT) |
| Gateway | OpenCode | SDK / CLI headless | OpenAPI |
| OpenCode | Cognitive LSP | MCP `searchfs` tool | MCP protocol |
| Committer | `jj` | CLI subprocess | `Bun.spawn()` |
| Committer | Store | Filesystem write | `trace.jsonl` append |
| Committer | Cognitive LSP | Direct function call | Synchronous SQLite update |
| Gardener | Store | `@parcel/watcher` | FSEvents → read traces |
| Gardener | Controls | Filesystem write + `jj commit` | New artifact files |

### 5.3 Module Boundaries

> [!IMPORTANT]
> **Invariant**: No module crosses these boundaries:
> - **Gateway**: ingests, normalizes, queues, dispatches. Non-agentic.
> - **OpenCode Planner**: reasons, plans. No disk writes. Pure function.
> - **Committer**: executes, mutates, commits. Single chokepoint.
> - **A2UI**: renders, captures events. No logic.
> - **Navigator**: reads Controls, indexes. Ephemeral.
> - **Gardener**: reads Store, writes Controls. Background.

---

## 6. First Demo Specification

### Goal
A user speaks a voice prompt. The agent reads local filesystem data (photos, videos, audio) and renders them via A2UI components in a web UI.

### Example Prompt
> "Show me my recent photos and videos"

### Demo Flow

1. **Voice Input** (Module 1)
   - User presses hotkey → `asrd` begins capture
   - Web UI shows "Listening" glow + live transcript
   - ASR produces final text: `"Show me my recent photos and videos"`
   - Canonicalizer confirms (no ambiguity for this type of prompt)
   - `JobEnvelope` created: `{ source: "OMNILINGUAL_ASR", intent: "Show me my recent photos and videos", ... }`

2. **Capability Search** (Module 5)
   - Navigator queries `searchfs` → finds:
     - `filesystem-read` tool (reads photos/videos/audio from disk)
     - `media-gallery` A2UI component (renders media grid)
   - Returns ranked `CapabilityCard[]`

3. **Planning** (Module 2)
   - Planner receives intent + capabilities
   - Synthesizes `EffectDAG`:
     ```json
     {
       "steps": [
         {
           "step_id": "1",
           "action": "EXECUTE_TOOL",
           "capability_id": "filesystem-read",
           "payload": { "paths": ["~/Pictures", "~/Movies", "~/Music"], "types": ["image/*", "video/*", "audio/*"], "sort": "date_desc", "limit": 20 },
           "depends_on": [],
           "requires_approval": false
         },
         {
           "step_id": "2",
           "action": "RENDER_UI",
           "capability_id": "media-gallery",
           "payload": { "source": "step_1_output", "layout": "grid", "thumbnails": true },
           "depends_on": ["1"],
           "requires_approval": false
         }
       ]
     }
     ```

4. **Execution** (Module 2 → Committer)
   - Committer checks permissions: `filesystem-read` is `allow`
   - Executes tool: scans filesystem, collects media metadata + thumbnails
   - Sends `UI_PATCH` to render `media-gallery` component with results
   - Commits state with `jj`
   - Appends trace to Store

5. **Rendering** (Module 3)
   - Web UI receives `UI_PATCH`
   - Renders responsive media gallery grid showing thumbnails
   - User can click items to preview full-size
   - TTS responds: "Here are your 20 most recent media files"

### Required Controls for Demo
```
Controls/
├── skills/
│   ├── voice-listen/SKILL.md
│   ├── voice-commit/SKILL.md
│   ├── ui-confirm/SKILL.md
│   ├── ui-clarify-form/SKILL.md
│   ├── searchfs-route/SKILL.md
│   └── safe-execute/SKILL.md
├── tools/
│   └── filesystem-read.tool.md
├── a2ui/
│   ├── media-gallery.component.json
│   ├── voice-listen.component.json
│   └── ui-confirm.component.json
└── agents/
    └── default-plan.agent.md
```

---

## 7. Progressive Expansion Path

After the first demo, capability expansion follows a straight-forward pattern: **only Controls artifacts change**.

### Phase 2: Media Manipulation
- Add `image-edit` tool → remix/filter photos
- Add `video-trim` tool → basic video editing
- Add `audio-play` A2UI component → inline playback

### Phase 3: Cross-Domain Intelligence
- Add domain-specific agents (`engineering.agent.md`, `finance.agent.md`)
- Add multi-step workflow plans (`deploy-project.plan.md`)
- Gardener begins auto-generating skills from successful sessions

### Phase 4: Autonomous Operation
- Add cron triggers (`morning-briefing.trigger.yaml`)
- Add webhook triggers for external service integration
- System autonomously monitors and acts on filesystem changes

> [!TIP]
> **Key architectural insight**: The Core never changes. The Controls layer grows organically through manual additions and Gardener-promoted artifacts. This means the system's intelligence increases over time without any code changes to the core engine.

---

## 8. Software Bill of Materials (SBOM)

| Component | Technology | Role |
|---|---|---|
| Process supervision | `launchd` (macOS native) | Daemon lifecycle, crash recovery, timer triggers |
| IPC | Unix Domain Sockets (`.sock`) | Sub-millisecond inter-module communication |
| Runtime | Bun | Ultra-fast TS/JS execution, built-in SQLite |
| FS Watcher | `@parcel/watcher` | Kernel-level C++ FSEvents bindings |
| Data Validation | Zod | Strict typing of all inter-module contracts |
| Version Control | Jujutsu (`jj`) | Functional Git-compatible atomic state mutation |
| Cognitive Kernel | OpenCode.ai SDK + MCP | Headless LLM reasoning, standardized tool execution |
| ASR | Meta SeamlessM4T / Whisper | Omnilingual speech recognition |
| TTS | Qwen3-TTS | Voice synthesis for agent responses |
| Web UI | React (A2UI) | Dynamic component rendering via JSON patches |
| Search Heuristics | `ralph-rlm` plugin | Reinforcement Learning from Memory/Metrics |

---

## 9. Acceptance Criteria

1. **Voice-to-render latency** ≤ 300ms time-to-first-feedback (UI shows "listening" + partial text)
2. **Daemon stability**: 8 hours of normal use with no manual restarts; auto-recovery on crash
3. **Security**: Default config prevents silent file writes; approvals enforced via OpenCode permissions
4. **Modularity**: Replacing OpenCode with another harness requires zero migration of canonical state
5. **Reproducibility**: Clean install + `launchd` bootstrap yields identical runtime
6. **Filesystem discovery**: Adding a new pointer file to Controls makes it available to the Navigator within milliseconds, with zero server restarts
7. **Trace legibility**: Every run produces a `trace.jsonl` showing what was explored, chosen, and executed
8. **First demo**: Voice prompt successfully renders local media files in A2UI gallery component
