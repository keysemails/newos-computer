# newOS Architecture — Comprehensive Q&A

**Author:** Antigravity Research Agent
**Date:** 2026-02-17
**Sources:** All 7 module PRDs, architecture spec, controls registry guide, plugin absorption framework, meta-planner blueprint, shipping plan, and verified against implementation code.

---

## Axis 1: Tool Calling

### Q1. How does the Planner decide which tools/skills/agents to invoke?

The Planner does **not** discover capabilities itself. It receives a pre-filtered **ranked capability set** from the Navigator (Phase 1), then synthesizes an `EffectDAG` that references those capabilities by `capability_id`.

**Flow:**
1. Navigator queries `searchfs` MCP tool with the user's intent
2. `searchfs` runs FTS5 + RLM scoring against the `bun:sqlite` index
3. Navigator returns ranked `CapabilityCard[]` (top matches)
4. Planner receives `{intent, capabilities[]}` and produces an `EffectDAG`

Each `EffectStep` in the DAG specifies an `action` type and a `capability_id`:

```typescript
// From effect-dag.ts
action: z.enum(["EXECUTE_TOOL", "WRITE_FILE", "READ_FILE", "RENDER_UI", "DELEGATE_AGENT"])
capability_id: z.string()  // References a card in Controls
```

> **Verified in code:** [harness.ts](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Core/opencode-kernel/harness.ts) — `processJob()` calls Navigator → Planner → Meta-planner → Committer in sequence.

---

### Q2. What is the invocation contract for tool execution?

The Committer's `executeStep()` function resolves and executes each step. The contract is:

| Field | Type | Purpose |
|-------|------|---------|
| `step_id` | string | Unique step identifier |
| `capability_id` | string | References a CapabilityCard |
| `action` | enum | One of 5 action types |
| `payload` | object | Action-specific parameters |
| `depends_on` | string[] | Step IDs that must complete first |
| `requires_approval` | boolean | Whether human approval is needed |

> **Verified in code:** [committer.ts](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Core/opencode-kernel/committer.ts) — `executeStep()` handles permission resolution, approval flow, `jj commit`, trace append, and UI patching.

---

### Q3. How are permissions enforced for tool execution?

The Committer resolves permissions from a `CommitContext.permissions` map:

```typescript
type Permission = "allow" | "deny" | "ask";
```

Resolution order:
1. Check `permissions[action]` (e.g., `EXECUTE_TOOL → "allow"`)
2. If `"deny"` → skip step, emit `step_denied` trace
3. If `"ask"` or `requires_approval: true` → send `UI_PATCH` to A2UI with approval dialog
4. If `"allow"` → execute immediately

Approval flow sends a `RENDER_UI` patch via `ui.sock` with a `confirm-dialog` component and waits for a `UI_EVENT` response.

> **Verified in code:** [committer.ts](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Core/opencode-kernel/committer.ts) — `resolvePermission()` and `askApproval()` functions.

---

### Q4. How does the meta-planner determine parallel vs sequential execution?

The meta-planner (`annotateDAG()`) is a **deterministic pure function** (no LLM) that runs between the Planner and Committer:

