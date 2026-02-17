# newOS — System Architecture Specification

**Version:** 2.0 — supersedes PRD sections 2, 4, and 3.4  
**Date:** 2026-02-17

> [!IMPORTANT]
> This is the **canonical reference** for all agents working on newOS.
> If this document contradicts the PRD, this document wins.

---

## 1. The Three Tiers

```
┌─────────────────────────────────────────────────────────┐
│  CORE — frozen engine, never changes                    │
│  Gateway · Harness · Adapter · Pipeline Agents · MCP    │
│  A2UI Renderer · Store I/O · Gardener daemon            │
└────────────────────────┬────────────────────────────────┘
                         │ reads / indexes
┌────────────────────────▼────────────────────────────────┐
│  CONTROLS — the ONE capability library                  │
│  agents · skills · tools · models · programs            │
│  workflows · triggers · a2ui                            │
│                                                         │
│  Curated by humans + cultivated by Gardener             │
│  Indexed by searchfs · Discovered by Navigator          │
└─────────────────────────────────────────────────────────┘
                         │ reads / writes
┌────────────────────────▼────────────────────────────────┐
│  STORE — memory only, no capabilities                   │
│  Stream · Community · Identity · Telos                  │
│                                                         │
│  Append-only session traces + personal data             │
└─────────────────────────────────────────────────────────┘
```

### Invariance Rules

| Tier | Who writes | What changes | When |
|------|-----------|-------------|------|
| **Core** | Developers only | Code | Very rarely |
| **Controls** | Humans + Gardener | Capability files (.md, .json) | Frequently |
| **Store** | Harness + Gardener | Traces, metadata | Every session |

---

## 2. Core — The Engine

### Filesystem Layout

```
~/newOS/Core/
├── gateway/                    ← ingress, queueing, dispatch
│   └── index.ts                ← HTTP + WebSocket server
├── opencode-kernel/
│   ├── harness.ts              ← pipeline orchestrator
│   ├── adapter.ts              ← LLM calls (Ollama)
│   ├── kernel-adapter.ts       ← adapter interface
│   └── agents/                 ← PIPELINE agents (hardcoded roles)
│       ├── navigator.agent.md
│       ├── planner.agent.md
│       └── synthesizer.agent.md
├── controls-mcp/
│   ├── server.ts               ← MCP server (searchfs, controls_promote, etc.)
│   └── indexer.ts              ← FTS5 indexer over Controls/
├── store/
│   ├── session-path.ts         ← space/session lifecycle
│   ├── session-writer.ts       ← append-only trace writer
│   └── schemas.ts              ← Zod schemas for all data types
└── a2ui/                       ← React web UI renderer
```

### The Pipeline (hardcoded in Core)

```mermaid
graph LR
    JOB[JobEnvelope] --> NAV[Navigator<br/>Qwen 1.5B]
    NAV -->|"CapabilityCard[]"| PLAN[Planner<br/>Frontier Model]
    PLAN -->|EffectDAG| COMMIT[Committer]
    COMMIT -->|results| SYNTH[Synthesizer<br/>Frontier Model]
    SYNTH -->|response| UI[A2UI]
    COMMIT -->|trace| STORE[Store/Stream]
```

> [!NOTE]
> Pipeline agents (`navigator.agent.md`, `planner.agent.md`, `synthesizer.agent.md`)
> live in **Core**, not Controls. They are the engine, not the library.

---

## 3. Controls — The Library

**One library, one index, one search.** Everything discoverable lives here.

### Filesystem Layout

```
~/newOS/Controls/
├── agents/       ← specialized sub-agents (NOT pipeline agents)
│   └── registry.md
├── skills/       ← composed workflows (primary growth mechanism)
│   └── registry.md
├── tools/        ← atomic operations with defined I/O
│   └── registry.md
├── models/       ← LLM configurations
│   └── registry.md
├── programs/     ← reusable executables
│   └── registry.md
├── workflows/    ← reusable multi-step plans (EffectDAGs)
│   └── registry.md
├── triggers/     ← event-driven automation rules
│   └── registry.md
└── a2ui/         ← UI components (JSON-patch surfaces)
    └── registry.md
```

### Registry System

