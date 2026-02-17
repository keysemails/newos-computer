# Parallelism & Sequentialism Meta-Planner — Specification

**Version:** 1.0  
**Date:** 2026-02-17  
**Supersedes:** `Controls/skills/parallel-executor/SKILL.md` (absorbed and expanded)

> [!IMPORTANT]
> This specification extends the Core pipeline (Module 2) and adds new Controls-layer
> capabilities. It follows the invariance rules: **Core changes are minimal and frozen**;
> all intelligence growth happens through new Controls artifacts.

---

## 1. Problem Statement

The current pipeline is **fully sequential** at two levels:

1. **Gateway Worker** — processes one `JobEnvelope` at a time (polling `ready/` every 300ms)
2. **Committer** — executes EffectDAG steps in a `for`-loop despite having `topoSort()`

The existing `parallel-executor` skill (Controls) describes a parallel algorithm but has **no implementation** and is not invoked by the pipeline. Meanwhile, OpenCode natively provides:

- **SSE event streaming** (`message.part.updated`) — token-level real-time output
- **Subagent parallelism** (built-in `General` agent) — "run multiple units of work in parallel"
- **Plugin event hooks** (`tool.execute.before/after`, `session.idle`, etc.)
- **`session.prompt()` / `prompt_async`** — SDK-level session management

The meta-planner bridges the gap: it decides **what runs in parallel, what runs sequentially, and when to stream feedback** — using OpenCode's native infrastructure rather than custom code.

---

## 2. Architecture Position

```
┌─────────────────────────────────────────────────────────────────┐
│  CORE — frozen engine                                           │
│                                                                 │
│  Gateway → Harness → Navigator → Planner → META-PLANNER →      │
│                                             ↙        ↘         │
│                                    Committer(seq)  Committer(par)│
│                                             ↘        ↙         │
│                                           Synthesizer → A2UI    │
└─────────────────────────────────────────────────────────────────┘
```

The meta-planner sits **between Planner and Committer** in the pipeline. It receives the raw `EffectDAG` and annotates it with execution strategy metadata before the Committer acts on it.

### Pipeline Position (updated)

```mermaid
graph LR
    JOB[JobEnvelope] --> NAV[Navigator<br/>Qwen 1.5B]
    NAV -->|"CapabilityCard[]"| PLAN[Planner<br/>Frontier Model]
    PLAN -->|EffectDAG| META[Meta-Planner<br/>Deterministic]
    META -->|AnnotatedDAG| COMMIT[Committer]
    COMMIT -->|results| SYNTH[Synthesizer<br/>Frontier Model]
    SYNTH -->|response| UI[A2UI]
    COMMIT -->|trace| STORE[Store/Stream]
    
    style META fill:#6b3fa0,stroke:#9b6fd0,color:#fff
```

> [!NOTE]
> The meta-planner is **deterministic** — no LLM inference. It uses graph analysis
> (topological sort, dependency resolution) to make execution strategy decisions.
> This means it adds negligible latency (<1ms).

---

## 3. Core Change: AnnotatedDAG Schema

The meta-planner enriches the EffectDAG with execution annotations. This is the **only Core schema change**.

### 3.1 New Schema (`AnnotatedDAGSchema`)

```typescript
import { z } from "zod";

export const ExecutionStrategySchema = z.enum([
  "sequential",     // steps run one after another
  "parallel",       // steps run concurrently via Promise.all()
  "streaming",      // step output is streamed to A2UI in real-time
]);

export const ExecutionLayerSchema = z.object({
  layer_index: z.number(),
  strategy: ExecutionStrategySchema,
  step_ids: z.array(z.string()),
  max_concurrency: z.number().default(4),
  feedback_policy: z.enum([
    "silent",        // no UI feedback during execution
    "phase",         // emit phase-level events only
    "streaming",     // stream tokens / progress to A2UI
  ]).default("phase"),
});

export const AnnotatedDAGSchema = z.object({
  plan_id: z.string().uuid(),
  synthesis_summary: z.string(),
  steps: z.array(z.object({
    step_id: z.string(),
    capability_id: z.string(),
    action: z.enum(["EXECUTE_TOOL", "WRITE_FILE", "RENDER_UI", "DELEGATE_AGENT"]),
    payload: z.record(z.any()),
    depends_on: z.array(z.string()),
    requires_approval: z.boolean(),
  })),
  // ─── Meta-planner annotations ───
  execution_plan: z.object({
    layers: z.array(ExecutionLayerSchema),
    estimated_parallelism_factor: z.number(),
    estimated_duration_ms: z.number().optional(),
    strategy_rationale: z.string(),
  }),
});

export type AnnotatedDAG = z.infer<typeof AnnotatedDAGSchema>;
```

