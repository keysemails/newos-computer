# newOS — Front-End Developer Guide

**Version:** 1.0 · **Date:** 2026-02-17 · **Audience:** Front-end developers building custom interfaces for newOS

---

## Table of Contents

1. [Architecture Overview](#1-architecture-overview)
2. [Quick Start](#2-quick-start)
3. [Gateway Server (HTTP + WebSocket)](#3-gateway-server)
4. [WebSocket Protocol](#4-websocket-protocol)
5. [Zod Contracts (All Schemas)](#5-zod-contracts)
6. [Pipeline Event Stream](#6-pipeline-event-stream)
7. [A2UI Component System](#7-a2ui-component-system)
8. [Controls MCP Tools](#8-controls-mcp-tools)
9. [ASR / Voice Interface](#9-asr-voice-interface)
10. [Filesystem & IPC Topology](#10-filesystem-ipc-topology)
11. [Building a Custom Frontend](#11-building-a-custom-frontend)
12. [Reference Implementation Walkthrough](#12-reference-implementation-walkthrough)

---

## 1. Architecture Overview

newOS is a **local-first agentic operating system** that runs entirely on macOS. The system receives human input (voice, text, webhooks, filesystem triggers), processes it through an LLM pipeline, and renders dynamic UI surfaces via JSON Patch.

```
┌──────────────────────────────────────────────────────────────────────────┐
│  YOUR FRONTEND (React, SolidJS, Vue, Svelte, vanilla…)                 │
│  ┌─────────────────────────────────────┐                               │
│  │ ws://localhost:3210/ws              │ ← WebSocket (bidirectional)    │
│  │ http://localhost:3210/health        │ ← HTTP GET                    │
│  │ http://localhost:3210/webhook       │ ← HTTP POST                   │
│  └─────────────────────────────────────┘                               │
└──────────────────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌──────────────────────────────────────────────────────────────────────────┐
│  GATEWAY (Bun server, port 3210)                                       │
│  HTTP + WebSocket + static file server                                 │
│  ┌──────────┐  ┌──────────┐  ┌─────────┐  ┌──────────┐                │
│  │ /ws      │  │ /health  │  │/webhook │  │ static/* │                │
│  └──────────┘  └──────────┘  └─────────┘  └──────────┘                │
└──────────────────────────────────────────────────────────────────────────┘
         │ enqueue            │ dispatch via unix socket
         ▼                    ▼
┌───────────────┐    ┌─────────────────────────────────────┐
│ Filesystem    │    │ OpenCode Harness (gateway.sock)     │
│ Queue         │───▶│ Navigate → Plan → Commit → Synthesize│
│ ready/running │    │ Broadcasts PIPELINE_EVENT → ui.sock │
│ /done/dead    │    └─────────────────────────────────────┘
└───────────────┘              │
                               ▼
                    ┌──────────────────────┐
                    │  UI Bridge (ui.sock) │
                    │  → WebSocket clients │
                    └──────────────────────┘
```

> **Key insight for frontend devs:** Your app only needs to connect to `ws://localhost:3210/ws`. Every interaction flows through this single WebSocket. You send prompts; you receive pipeline events, UI patches, and responses.

---

## 2. Quick Start

### Start the Gateway

```bash
cd ~/newOS/Core/gateway && bun run index.ts
```

This starts:
- HTTP server on **port 3210**
- WebSocket endpoint at `/ws`
- Unix socket bridge (`~/.newos/run/ui.sock`)
- OpenCode Harness child process (`~/.newos/run/gateway.sock`)
- Queue worker (polls `~/.newos/queue/ready/`)

### Connect a frontend

```javascript
const ws = new WebSocket("ws://localhost:3210/ws");

ws.onopen = () => console.log("Connected to newOS");

ws.onmessage = (event) => {
  const msg = JSON.parse(event.data);
  // Handle: UI_PATCH, PIPELINE_EVENT, queue ack, errors
};

// Send a text prompt
ws.send(JSON.stringify({
  type: "TEXT_PROMPT",
  intent: "Show me my recent photos"
}));
```

---

## 3. Gateway Server

The gateway is a Bun HTTP server that exposes **3 endpoints** and a **WebSocket upgrade path**.

### HTTP Endpoints

| Method | Path | Purpose | Auth |
|--------|------|---------|------|
| `GET` | `/health` | System health check | None |
| `POST` | `/webhook` | External service webhook ingress | HMAC-SHA256 |
| `GET` | `/*` | Static file server (A2UI dist) | None |
| `GET` | `/ws` | WebSocket upgrade | None |

---

### `GET /health`

Returns system health status.

**Response:**
```json
{
  "ok": true,
  "ws_clients": 2,
  "harness_pid": 12345,
  "model": "qwen3:4b"
}
```

| Field | Type | Description |
|-------|------|-------------|
| `ok` | `boolean` | Gateway is running |
| `ws_clients` | `number` | Active WebSocket connections |
| `harness_pid` | `number` | PID of the OpenCode Harness process |
| `model` | `string` | Active Ollama model name |

---

### `POST /webhook`

External service ingress. Requires HMAC-SHA256 signature.

**Headers:**
```
Content-Type: application/json
x-newos-signature: sha256=<hex digest>
```

**Request Body:**
```json
{
  "intent": "Deploy latest build",
  "context": {
    "space_id": "550e8400-e29b-41d4-a716-446655440000",
    "tags": ["deploy", "ci"]
  }
}
```

**Signature computation:**
```javascript
const crypto = require("crypto");
const body = JSON.stringify(payload);
const secret = process.env.NEWOS_WEBHOOK_SECRET ?? "newos-dev-secret";
const sig = `sha256=${crypto.createHmac("sha256", secret).update(body).digest("hex")}`;
```

**Response (201):**
```json
{ "ok": true }
```

**Response (401):**
```json
{ "ok": false, "error": "invalid_signature" }
```

---

## 4. WebSocket Protocol

All real-time communication flows through `ws://localhost:3210/ws`.

### Connection

```
ws://localhost:3210/ws
# or wss:// if behind TLS proxy
```

On connect, the server replays cached surface state (for reconnection resilience).

### Messages You Send → Gateway

#### Text Prompt

```json
{
  "type": "TEXT_PROMPT",
  "intent": "Show me my recent photos and videos",
  "context": {
    "space_id": "optional-uuid",
    "tags": ["photos", "creative"]
  }
}
```

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `type` | `"TEXT_PROMPT"` | ✅ | Discriminator |
| `intent` | `string` | ✅ | Natural-language user intent |
| `context.space_id` | `uuid` | ❌ | Existing space for follow-ups |
| `context.tags` | `string[]` | ❌ | Classification hints |

#### UI Event (user interaction response)

```json
{
  "type": "UI_EVENT",
  "surface_id": "approval-s1",
  "action": "APPROVE_COMMIT",
  "payload": {}
}
```

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `type` | `"UI_EVENT"` | ✅ | Discriminator |
| `surface_id` | `string` | ✅ | Target surface |
| `action` | `enum` | ✅ | `APPROVE_COMMIT` · `REJECT` · `FORM_SUBMIT` · `SELECT_CANDIDATE` |
| `payload` | `object` | ❌ | Form data or selection |

### Messages You Receive ← Gateway

The gateway sends **4 message types** over the WebSocket:

| Type | Purpose | When |
|------|---------|------|
| **Queue Ack** | Confirmation that prompt was queued | Immediately after sending `TEXT_PROMPT` |
| **`PIPELINE_EVENT`** | Real-time pipeline progress | During job processing |
| **`UI_PATCH`** | Dynamic UI surface update | When the agent renders components |
| **Error** | Gateway-level error | On validation failure |

#### Queue Acknowledgment

```json
{
  "ok": true,
  "queued": "550e8400-e29b-41d4-a716-446655440000",
  "intent": "Show me my recent photos and videos"
}
```

#### Error Response

```json
{
  "ok": false,
  "error": "invalid_message"
}
```

---

## 5. Zod Contracts (All Schemas)

All contracts live in `~/newOS/Core/schemas/` and are importable as `@newos/schemas`.

### JobEnvelope

The universal job format — every input becomes one of these.

```typescript
const JobEnvelopeSchema = z.object({
  id:          z.string().uuid(),
  source:      z.enum(["OMNILINGUAL_ASR", "TEXT_PROMPT", "TRIGGER", "SERVICE"]),
  intent:      z.string(),                         // Canonicalized request
  context: z.object({
    space_id:  z.string().uuid().optional(),        // Existing space UUID
    tags:      z.array(z.string()).default([]),      // Classification hints
  }),
  timestamp:   z.number(),                          // Unix ms
  retry_count: z.number().default(0),
  raw_input:   z.string().optional(),               // Pre-canonicalized text
});
```

### EffectDAG

The planner's output — a topologically-ordered execution plan.

```typescript
const EffectStepSchema = z.object({
  step_id:           z.string(),
  capability_id:     z.string(),                    // References a CapabilityCard
  action:            z.enum(["EXECUTE_TOOL", "WRITE_FILE", "RENDER_UI", "DELEGATE_AGENT"]),
  payload:           z.record(z.unknown()),
  depends_on:        z.array(z.string()),           // Prerequisite step IDs
  requires_approval: z.boolean(),
});

const EffectDAGSchema = z.object({
  plan_id:           z.string().uuid(),
  synthesis_summary: z.string(),                    // Human summary
  steps:             z.array(EffectStepSchema),
});
```

### UIPatch (Gateway → Frontend)

RFC 6902 JSON Patch for dynamic UI updates.

```typescript
const JsonPatchOperationSchema = z.object({
  op:    z.enum(["add", "replace", "remove", "test"]),
  path:  z.string(),                               // JSON Pointer path
  value: z.unknown().optional(),
});

const UIPatchSchema = z.object({
  type:        z.literal("UI_PATCH"),
  surface_id:  z.string(),                          // Target surface
  patch:       z.array(JsonPatchOperationSchema),
  interactive: z.boolean(),                          // Requires user response?
});
```

### UIEvent (Frontend → Gateway)

User interaction events sent back to the core.

```typescript
const UIEventSchema = z.object({
  type:       z.literal("UI_EVENT"),
  surface_id: z.string(),
  action:     z.enum(["APPROVE_COMMIT", "REJECT", "FORM_SUBMIT"]),
  payload:    z.record(z.unknown()).optional(),
});
```

### CapabilityCard

How the Navigator indexes discoverable capabilities.

```typescript
const CapabilityCardSchema = z.object({
  id:                  z.string(),
  kind:                z.enum(["agent", "skill", "plan", "model", "tool",
                               "function", "trigger", "a2ui-component"]),
  name:                z.string(),
  description:         z.string(),
  version:             z.string().optional(),
  tags:                z.array(z.string()).default([]),
  inputs:              z.record(z.unknown()).nullable().optional(),
  outputs:             z.record(z.unknown()).nullable().optional(),
  links:               z.array(z.string()).optional(),
  rlm_heuristic_score: z.number().default(0.5),
  filepath:            z.string(),
});
```

### SearchfsInput / SearchfsOutput

Query and response for the capability search tool.

```typescript
const SearchfsInputSchema = z.object({
  intent:          z.string(),
  kind:            CapabilityKindSchema.optional(),
  tags:            z.array(z.string()).optional(),
  input_requires:  z.string().optional(),
  output_provides: z.string().optional(),
  limit:           z.number().default(10),
});

const SearchfsOutputSchema = z.object({
  results:       z.array(SearchfsResultSchema),     // Ranked CapabilityCards
  total_indexed: z.number(),
  query_time_ms: z.number(),
});
```

### TraceEvent

Append-only execution trace events.

```typescript
const TraceEventSchema = z.object({
  ts:    z.number(),
  event: z.enum([
    "kernel_invoked",    "navigator_started",    "navigator_completed",
    "planner_started",   "planner_completed",    "preflight_ok",
    "preflight_fail",    "step_started",         "step_completed",
    "tool_called",       "file_written",         "approval_requested",
    "approval_received", "jj_committed",         "run_completed",
    "run_failed",        "job_received",         "registry_listed",
    "grep_ran",          "candidates_scored",    "artifact_opened",
    "plan_selected",     "plan_synthesized"
  ]),
}).passthrough();
```

### ASREvent

Real-time speech recognition events from the ASR daemon.

```typescript
const ASREventSchema = z.discriminatedUnion("type", [
  z.object({
    type:      z.literal("partial"),
    text:      z.string(),
    stability: z.number().min(0).max(1),
  }),
  z.object({
    type:       z.literal("final"),
    text:       z.string(),
    language:   z.string().default("en"),
    confidence: z.number().min(0).max(1),
  }),
]);
```

### TriggerDefinition

Trigger artifact schema (used by `triggerd`).

```typescript
const TriggerDefSchema = z.object({
  id:              z.string(),
  kind:            z.literal("trigger"),
  name:            z.string(),
  description:     z.string().optional(),
  source:          z.enum(["fswatch", "cron", "webhook", "manual"]),
  match:           z.string(),                      // Path glob, cron schedule, etc.
  target_agent:    z.string().optional(),
  target_skill:    z.string().optional(),
  intent_template: z.string().optional(),
  policy: z.object({
    dedupe_key:      z.string().optional(),
    rate_limit:      z.string().optional(),
    concurrency_key: z.string().optional(),
  }).optional(),
});
```

---

## 6. Pipeline Event Stream

When a job is processed, the harness broadcasts `PIPELINE_EVENT` messages over the WebSocket. These are the **primary way** your frontend tracks agent progress.

### Event Shape

```typescript
interface PipelineEvent {
  type:      "PIPELINE_EVENT";
  job_id:    string;           // UUID of the job being processed
  phase:     string;           // Pipeline phase
  model?:    string;           // LLM model name used for this phase
  detail:    string;           // Human-readable status message
  response?: string;           // Natural-language response (only on "response"/"done" phases)
}
```

### Phase Lifecycle

A typical job produces events in this order:

| Phase | Meaning | Typical Detail |
|-------|---------|----------------|
| `started` | Job accepted | `Processing "Show me photos"…` |
| `navigate` | Searching capabilities | `Searching capabilities for "…"` → `Found 3 capabilities: …` |
| `plan` | LLM building EffectDAG | `Building EffectDAG for "…"` → `EffectDAG: 2 steps — …` |
| `execute` | Running DAG steps | `Step s1: EXECUTE_TOOL → filesystem-read` → `Step s1 completed ✓` |
| `synthesize` | Generating NL response | `Generating natural language response…` |
| `response` | Response ready | `💬 Response ready` ← **`response` field populated** |
| `done` | Pipeline complete | `Pipeline complete` |
| `error` | Pipeline failed | Error message |

### Frontend Handling Pattern

```javascript
ws.onmessage = (event) => {
  const msg = JSON.parse(event.data);

  if (msg.type === "PIPELINE_EVENT") {
    switch (msg.phase) {
      case "started":    showSpinner();      break;
      case "navigate":   updateStatus(msg);  break;
      case "plan":       updateStatus(msg);  break;
      case "execute":    updateProgress(msg); break;
      case "synthesize": showThinking();     break;
      case "response":   showResponse(msg.response, msg.model); break;
      case "done":       hideSpinner();      break;
      case "error":      showError(msg.detail); break;
    }
  }

  if (msg.type === "UI_PATCH") {
    // Apply JSON Patch to surface state
    applySurfacePatch(msg);
  }

  if (msg.ok !== undefined) {
    // Queue ack or error
    handleAck(msg);
  }
};
```

---

## 7. A2UI Component System

A2UI (Adaptive Agentic UI) is a **server-driven UI** system. The backend sends `UI_PATCH` messages containing component definitions; your frontend renders them dynamically.

### How It Works

1. Backend sends a `UI_PATCH` message
2. Frontend applies RFC 6902 JSON Patch to a surface state object
3. The patched state contains `components[]` — each with a `component` name and `props`
4. Frontend looks up the component in a registry and renders it

### Surface Model

```typescript
type SurfaceComponent = {
  component: string;                // Component name from the registry
  props: Record<string, unknown>;   // Component-specific props
};

type Surface = {
  surface_id: string;
  components: SurfaceComponent[];
  interactive: boolean;             // true = wait for user response
  updated_at: number;
};
```

### Component Registry

The reference implementation registers **6 components**. These correspond to JSON definitions in `~/newOS/Controls/a2ui/`:

| Component ID | File | Props | Purpose |
|---|---|---|---|
| `voice-listen` | `voice-indicator.component.json` | `listening: boolean`, `transcript: string`, `stability: number` | Voice listening indicator + live transcript |
| `media-gallery` | `media-gallery.component.json` | `items: Array<{src, type, title, date}>`, `layout: "grid"\|"list"` | Photo/video/audio gallery grid |
| `ui-confirm` | `confirm-dialog.component.json` | `title: string`, `description: string` | Approval/rejection dialog |
| `ui-clarify-form` | `clarify-form.component.json` | `fields: Array<{name, type, label, required}>` | Dynamic form for missing parameters |
| `diff-viewer` | `diff-viewer.component.json` | `before: string`, `after: string`, `filename: string` | Code/file diff visualization |
| `timeline` | `timeline.component.json` | `events: Array<{ts, event, detail}>` | Trace event timeline |

### UI Patch Examples

**Rendering a confirmation dialog:**
```json
{
  "type": "UI_PATCH",
  "surface_id": "approval-s1",
  "interactive": true,
  "patch": [
    {
      "op": "add",
      "path": "/components/-",
      "value": {
        "component": "ui-confirm",
        "props": {
          "title": "Approval required",
          "description": "Execute filesystem-read on ~/Pictures?"
        }
      }
    }
  ]
}
```

**Rendering a media gallery:**
```json
{
  "type": "UI_PATCH",
  "surface_id": "media-results",
  "interactive": false,
  "patch": [
    {
      "op": "add",
      "path": "/components/-",
      "value": {
        "component": "media-gallery",
        "props": {
          "items": [
            { "src": "/photos/img001.jpg", "type": "image/jpeg", "title": "Sunset", "date": "2026-02-15" },
            { "src": "/videos/clip01.mp4", "type": "video/mp4", "title": "Demo", "date": "2026-02-14" }
          ],
          "layout": "grid"
        }
      }
    }
  ]
}
```

### Sending Events Back

When a user interacts with an interactive surface, send:

```javascript
// Approve
ws.send(JSON.stringify({
  type: "UI_EVENT",
  surface_id: "approval-s1",
  action: "APPROVE_COMMIT"
}));

// Reject
ws.send(JSON.stringify({
  type: "UI_EVENT",
  surface_id: "approval-s1",
  action: "REJECT"
}));

// Submit form data
ws.send(JSON.stringify({
  type: "UI_EVENT",
  surface_id: "clarify-form-123",
  action: "FORM_SUBMIT",
  payload: { directory: "~/Pictures", limit: 20 }
}));
```

### Adding Custom Components

1. Create a JSON definition in `~/newOS/Controls/a2ui/`:
   ```json
   {
     "id": "kanban-board",
     "kind": "a2ui-component",
     "name": "Kanban Board",
     "description": "Drag-and-drop task board",
     "inputs": { "columns": "array", "tasks": "array" },
     "outputs": { "moved_task": "object" }
   }
   ```
2. Register the React component in your `SurfaceRenderer`:
   ```javascript
   const registry = {
     "kanban-board": KanbanBoard,
     // ...existing components
   };
   ```
3. The Controls indexer auto-discovers it within milliseconds.

---

## 8. Controls MCP Tools

The Controls MCP server (`~/newOS/Core/controls-mcp/server.ts`) exposes **4 tools** via the Model Context Protocol. These are primarily invoked by the agent, but can be called directly for debugging or custom integration.

### `searchfs`

Search the Controls capability index.

```typescript
// Input
{
  intent: "find photo viewer",      // Natural language query
  kind?: "tool",                     // Optional filter
  tags?: ["media"],                  // Optional tag filter
  input_requires?: "path",          // Required input key
  output_provides?: "thumbnails",   // Required output key
  limit?: 10                        // Max results
}

// Output
{
  results: [
    {
      id: "media-gallery",
      kind: "a2ui-component",
      name: "Media Gallery",
      description: "Grid display for photos/videos/audio",
      inputs: { items: "array" },
      outputs: { selected: "object" },
      filepath: "~/newOS/Controls/a2ui/media-gallery.component.json",
      relevance_score: 0.92,
      tags: ["media", "photos"]
    }
  ],
  total_indexed: 42,
  query_time_ms: 1.3
}
```

### `controls_promote`

Write a new capability artifact into Controls (used by the Gardener).

```typescript
// Input
{
  relative_path: "skills/new-skill/SKILL.md",
  artifact_content: "---\nid: new-skill\nkind: skill\n..."
}

// Output
{ text: "promoted:skills/new-skill/SKILL.md" }
```

### `trigger_resolve`

Resolve trigger definitions from `Controls/triggers/`.

```typescript
// Input
{ trigger_id?: "morning-briefing" }

// Output: array of matching CapabilityCards
```

### `trace_index`

Feed execution valence into the RLM scoring system.

```typescript
// Input
{
  capability_id: "filesystem-read",
  valence: 1     // +1 success, -1 failure
}

// Output
{ score: 0.72, uses: 15, last_used: 1739789123456 }
```

---

## 9. ASR / Voice Interface

The ASR daemon (`asrd`) provides real-time speech recognition.

### Architecture

```
Microphone → asrd (Unix socket) → Gateway → WebSocket → Frontend
                asr.sock                     /ws
```

### Socket Path
```
~/.newos/run/asr.sock
```

### Event Flow (for UI rendering)

1. `asrd` emits **partial** events as speech is recognized
2. Gateway bridges these to WebSocket clients
3. Frontend shows live transcript with confidence indicator
4. On `final` event, canonicalizer runs, and a `JobEnvelope` is created

### ASR Events

```json
// Partial (streaming)
{ "type": "partial", "text": "Show me my", "stability": 0.7 }

// Final
{ "type": "final", "text": "Show me my recent photos and videos", "language": "en", "confidence": 0.95 }
```

### Voice UI Pattern

```javascript
ws.onmessage = (event) => {
  const msg = JSON.parse(event.data);
  
  if (msg.type === "partial") {
    updateTranscript(msg.text, msg.stability);
    showListeningIndicator(true);
  }
  
  if (msg.type === "final") {
    finalizeTranscript(msg.text);
    showListeningIndicator(false);
  }
};
```

---

## 10. Filesystem & IPC Topology

### Unix Domain Socket Map

| Socket | Purpose | Protocol |
|--------|---------|----------|
| `~/.newos/run/asr.sock` | ASR daemon → Gateway | JSONL (partial + final) |
| `~/.newos/run/ui.sock` | Harness ↔ Gateway UI bridge | JSONL (UI_PATCH, UI_EVENT, PIPELINE_EVENT) |
| `~/.newos/run/gateway.sock` | Worker → Harness (job dispatch) | JSONL (JobEnvelope) |

### Filesystem Queue

All jobs pass through a filesystem-based state machine:

```
~/.newos/queue/
├── ready/     ← Pending jobs (JSON files)
├── running/   ← Currently processing (atomic rename from ready/)
├── done/      ← Completed jobs
└── dead/      ← Failed jobs (with .error.json)
```

**Retry policy:** Automatic retry up to 3 times. After 3 failures → `dead/`.

**Stale recovery:** Jobs in `running/` older than 5 minutes are reclaimed to `ready/`.

### Log Files

All daemons write structured JSONL logs:

```
~/.newos/logs/
├── gateway.jsonl              # Gateway HTTP/WS events
├── gateway-worker.jsonl       # Queue worker events
├── gateway-ws-bridge.jsonl    # ui.sock bridge events
├── opencode-harness.jsonl     # Pipeline execution logs
├── opencode-kernel.jsonl      # Committer step logs
├── controls-mcp.jsonl         # searchfs queries, promotions
└── triggerd.jsonl             # Trigger daemon events
```

### Execution Traces

Per-job traces stored in the Store:

```
~/newOS/Store/Stream/<job-uuid>/trace.jsonl
```

Each line is a `TraceEvent` — inspect these for debugging or building trace visualizers.

### Controls Directory

The evolving capability layer:

```
~/newOS/Controls/
├── agents/         # Agent persona definitions (.agent.md)
├── models/         # Model routing rules
├── skills/         # OpenCode SKILL.md files (20 skills)
│   ├── voice-listen/
│   ├── voice-commit/
│   ├── ui-confirm/
│   ├── ui-clarify-form/
│   ├── searchfs-query/
│   ├── safe-execute/
│   ├── session-commit/
│   ├── session-write/
│   ├── ui-render/
│   ├── ui-respond/
│   ├── text-ingest/
│   ├── voice-ingest/
│   ├── job-intake/
│   ├── queue-worker/
│   ├── ui-bridge/
│   ├── controls-promote/
│   ├── gardener-evaluate/
│   ├── trace-index/
│   ├── trace-scan/
│   └── trigger-resolve/
├── programs/       # Executable TS/Python functions
├── tools/          # MCP tool definitions
├── a2ui/           # A2UI component catalogue (6 JSON defs)
├── workflows/      # Deterministic DAG plans
└── triggers/       # Filesystem/cron/webhook trigger defs
```

### Store Hierarchy

```
~/newOS/Store/
├── Community/      # Community domain sessions
├── Identity/       # Identity domain sessions
├── Stream/         # Active execution traces (per job UUID)
└── Telos/          # Purpose/goals domain sessions
```

---

## 11. Building a Custom Frontend

### Minimal Integration (3 files)

#### `ws-client.ts` — Reconnecting WebSocket

```typescript
export class NewOSClient {
  private ws: WebSocket | null = null;
  private handlers: {
    onPipelineEvent?: (event: PipelineEvent) => void;
    onUIPatch?: (patch: UIPatchMessage) => void;
    onQueued?: (ack: { queued: string; intent: string }) => void;
    onError?: (error: string) => void;
    onConnect?: () => void;
    onDisconnect?: () => void;
  };

  constructor(
    private url = "ws://localhost:3210/ws",
    handlers = {}
  ) {
    this.handlers = handlers;
  }

  connect(): void {
    this.ws = new WebSocket(this.url);
    this.ws.onopen = () => this.handlers.onConnect?.();
    this.ws.onclose = () => {
      this.handlers.onDisconnect?.();
      setTimeout(() => this.connect(), 1000);
    };
    this.ws.onmessage = (ev) => this.route(JSON.parse(ev.data));
  }

  private route(msg: any): void {
    if (msg.type === "PIPELINE_EVENT") this.handlers.onPipelineEvent?.(msg);
    else if (msg.type === "UI_PATCH") this.handlers.onUIPatch?.(msg);
    else if (msg.ok === true && msg.queued) this.handlers.onQueued?.(msg);
    else if (msg.ok === false) this.handlers.onError?.(msg.error);
  }

  sendPrompt(intent: string, context?: { space_id?: string; tags?: string[] }): void {
    this.ws?.send(JSON.stringify({ type: "TEXT_PROMPT", intent, context }));
  }

  sendUIEvent(surface_id: string, action: string, payload?: object): void {
    this.ws?.send(JSON.stringify({ type: "UI_EVENT", surface_id, action, payload }));
  }
}
```

#### `surface-manager.ts` — Surface state management

```typescript
import { applyPatch } from "fast-json-patch"; // npm i fast-json-patch

interface Surface {
  surface_id: string;
  components: Array<{ component: string; props: Record<string, any> }>;
  interactive: boolean;
  updated_at: number;
}

export class SurfaceManager {
  private surfaces = new Map<string, Surface>();

  apply(msg: UIPatchMessage): Surface {
    let surface = this.surfaces.get(msg.surface_id) ?? {
      surface_id: msg.surface_id,
      components: [],
      interactive: msg.interactive,
      updated_at: Date.now()
    };
    const patched = applyPatch(structuredClone(surface), msg.patch, true, false);
    surface = { ...patched.newDocument, interactive: msg.interactive, updated_at: Date.now() };
    this.surfaces.set(msg.surface_id, surface);
    return surface;
  }

  list(): Surface[] {
    return [...this.surfaces.values()].sort((a, b) => b.updated_at - a.updated_at);
  }
}
```

### React Hook Example

```tsx
function useNewOS() {
  const [connected, setConnected] = useState(false);
  const [surfaces, setSurfaces] = useState<Surface[]>([]);
  const [pipeline, setPipeline] = useState<PipelineEvent[]>([]);
  const [response, setResponse] = useState<string | null>(null);
  const clientRef = useRef<NewOSClient>();
  const managerRef = useRef(new SurfaceManager());

  useEffect(() => {
    const client = new NewOSClient("ws://localhost:3210/ws", {
      onConnect: () => setConnected(true),
      onDisconnect: () => setConnected(false),
      onPipelineEvent: (ev) => {
        setPipeline(prev => [...prev, ev]);
        if (ev.response) setResponse(ev.response);
      },
      onUIPatch: (msg) => {
        managerRef.current.apply(msg);
        setSurfaces(managerRef.current.list());
      },
    });
    client.connect();
    clientRef.current = client;
  }, []);

  const send = (intent: string) => {
    setResponse(null);
    setPipeline([]);
    clientRef.current?.sendPrompt(intent);
  };

  return { connected, surfaces, pipeline, response, send };
}
```

### Framework-Agnostic Checklist

1. **Connect** to `ws://localhost:3210/ws`
2. **Send** `TEXT_PROMPT` messages with user input
3. **Listen** for `PIPELINE_EVENT` to show progress (phases: started → navigate → plan → execute → synthesize → response → done)
4. **Listen** for `UI_PATCH` to render dynamic surfaces (apply JSON Patch, look up components in registry)
5. **Send** `UI_EVENT` when user interacts with interactive surfaces (approve, reject, form submit)
6. **Poll** `GET /health` for health monitoring
7. **Optionally** send webhook via `POST /webhook` from external services

---

## 12. Reference Implementation Walkthrough

The built-in A2UI frontend at `~/newOS/Core/a2ui/` demonstrates the full integration:

### File Map

| File | Purpose |
|------|---------|
| `src/App.tsx` | Main app — prompt bar, activity feed, response card, surface rendering |
| `src/ws-client.ts` | `ReconnectingWsClient` — auto-reconnect WebSocket with 1s retry |
| `src/surface-manager.ts` | `SurfaceManager` — applies JSON patches, LRU evicts old surfaces |
| `src/patch-engine.ts` | `applySurfacePatch()` — wraps `fast-json-patch` library |
| `src/types.ts` | TypeScript types for `Surface`, `SurfaceComponent`, `UIPatchMessage` |
| `src/SurfaceRenderer.tsx` | Component router — maps `component` name → React component |
| `src/components/VoiceListen.tsx` | Voice listening indicator + transcript |
| `src/components/MediaGallery.tsx` | Photo/video/audio grid |
| `src/components/UIConfirm.tsx` | Approve/reject dialog |
| `src/components/UIClarifyForm.tsx` | Dynamic form builder |
| `src/components/DiffViewer.tsx` | Code diff display |
| `src/components/Timeline.tsx` | Trace event timeline |

### Data Flow Summary

```
User types prompt
  → ws.send({ type: "TEXT_PROMPT", intent: "..." })
  → Gateway canonicalizes + creates JobEnvelope
  → Enqueues to ~/.newos/queue/ready/
  → Worker claims job → dispatches to Harness via gateway.sock
  → Harness runs Navigate → Plan → Commit → Synthesize
  → Each phase broadcasts PIPELINE_EVENT through ui.sock → Gateway → ws clients
  → Committer may send UI_PATCH for approval surfaces
  → User approves (UI_EVENT) → Committer continues
  → Synthesizer produces natural-language response
  → Final PIPELINE_EVENT (phase: "done", response: "...")
  → Frontend displays response
```

---

## Quick Reference Card

### Touchpoints for Human Interaction

| Touchpoint | Direction | Protocol | Path |
|---|---|---|---|
| Text prompt | Human → System | WebSocket JSON | `ws://localhost:3210/ws` |
| Voice input | Human → System | ASR daemon | `~/.newos/run/asr.sock` |
| Approval dialog | System → Human → System | UI_PATCH / UI_EVENT | WebSocket |
| Clarify form | System → Human → System | UI_PATCH / UI_EVENT | WebSocket |
| Media gallery | System → Human | UI_PATCH | WebSocket |
| Pipeline progress | System → Human | PIPELINE_EVENT | WebSocket |
| Health check | Human → System | HTTP GET | `/health` |
| Webhook trigger | External → System | HTTP POST | `/webhook` |
| Manual trigger | Human → System | File drop | `~/newOS/Controls/triggers/` |
| Component browse | Human → System | Filesystem | `~/newOS/Controls/a2ui/` |

### Environment Variables

| Variable | Default | Purpose |
|---|---|---|
| `OLLAMA_MODEL` | `qwen3:4b` | Ollama model for Navigator/Planner/Synthesizer |
| `OLLAMA_BASE_URL` | `http://localhost:11434` | Ollama API base URL |
| `NEWOS_WEBHOOK_SECRET` | `newos-dev-secret` | HMAC secret for webhook auth |
| `NEWOS_MOCK_LLM` | `0` | Set to `1` for mock adapter (no LLM required) |
| `HOME` | (system) | Home directory (all paths relative to this) |