Every category has a `registry.md` defining:
- **kind** — capability type identifier
- **format** — expected file format
- **required_fields** — what frontmatter must include
- **discovery** — how `searchfs` finds it

### The Universal Card Contract

Every capability file has YAML frontmatter parsed into a `CapabilityCard`:

```yaml
---
id: unique-slug
kind: agent | skill | tool | model | function | plan | trigger | a2ui-component
name: Human-Readable Name
description: What this does (indexed for FTS5 search)
tags: [category, ...]
---
```

### Category Reference

| Category | Kind | Format | Discovery | Who Promotes |
|----------|------|--------|-----------|-------------|
| `agents/` | `agent` | `.agent.md` | `searchfs(kind: "agent")` | Human + Gardener |
| `skills/` | `skill` | folder + `SKILL.md` | `searchfs(kind: "skill")` | Human + Gardener |
| `tools/` | `tool` | `.tool.md` | `searchfs(kind: "tool")` | Human + Gardener |
| `models/` | `model` | `.model.md` | `searchfs(kind: "model")` | Human |
| `programs/` | `function` | folder or file | `searchfs(kind: "function")` | Human + Gardener |
| `workflows/` | `plan` | `.flow.md` | `searchfs(kind: "plan")` | Human + Gardener |
| `triggers/` | `trigger` | `.trigger.md` | `searchfs(kind: "trigger")` | Human |
| `a2ui/` | `a2ui-component` | `.component.json` | `searchfs(kind: "a2ui-component")` | Human |

### How Capabilities Grow

```
Human drops file ──→ Controls/ ──→ Indexer (FTS5) ──→ Navigator finds it
                        ↑                                      │
                    Gardener                                    │
                        ↑                                      ▼
                  Store/Stream ←── Harness traces ←── Planner uses it
```

---

## 4. Store — Memory

**No capabilities here.** Store is pure memory — raw experience and personal data.

### Filesystem Layout

```
~/newOS/Store/
├── Stream/                     ← session traces (the experience log)
│   ├── .active.yaml            ← pointer to current space + session
│   └── <uuid>/                 ← one space per intent
│       ├── space.yaml          ← metadata (source, intent, tags)
│       ├── session-001.trace.jsonl
│       ├── session-001.md      ← summary (written on session end)
│       ├── session-002.trace.jsonl
│       └── ...
├── Community/                  ← social graph, contacts
├── Identity/                   ← personal preferences, profile
└── Telos/                      ← goals, purpose, objectives
```

### Space + Session Lifecycle

```mermaid
sequenceDiagram
    participant H as Harness
    participant S as Store API
    participant FS as Filesystem

    H->>S: startSpace({ source, intent, tags })
    S->>FS: mkdir Stream/<uuid>/
    S->>FS: write space.yaml
    S->>FS: touch session-001.trace.jsonl
    S->>FS: write .active.yaml → { space_id, session_id: "session-001" }
    
    loop During session
        H->>S: appendToSession(event)
        S->>FS: append to session-001.trace.jsonl
    end
    
    H->>S: endSession()
    S->>FS: write session-001.md (summary)
    S->>FS: clear .active.yaml

    Note over H,FS: Later, resuming same space:
    H->>S: pullSpace(space_id)
    S->>FS: touch session-002.trace.jsonl
    S->>FS: write .active.yaml → { space_id, session_id: "session-002" }
```

### Store API (Core/store/)

| Function | Purpose |
|----------|---------|
| `startSpace({ source, intent, tags })` | Create new space + session-001 |
| `pullSpace(space_id)` | Resume existing space, create next session |
| `appendToSession(event)` | Append trace event to active session |
| `writeSessionSummary(...)` | Write .md summary on session close |
| `endSession()` | Clear active pointer |
| `getActivePointer()` | Read current space + session |

### Trace Event Types

```
job_received · registry_listed · grep_ran · candidates_scored
artifact_opened · plan_selected · plan_synthesized
preflight_ok · preflight_fail · step_started · step_completed
tool_called · file_written · run_completed · run_failed
```

---

## 5. The Recursive Growth Loop

This is the core design principle. The system gets smarter without code changes.