1. Builds adjacency graph from `depends_on`
2. Topological sort into depth-grouped layers (Kahn's algorithm)
3. Classifies each layer:
   - Size 1 → `sequential`
   - Size > 1 → `parallel`
   - Contains `RENDER_UI` → `streaming`
   - Contains `requires_approval: true` → forced `sequential`
4. Caps concurrency at `min(layer_size, 4)`
5. Calculates parallelism factor: `total_steps / layer_count`

The Committer then uses `Promise.all()` with a `Semaphore` for parallel layers.

> **Verified in code:** [committer.ts](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Core/opencode-kernel/committer.ts) — `Semaphore` class and layer-based dispatch in `commitDAG()`.

---

### Q5. What happens when a tool execution fails?

1. `executeStep()` catches the error
2. Emits `step_completed` trace with `success: false` and error details
3. The step's `jj commit` includes the failure state
4. The Committer continues with remaining steps (non-dependent)
5. At pipeline end, the Synthesizer generates a session summary reflecting failures
6. The overall `run_completed` trace includes the `valence` score (lower for failures)

For the Queue State Machine, if a job fails 3 times, it moves from `running/` → `dead/` with error metadata preserved.

---

### Q6. What is the full data flow from user input to tool execution?

```
User Input (voice/text/trigger/webhook)
    ↓
Gateway (Canonicalizer → JobEnvelope)
    ↓
Queue (ready/ → running/ via atomic rename)
    ↓
Worker (reads from queue, sends to harness via gateway.sock)
    ↓
Harness (processJob):
    ├── Phase 1: Navigator queries searchfs → ranked capabilities
    ├── Phase 2: Planner synthesizes EffectDAG
    ├── Phase 2.5: Meta-planner annotates with execution strategy
    └── Phase 3: Committer executes steps (permission → approve → execute → jj commit → trace)
    ↓
Synthesizer (generates human-readable summary)
    ↓
UI_PATCH → A2UI (via ui.sock → WebSocket bridge)
    ↓
Session written to Store (markdown + trace.jsonl)
```

> **Verified in code:** [gateway/index.ts](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Core/gateway/index.ts), [harness.ts](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Core/opencode-kernel/harness.ts), [committer.ts](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Core/opencode-kernel/committer.ts).

---

## Axis 2: Registry System

### Q7. How are capabilities registered and discovered?

**Registration:** Drop a file in the correct `Controls/` subdirectory. No API call needed.

| Category | Location | Format |
|----------|----------|--------|
| Agents | `Controls/agents/*.agent.md` | YAML frontmatter |
| Skills | `Controls/skills/<slug>/SKILL.md` | YAML frontmatter |
| Tools | `Controls/tools/*.tool.md` | YAML frontmatter |
| Models | `Controls/models/*.model.md` | YAML frontmatter |
| Programs | `Controls/programs/<slug>/` | YAML frontmatter |
| Workflows | `Controls/workflows/*.flow.md` | YAML frontmatter |
| Triggers | `Controls/triggers/*.trigger.md` | YAML frontmatter |
| A2UI | `Controls/a2ui/*.component.json` | JSON |

**Discovery:** The Cognitive LSP indexer (`@parcel/watcher` + `bun:sqlite` FTS5) watches `Controls/` and indexes all artifacts. The `searchfs` MCP tool queries this index.

> **Verified in code:** [indexer.ts](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Core/controls-mcp/indexer.ts) — `ControlsIndexer` class with `inferKind()`, `parseFileToCard()`, `fullRescan()`, and `search()`.

---

### Q8. What is the Universal Card Contract?

Every capability must have these frontmatter fields:

```yaml
id: <slug>              # Globally unique, matches filename
kind: <category>        # agent | skill | tool | model | function | plan | trigger | a2ui-component
name: <Human Readable>  # Display name
description: >          # Indexed for FTS5 search
  What this capability does.
tags: [tag1, tag2]      # Free-form, prefer domain: prefixes
```

Optional fields: `inputs`, `outputs`, `links`, `version`.

Type-specific extensions exist (e.g., `model_ref` for agents, `provider`/`latency_tier` for models, `schedule` for triggers, `props`/`events` for A2UI components).

---

### Q9. How does the Cognitive LSP indexer work?

1. **Bootstrap:** Creates in-memory `bun:sqlite` with FTS5 virtual table
2. **Initial scan:** Walks `Controls/` recursively, parses YAML frontmatter, UPSERTs cards
3. **Watch:** `@parcel/watcher` monitors for file changes (create/update/delete)
4. **Debounced rescan:** Changes trigger a debounced `fullRescan()` (~100ms)
5. **Periodic rescan:** 60-second interval as safety net
6. **Hash-based dedup:** SHA-256 of file content avoids redundant UPSERTs

The SQLite schema:
```sql
CREATE VIRTUAL TABLE cards_fts USING fts5(
  id, kind, name, description, inputs, outputs, tags, filepath, updated_at, rlm_score
);
```

> **Verified in code:** [indexer.ts](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Core/controls-mcp/indexer.ts) — `bootstrap()`, `start()`, `fullRescan()`, `search()` methods.

---

### Q10. How does `searchfs` scoring work?

The scoring formula combines FTS5 BM25 with RLM scores:

```
final_score = (bm25_score * 0.7) + (rlm_score * 0.3)
```

- **BM25:** Standard full-text search relevance from SQLite FTS5
- **RLM:** Reinforcement Learning from Memory — tracks capability success rate via exponential moving average

The search supports filtering by `kind`, `tags`, and I/O requirements (`input_requires`, `output_provides`), with a configurable `limit`.

> **Verified in code:** [indexer.ts](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Core/controls-mcp/indexer.ts) — `search()` method; [server.ts](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Core/controls-mcp/server.ts) — `trace_index` tool updates RLM scores.

---

### Q11. How do capabilities grow over time?

Two paths:

1. **Human promotion:** Manually drop files into `Controls/`
2. **Gardener promotion:** Background daemon scans Store traces → identifies patterns → stages candidates in `.staging/` → promotes to Controls after 24h quarantine

Five promotion types: Memory, Belief, Skill, Program, Agent.

Safety guardrails: max 5 promotions/hour, confidence threshold ≥ 0.7, PII filter, cycle detection.

---

### Q12. What is the Plugin Absorption Rule?

External plugins are **never installed as plugins**. They are decomposed into capabilities the system understands:

```
Does this feature exist in Core?
├─ Yes → Reject (Core is immutable)
├─ No → Does it replace orchestration?
│       ├─ Yes → Reject (competes with Harness)
│       └─ No → Absorb as Tool/Skill/Agent/Flow/UI Component
```

Example: Oh-My-OpenCode's parallel executor → absorbed as `dag-annotate` skill. Its orchestrator → rejected (competes with Harness).

---

### Q13. What MCP tools does the Controls MCP server expose?

| Tool | Purpose |
|------|---------|
| `searchfs` | FTS5 search over capability cards |
| `controls_promote` | Write new artifact to Controls + trigger rescan |
| `trigger_resolve` | Look up trigger definitions |
| `trace_index` | Update RLM scores for a capability |

> **Verified in code:** [server.ts](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Core/controls-mcp/server.ts) — all 4 tools registered via `@modelcontextprotocol/sdk`.

---

## Axis 3: A2UI Catalogue Querying

### Q14. How does the A2UI render components?

1. Core's Committer emits `UI_PATCH` messages (RFC 6902 JSON Patch) for `RENDER_UI` actions
2. Patches are sent via `ui.sock` Unix Domain Socket
3. Gateway's UI Bridge reads from `ui.sock` and broadcasts to all WebSocket clients
4. A2UI React app receives patches, applies to surface state
5. `SurfaceRenderer` resolves `component_id` → React component from the registry
6. Component renders with the provided `props`

The Committer also handles UI-type tools (e.g., `marble-place`, `media-gallery`) by directly emitting `UI_PATCH` messages to `ui.sock`.

---

### Q15. What is the Surface Model?

- Max **20 active surfaces** (LRU eviction for excess)
- Each surface has: `surface_id`, `component`, `props`, `version`
- Patches include a `test` operation for race safety (optimistic concurrency)
- Lifecycle: `UI_PATCH(add)` → renders → `UI_PATCH(replace/remove)` → updates/removes

---

### Q16. What A2UI components exist?

Defined in `Controls/a2ui/` as `.component.json` files:

| Component | Purpose |
|-----------|---------|
| `media-gallery` | Photo/video/audio grid with layout modes |
| `voice-indicator` | Voice listening state with glow animation |
| `confirm-dialog` | Human-in-the-loop approval |
| `execution-progress` | DAG execution visualization |
| `marble-place` | Map/location visualization |
| `approval-card` | Yes/No decision surface |

Each defines `props` (input schema) and `events` (output interactions).

---

### Q17. How does the A2UI communicate back to the system?

Via `UI_EVENT` messages sent over WebSocket → Gateway → forwarded upstream:

```typescript
// UI_EVENT schema
{
  surface_id: string,
  event_type: string,   // e.g., "approve", "reject", "item-click"
  payload: object       // Event-specific data
}
```

The Gateway's WebSocket handler receives these and routes them (e.g., approval responses go back to the Committer's `askApproval()` which is waiting on the response).