### 3.2 Relationship to EffectDAG

The `AnnotatedDAG` is a **strict superset** of `EffectDAG`. The original schema is untouched — the meta-planner only adds the `execution_plan` field. The Committer reads `execution_plan.layers` to decide how to dispatch steps.

---

## 4. Meta-Planner Algorithm

The meta-planner is a **pure function** in Core. No LLM. No side-effects.

```
annotateDAG(dag: EffectDAG): AnnotatedDAG
```

### 4.1 Step-by-step

1. **Build adjacency graph** from `depends_on` arrays
2. **Topological sort** into layers (Kahn's algorithm)
3. **Classify each layer**:
   - Layer size = 1 → `sequential`
   - Layer size > 1 → `parallel`
   - Layer contains `RENDER_UI` step → `streaming` (feedback visible to user)
   - Layer contains `requires_approval: true` → `sequential` (must pause for human)
4. **Assign feedback policy** per layer:
   - First layer → `streaming` (user should see immediate activity)
   - `RENDER_UI` layers → `streaming`
   - Middle `EXECUTE_TOOL` layers → `phase` (just emit phase-level event)
   - Final layer before synthesis → `streaming`
5. **Cap concurrency**: `max_concurrency = min(layer_size, 4)`
6. **Calculate parallelism factor**: `total_steps / layers.length`
7. **Generate rationale**: Human-readable explanation for tracing

### 4.2 Decision Matrix

| Layer Property | Strategy | Feedback | Rationale |
|----------------|----------|----------|-----------|
| Single step, no approval | `sequential` | `phase` | Nothing to parallelize |
| Single step, `requires_approval` | `sequential` | `streaming` | Must pause and show approval UI |
| Multiple independent steps | `parallel` | `phase` | Run concurrently, report phase change |
| Multiple steps, first layer | `parallel` | `streaming` | Give user immediate visual activity |
| Contains `RENDER_UI` | `streaming` | `streaming` | User needs to see the result |
| Contains `DELEGATE_AGENT` | `parallel` | `streaming` | Subagents can run in parallel; show progress |

### 4.3 Example

**Input EffectDAG:**
```
s1: EXECUTE_TOOL filesystem-read  (depends_on: [])
s2: EXECUTE_TOOL http-fetch       (depends_on: [])
s3: EXECUTE_TOOL image-resize     (depends_on: [s1])
s4: RENDER_UI    media-gallery    (depends_on: [s1, s2, s3])
```

**Output AnnotatedDAG `execution_plan`:**
```json
{
  "layers": [
    {
      "layer_index": 0,
      "strategy": "parallel",
      "step_ids": ["s1", "s2"],
      "max_concurrency": 2,
      "feedback_policy": "streaming"
    },
    {
      "layer_index": 1,
      "strategy": "sequential",
      "step_ids": ["s3"],
      "max_concurrency": 1,
      "feedback_policy": "phase"
    },
    {
      "layer_index": 2,
      "strategy": "streaming",
      "step_ids": ["s4"],
      "max_concurrency": 1,
      "feedback_policy": "streaming"
    }
  ],
  "estimated_parallelism_factor": 1.33,
  "strategy_rationale": "Layer 0: s1,s2 share no dependencies → parallel. Layer 1: s3 depends on s1 only → sequential. Layer 2: s4 is RENDER_UI → streaming."
}
```

---

## 5. Committer Changes (Core)

The Committer's `commitDAG()` function changes from a flat `for`-loop to layer-based dispatch:

```typescript
async function commitAnnotatedDAG(
  dag: AnnotatedDAG,
  ctx: CommitContext
): Promise<void> {
  for (const layer of dag.execution_plan.layers) {
    const steps = layer.step_ids.map(id => 
      dag.steps.find(s => s.step_id === id)!
    );

    // Emit feedback based on policy
    if (layer.feedback_policy !== "silent") {
      ctx.emit({
        phase: "execute",
        detail: `Layer ${layer.layer_index}: ${layer.strategy} — ${steps.map(s => s.capability_id).join(", ")}`,
      });
    }

    if (layer.strategy === "parallel") {
      // OpenCode General subagent pattern
      const semaphore = new Semaphore(layer.max_concurrency);
      await Promise.all(steps.map(step =>
        semaphore.acquire().then(() =>
          executeStep(step, ctx).finally(() => semaphore.release())
        )
      ));
    } else {
      // Sequential or streaming
      for (const step of steps) {
        await executeStep(step, ctx);
      }
    }
  }
}
```

### 5.1 Fallback Behavior

If the EffectDAG has no `execution_plan` (legacy / missing meta-planner), the Committer falls back to the current sequential `for`-loop. This preserves backward compatibility.

---

## 6. OpenCode SDK Integration

The meta-planner leverages OpenCode's native features instead of reimplementing them:

### 6.1 Event Streaming → A2UI

| OpenCode Event | Maps To | A2UI Behavior |
|----------------|---------|---------------|
| `session.created` | Job acknowledged | Console: "Processing…" |
| `message.part.updated` | Token streaming | Console: live typewriter of LLM output |
| `tool.execute.before` | Step started | Console: "Running filesystem-read…" |
| `tool.execute.after` | Step completed | Console: "✓ filesystem-read (120ms)" |
| `session.idle` | Pipeline done | Fade console, show response |
| `session.error` | Pipeline error | Console: error message |

### 6.2 Parallel Subagent Execution

For `DELEGATE_AGENT` steps in a parallel layer, use OpenCode's native `General` subagent:

```typescript
// Each DELEGATE_AGENT step creates a child session
const childSession = await client.session.create({
  body: { parentID: parentSession.id }
});

await client.session.prompt({
  path: { id: childSession.id },
  body: {
    agent: step.payload.agent_id,
    parts: [{ type: "text", text: step.payload.intent }],
  }
});
```

Multiple `DELEGATE_AGENT` steps in the same layer run as concurrent child sessions.

### 6.3 Feedback Bridge (Plugin)

A newOS OpenCode plugin bridges OpenCode events to the existing `ui.sock` / WebSocket pipeline:

```typescript
// .opencode/plugins/newos-feedback.ts
export const NewOSFeedbackPlugin = async ({ client }) => ({
  event: async ({ event }) => {
    // Forward relevant events to Gateway's ui.sock
    const mapped = mapOpenCodeEventToPipelineEvent(event);
    if (mapped) broadcastToUi(mapped);
  },
  "tool.execute.before": async (input) => {
    broadcastToUi({
      type: "PIPELINE_EVENT",
      phase: "step_started",
      detail: `Running ${input.tool}…`,
    });
  },
  "tool.execute.after": async (input) => {
    broadcastToUi({
      type: "PIPELINE_EVENT",
      phase: "step_completed",
      detail: `✓ ${input.tool}`,
    });
  },
});
```

---

## 7. Controls Artifacts

The following capabilities are added to `Controls/` to support the meta-planner:

### 7.1 Skill: `dag-annotate` (replaces `parallel-executor`)

```
Controls/skills/dag-annotate/SKILL.md
```

```yaml
---
name: dag-annotate
description: >
  Analyzes an EffectDAG's dependency graph and annotates it with execution
  strategy metadata: parallel layers, sequential chains, streaming points,
  and feedback policies. Pure graph analysis, no LLM inference.
tags: [orchestration, parallel, sequential, dag, performance]
inputs:
  dag: EffectDAG
outputs:
  annotated_dag: AnnotatedDAG
  parallelism_factor: number
---
```

### 7.2 Skill: `feedback-stream` (NEW)

```
Controls/skills/feedback-stream/SKILL.md
```

```yaml
---
name: feedback-stream
description: >
  Streams real-time execution feedback to the A2UI during pipeline execution.
  Uses OpenCode's native SSE event system to forward token-level output,
  tool execution events, and phase transitions to the web UI.
tags: [feedback, streaming, a2ui, real-time]
inputs:
  session_id: string
  feedback_policy: string
outputs:
  events_forwarded: number
---
```

### 7.3 Tool: `opencode-session` (NEW)

```
Controls/tools/opencode-session.tool.md
```

```yaml
---
id: opencode-session
kind: tool
name: OpenCode Session
description: >
  Manages OpenCode SDK sessions — create, prompt, subscribe to events,
  and abort. Thin wrapper around @opencode-ai/sdk client methods.
tags: [opencode, session, sdk]
inputs:
  action: string
  session_id: string
  prompt: string
outputs:
  session: object
  events: array
type: local
side_effects: [llm-call]
auth_required: false
safe_mode: Read-only session queries.
command: opencode-sdk
---
```

### 7.4 A2UI Component: `execution-progress` (NEW)

```
Controls/a2ui/execution-progress.component.json
```

```json
{
  "id": "execution-progress",
  "kind": "a2ui-component",
  "name": "Execution Progress",
  "description": "Visualizes AnnotatedDAG execution: shows layers, parallel/sequential indicators, step status, and real-time streaming output.",
  "tags": ["execution", "progress", "dag", "parallel"],
  "props": {
    "layers": { "type": "array" },
    "current_layer": { "type": "number" },
    "step_statuses": { "type": "object" },
    "streaming_output": { "type": "string" }
  },
  "events": ["step-click", "abort"]
}
```

---

## 8. Trace Events

Following the Store trace event convention:

```
meta_planner_invoked         — dag.plan_id, step_count, layer_count
meta_planner_strategy        — layers[], parallelism_factor, rationale
parallel_layer_started       — layer_index, step_count, strategy
parallel_step_dispatched     — step_id, capability_id
parallel_step_completed      — step_id, duration_ms, status
parallel_layer_completed     — layer_index, duration_ms
sequential_step_started      — step_id, capability_id
sequential_step_completed    — step_id, duration_ms
feedback_stream_started      — session_id, feedback_policy
feedback_event_forwarded     — event_type, target
execution_plan_completed     — total_duration_ms, parallelism_achieved
```

---

## 9. Implementation Plan

### Phase 1: Core Meta-Planner (deterministic, no OpenCode SDK)
- Add `AnnotatedDAGSchema` to `Core/store/schemas.ts`
- Implement `annotateDAG()` as a pure function in `Core/opencode-kernel/meta-planner.ts`
- Modify `harness.ts` to call `annotateDAG()` between Planner and Committer
- Modify `committer.ts` to read `execution_plan.layers` for layer-based dispatch
- Add fallback: if no `execution_plan`, use current sequential behavior

### Phase 2: Controls Artifacts
- Create `Controls/skills/dag-annotate/SKILL.md`
- Create `Controls/skills/feedback-stream/SKILL.md`
- Create `Controls/tools/opencode-session.tool.md`
- Create `Controls/a2ui/execution-progress.component.json`
- Remove `Controls/skills/parallel-executor/SKILL.md` (superseded)

### Phase 3: OpenCode SDK Integration
- Install `@opencode-ai/sdk` in `Core/opencode-kernel/`
- Create `Core/opencode-kernel/opencode-bridge.ts` — thin SDK wrapper
- Create `.opencode/plugins/newos-feedback.ts` — event bridge plugin
- Wire `session.prompt()` for LLM calls instead of raw HTTP

### Phase 4: A2UI Feedback
- Add `execution-progress` component rendering in `App.tsx`
- Wire OpenCode SSE events → WebSocket → A2UI console
- Add sound effects via Web Audio API (tied to `tool.execute.after` events)

### Verification
- Unit test `annotateDAG()` with various DAG topologies
- Integration test: submit a multi-step EffectDAG and verify parallel execution via trace events
- Manual test: voice prompt → observe real-time streaming feedback in A2UI