```mermaid
graph TB
    USER[User Intent] --> HARNESS[Harness]
    HARNESS --> NAV[Navigator]
    NAV -->|searchfs| IDX[FTS5 Index]
    IDX -->|reads| CTRL[Controls/]
    NAV --> PLANNER[Planner]
    PLANNER -->|EffectDAG| COMMIT[Committer]
    COMMIT --> A2UI[A2UI]
    COMMIT -->|trace| STREAM[Store/Stream/]
    STREAM --> GARDENER[Gardener]
    GARDENER -->|promotes patterns| CTRL
    CTRL --> IDX
    
    style CTRL fill:#2d5a27,stroke:#4a8,color:#fff
    style STREAM fill:#2a4a6b,stroke:#48a,color:#fff
    style GARDENER fill:#6b4a2a,stroke:#a84,color:#fff
```

### What the Gardener Does

1. **Scans** `Store/Stream/` for completed sessions
2. **Evaluates** session quality (success/failure, user corrections)
3. **Extracts** reusable patterns from successful sessions
4. **Promotes** them to `Controls/` as new capability files:
   - Frequent tool chains → `skills/`
   - Reusable code → `programs/`
   - Successful plans → `workflows/`
   - Specialized roles → `agents/`
5. **Classifies** spaces (writes domain/goal/project to `space.yaml`)

---

## 6. MCP Tools (Core/controls-mcp/)

| Tool | Purpose | Input |
|------|---------|-------|
| `searchfs` | Full-text search over Controls | `{ intent, kind?, tags?, limit? }` |
| `controls_promote` | Write new artifact to Controls | `{ relative_path, artifact_content }` |
| `trigger_resolve` | Find matching triggers | `{ trigger_id? }` |
| `trace_index` | Update RLM scores for a capability | `{ capability_id, valence }` |

### Indexer Behavior

- Scans `~/newOS/Controls/` recursively
- Parses `.md` (frontmatter) and `.json` files
- Builds in-memory FTS5 SQLite index
- Watches for changes via `@parcel/watcher`
- Full rescan every 60 seconds
- If process dies, rebuilds from files in ~10ms

---

## 7. Plugin Absorption Rule

External tools/plugins are **never installed as plugins**. They are decomposed:

```
Does this feature exist in Core?
├─ Yes → Reject (don't touch Core)
├─ No → Does it replace orchestration?
│       ├─ Yes → Reject (competes with Harness)
│       └─ No → Is it an atomic operation?
│               ├─ Yes → Controls/tools/
│               └─ No → Is it a composed workflow?
│                       ├─ Yes → Controls/skills/ or workflows/
│                       └─ No → Is it a persistent role?
│                               ├─ Yes → Controls/agents/
│                               └─ No → Is it a UI element?
│                                       ├─ Yes → Controls/a2ui/
│                                       └─ No → Reject
```

---

## 8. Key Contracts (Zod Schemas)

All schemas defined in `Core/store/schemas.ts` and `Core/controls-mcp/`:

| Schema | Purpose |
|--------|---------|
| `JobEnvelopeSchema` | Normalized job from any ingress |
| `CapabilityCardSchema` | Indexed capability entry |
| `EffectDAGSchema` | Execution plan from Planner |
| `SpaceMetadataSchema` | Space identity + classification |
| `ActivePointerSchema` | Currently active space + session |
| `TraceEventSchema` | Individual trace event |
| `SessionMetadataSchema` | Session summary metadata |
| `UIPatchSchema` | Inbound UI update |
| `UIEventSchema` | Outbound user interaction |

---

## 9. Technology Stack

| Component | Technology | Why |
|-----------|-----------|-----|
| Runtime | Bun | Built-in SQLite, fast TS execution |
| Process supervision | `launchd` | macOS native, auto-restart |
| IPC | Unix sockets (`.sock`) | Sub-ms, no network stack |
| FS watching | `@parcel/watcher` | Kernel-level C++ FSEvents |
| Data validation | Zod | Strict inter-module contracts |
| Version control | Jujutsu (`jj`) | Atomic cryptographic commits |
| Cognitive kernel | OpenCode.ai | Headless LLM + MCP tools |
| Search | `bun:sqlite` FTS5 | Ephemeral, rebuilds from files |
| ASR | Meta SeamlessM4T | Omnilingual voice input |
| TTS | Qwen3-TTS | Voice synthesis |
| Web UI | React (A2UI) | Dynamic JSON-patch rendering |