---

### Q18. How does the Committer map tools to UI components?

A hardcoded `UI_TOOLS` mapping in `committer.ts`:

```typescript
const UI_TOOLS: Record<string, string> = {
  "marble-place": "marble-place",
  "media-gallery": "media-gallery",
};
```

When executing an `EXECUTE_TOOL` step whose `capability_id` is in `UI_TOOLS`, the Committer also emits a `UI_PATCH` message to `ui.sock` with the corresponding component ID.

> **Verified in code:** [committer.ts](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Core/opencode-kernel/committer.ts) — `UI_TOOLS` map and `sendToUi()` function.

---

## Cross-Cutting Concerns

### Q19. What is the state management strategy?

**Filesystem is the single source of truth.** No persistent databases.

| State Type | Location | Mechanism |
|-----------|----------|-----------|
| Capabilities | `Controls/` | Files + `jj` commits |
| Sessions | `Store/<domain>/...` | Markdown + JSONL |
| Queue | `~/.newos/queue/{ready,running,done,dead}` | Atomic `rename(2)` |
| RLM Scores | `Controls/.meta/rlm_scores.json` | JSON file |
| Indexer state | In-memory `bun:sqlite` | Ephemeral — rebuilt on crash |
| UI state | In-memory React state | Rebuilt from `UI_PATCH` stream |

`jj` (Jujutsu) provides atomic commits, full history, and instant undo for Controls and Store.

---

### Q20. What IPC mechanisms are used?

| Channel | Protocol | Purpose |
|---------|----------|---------|
| `gateway.sock` | Unix Domain Socket (JSONL) | Gateway → Harness (job dispatch) |
| `ui.sock` | Unix Domain Socket (JSONL) | Committer → Gateway (UI patches) |
| WebSocket (port 3210) | WS | Gateway ↔ Browser (bidirectional) |
| MCP stdio | stdin/stdout | Harness ↔ Controls MCP server |
| Filesystem queue | `rename(2)` | Gateway queue state machine |

---

### Q21. How is reliability ensured?

1. **`launchd` supervision:** All daemons (`KeepAlive: true`) — auto-restart on crash
2. **Atomic filesystem ops:** `rename(2)` for queue transitions — no partial state
3. **`jj` commits:** Every mutation is atomic, revertible with `jj undo`
4. **Ephemeral index:** SQLite rebuilt from files on crash — zero data loss
5. **Idempotency:** `seen` set in harness prevents duplicate job processing
6. **Dead letter queue:** 3× failures → `dead/` with error metadata for manual review

---

### Q22. What is the implementation sequencing?

Per the shipping plan, 8 sprints in dependency order:

| Sprint | Module | Days | Dependencies |
|--------|--------|------|-------------|
| 0 | Foundation (schemas, bootstrap) | 2 | — |
| 1 | Controls (artifacts, indexer, MCP) | 3 | Sprint 0 |
| 2 | OpenCode Core (harness, committer) | 3 | Sprint 1 |
| 3 | Store (17-domain scaffold, writers) | 1 | Sprint 1 |
| 4 | Gateway (queue, bridges, ASR) | 4 | Sprints 2, 3 |
| 5 | A2UI (React, 6 components) | 4 | Sprints 2, 4 |
| 6 | Gardener (traces, RLM, staging) | 2 | Sprints 3, 4 |
| 7 | E2E Integration | 3 | All |

**Current state (as of 2026-02-17):** All core modules have been built. The system has a running Gateway, Harness, Committer, Controls indexer, A2UI renderer, and Store. Real LLM calls (Gemini) are integrated. Active work is on ASR integration, UI polish, and drag-and-drop.

---

### Q23. What Zod schemas are defined?

Shared schemas in `Core/schemas/`:

| Schema | File | Purpose |
|--------|------|---------|
| `JobEnvelopeSchema` | `job-envelope.ts` | Input contract — user intent + context |
| `EffectDAGSchema` | `effect-dag.ts` | Planner output — step graph |
| `AnnotatedDAGSchema` | `annotated-dag.ts` | Meta-planner output — execution strategy |
| `UIPatchSchema` | `ui-patch.ts` | RFC 6902 patches for A2UI |
| `UIEventSchema` | `ui-event.ts` | A2UI → system events |
| `TraceEventSchema` | `trace-event.ts` | Execution trace events |
| `CapabilityCardSchema` | `capability-card.ts` | Indexed capability representation |
| `SearchfsInputSchema` / `SearchfsOutputSchema` | `searchfs.ts` | MCP search I/O |

> **Verified in code:** [schemas/index.ts](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Core/schemas/index.ts) — barrel exports all 8 schema modules.

---

### Q24. What is the technology stack?

| Component | Technology |
|-----------|-----------|
| Runtime | Bun |
| Schemas | Zod |
| Indexer DB | `bun:sqlite` with FTS5 |
| File watching | `@parcel/watcher` |
| VCS | Jujutsu (`jj`) |
| Daemon supervision | `launchd` |
| IPC | Unix Domain Sockets |
| UI framework | React (Vite) |
| Web server | `Bun.serve()` |
| MCP | `@modelcontextprotocol/sdk` |
| LLM (planning) | Gemini / Claude Sonnet |
| LLM (navigation) | Qwen 1.5B (designed) / Gemini (in practice) |
| ASR | `mlx-whisper` |
| Filesystem | APFS (copy-on-write) |
| Compression | Zstandard (.zst) |

---

### Q25. What are the Store's 17 domains?

The taxonomy is **frozen** — no new domains allowed:

1. `01_health` — Medical, wellness
2. `02_relationships` — Personal connections
3. `03_learning` — Education, courses
4. `04_engineering` — Software, hardware
5. `05_creative` — Art, music, writing
6. `06_career` — Professional growth
7. `07_finance` — Money, investments
8. `08_legal` — Contracts, compliance
9. `09_home` — Household, maintenance
10. `10_travel` — Trips, logistics
11. `11_entertainment` — Media, hobbies
12. `12_fitness` — Exercise, sports
13. `13_spiritual` — Philosophy, meditation
14. `14_community` — Social groups
15. `15_administration` — Bureaucracy, forms
16. `16_research` — Academic, investigations
17. `17_meta` — System-level sessions (catch-all)

Sessions that don't fit go in `17_meta/`.

---

### Q26. How does the three-tier architecture work?

| Tier | Mutability | Contents |
|------|-----------|----------|
| **Core** | Immutable (code changes only via commits) | Gateway, Harness, Committer, Schemas, A2UI app, Gardener |
| **Controls** | Evolving (files added/updated by humans + Gardener) | All capability artifacts (agents, skills, tools, etc.) |
| **Store** | Append-only (sessions never deleted) | 17-domain taxonomy, session markdown, trace JSONL |

Key rule: **Core never reads from Store.** The data flow is unidirectional:
- Core → Controls (via `searchfs` MCP)
- Core → Store (via session writes)
- Store → Gardener → Controls (learning loop)

---

### Q27. What is the RLM (Reinforcement Learning from Memory) system?

Tracks capability effectiveness via exponential moving average:

```
new_score = old_score + α × (valence - old_score)    // α = 0.1
```

- Stored in `Controls/.meta/rlm_scores.json`
- Updated by `trace_index` MCP tool after each session
- Incorporated into `searchfs` scoring: `(bm25 × 0.7) + (rlm × 0.3)`
- Cold start: all capabilities begin at `0.5`

> **Verified in code:** [server.ts](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Core/controls-mcp/server.ts) — `trace_index` tool with EMA formula.

---

### Q28. What is the performance budget?

| Path | Budget |
|------|--------|
| Voice input → first feedback | ≤ 300ms |
| `searchfs` query | ≤ 50ms |
| UI patch render | ≤ 100ms |
| Queue transition (`rename`) | ≤ 10ms |
| Meta-planner (`annotateDAG`) | < 1ms |
| Index rebuild (full) | ≤ 10ms |
| Gallery render (20 items) | ≤ 200ms |

---

### Q29. How are the Navigator, Planner, and Committer roles separated?

| Role | Model | Purpose | I/O |
|------|-------|---------|-----|
| **Navigator** | Qwen 1.5B + `ralph-rlm` (designed) / Gemini (actual) | Fast bounded traversal of Controls via `searchfs` | Intent → ranked CapabilityCard[] |
| **Planner** | Frontier model (Claude/Gemini) | Synthesize execution plan | {intent, capabilities} → EffectDAG |
| **Committer** | No LLM (deterministic) | Execute DAG steps, enforce permissions, `jj commit` | EffectDAG → side effects + traces |

The Navigator performs bounded traversal: enumerate → card pass → deep pass. The Planner does single inference. The Committer is purely deterministic.
