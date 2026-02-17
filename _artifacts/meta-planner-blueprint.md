# Meta-Planner Integration — Claude Code Mission Blueprint

**Mission:** Integrate the parallelism/sequentialism meta-planner, install ecosystem plugins, wire OpenCode SDK event streaming, and create Controls artifacts.

**Working directory:** `~/Desktop/Workspaces/newos-computer/newOS/Core/`

---

## Context Files (READ THESE FIRST)

Before making any changes, read these files in order to understand the architecture:

1. `~/Desktop/Workspaces/newos-computer/_artifacts/newOS-architecture.md` — canonical system architecture
2. `~/Desktop/Workspaces/newos-computer/_artifacts/controls-registry-guide.md` — naming conventions for Controls artifacts
3. `~/Desktop/Workspaces/newos-computer/_artifacts/parallelism-meta-planner-spec.md` — the meta-planner spec
4. `~/Desktop/Workspaces/newos-computer/_artifacts/ecosystem-plugin-candidates.md` — plugins to install
5. `~/Desktop/Workspaces/newos-computer/_artifacts/opencode-native-features-audit.md` — OpenCode SDK capabilities

Then read these existing source files to understand the codebase:

6. `Core/schemas/effect-dag.ts` — the `EffectDAGSchema` and `EffectStepSchema` Zod schemas
7. `Core/schemas/index.ts` — schema barrel exports
8. `Core/opencode-kernel/committer.ts` — current sequential `commitDAG()` with `topoSort()`
9. `Core/opencode-kernel/committer.test.ts` — existing test (bun:test)
10. `Core/opencode-kernel/harness.ts` — pipeline: Navigate→Plan→Commit→Synthesize
11. `Core/opencode-kernel/package.json` — dependencies
12. `Core/opencode-kernel/opencode.json` — OpenCode config (plugins go here)
13. `Core/opencode.json` — root-level OpenCode config (plugins go here too)

---

## Task 1: Add AnnotatedDAG Schema

**File:** `Core/schemas/annotated-dag.ts` [NEW]

Create a new schema file following the pattern in `effect-dag.ts`:

```typescript
import { z } from "zod";
import { EffectStepSchema, EffectDAGSchema } from "./effect-dag";

export const ExecutionStrategySchema = z.enum([
  "sequential",
  "parallel",
  "streaming",
]);

export const FeedbackPolicySchema = z.enum([
  "silent",
  "phase",
  "streaming",
]);

export const ExecutionLayerSchema = z.object({
  layer_index: z.number().describe("Zero-based layer position"),
  strategy: ExecutionStrategySchema.describe("How steps in this layer execute"),
  step_ids: z.array(z.string()).describe("Step IDs in this layer"),
  max_concurrency: z.number().default(4).describe("Max parallel tasks"),
  feedback_policy: FeedbackPolicySchema.default("phase").describe("UI feedback level"),
});

export const ExecutionPlanSchema = z.object({
  layers: z.array(ExecutionLayerSchema).describe("Ordered execution layers"),
  estimated_parallelism_factor: z.number().describe("total_steps / layer_count"),
  estimated_duration_ms: z.number().optional(),
  strategy_rationale: z.string().describe("Human-readable explanation"),
});

export const AnnotatedDAGSchema = EffectDAGSchema.extend({
  execution_plan: ExecutionPlanSchema.optional().describe(
    "Meta-planner execution annotations. If absent, Committer falls back to sequential."
  ),
});

export type ExecutionStrategy = z.infer<typeof ExecutionStrategySchema>;
export type FeedbackPolicy = z.infer<typeof FeedbackPolicySchema>;
export type ExecutionLayer = z.infer<typeof ExecutionLayerSchema>;
export type ExecutionPlan = z.infer<typeof ExecutionPlanSchema>;
export type AnnotatedDAG = z.infer<typeof AnnotatedDAGSchema>;
```

**File:** `Core/schemas/index.ts` [MODIFY]

Add the new exports:

```typescript
export * from "./annotated-dag";
```

---

## Task 2: Create the Meta-Planner Pure Function

**File:** `Core/opencode-kernel/meta-planner.ts` [NEW]

This is a **deterministic pure function** — no LLM, no side-effects, no I/O. It receives an `EffectDAG` and returns an `AnnotatedDAG`.

Implement the algorithm exactly as specified in `parallelism-meta-planner-spec.md` Section 4:

1. **Build adjacency graph** from `depends_on`
2. **Topological sort into layers** using Kahn's algorithm (group nodes with same depth into same layer)
3. **Classify each layer's strategy:**
   - Size 1 → `sequential`
   - Size > 1 → `parallel`
   - Contains `RENDER_UI` → `streaming`
   - Contains `requires_approval: true` → force `sequential`
4. **Assign feedback policy:**
   - First layer → `streaming`
   - `RENDER_UI` layers → `streaming`
   - Middle `EXECUTE_TOOL` layers → `phase`
   - Last layer → `streaming`
5. **Cap concurrency:** `min(layer_size, 4)`
6. **Calculate parallelism factor:** `total_steps / layers.length`
7. **Generate rationale string**

The function signature must be:

```typescript
import type { EffectDAG } from "@newos/schemas";
import type { AnnotatedDAG } from "@newos/schemas";

export function annotateDAG(dag: EffectDAG): AnnotatedDAG;
```

**IMPORTANT:** Reuse the existing `topoSort()` logic from `committer.ts` but **do not duplicate it**. Instead:
- Extract the `topoSort()` function from `committer.ts` into a shared utility (or import from meta-planner)
- The meta-planner needs a **layered** topoSort (group by depth level), not a flat one
- Keep the existing flat topoSort in committer for backward compat, or refactor both to use the layered version

---

## Task 3: Wire Meta-Planner into Pipeline

**File:** `Core/opencode-kernel/harness.ts` [MODIFY]

In the `processJob()` function, add the meta-planner call **between Planner and Committer**:

```typescript
// After: EffectDAGSchema.parse(dag);
// Before: commitDAG(dag, { ... });

// ─── Meta-Planner (deterministic, <1ms) ───
import { annotateDAG } from "./meta-planner";
const annotated = annotateDAG(dag);
emit({
  phase: "meta-plan",
  detail: `Strategy: ${annotated.execution_plan?.layers.length} layers, parallelism=${annotated.execution_plan?.estimated_parallelism_factor.toFixed(2)}`
});
await appendTrace(envelope.id, {
  ts: Date.now(),
  event: "meta_planner_invoked",
  layer_count: annotated.execution_plan?.layers.length,
  parallelism_factor: annotated.execution_plan?.estimated_parallelism_factor
});
```

Then pass `annotated` (instead of `dag`) to `commitDAG()`.

---

## Task 4: Upgrade Committer for Layer-Based Execution

**File:** `Core/opencode-kernel/committer.ts` [MODIFY]

Modify `commitDAG()` to support both the old `EffectDAG` (backward compat) and the new `AnnotatedDAG`:

1. Change the input type to accept `AnnotatedDAG | EffectDAG`
2. If `execution_plan` is present, use layer-based dispatch
3. If `execution_plan` is absent, fall back to the current sequential for-loop

For parallel layers, use `Promise.all()` with a simple semaphore:

```typescript
class Semaphore {
  private queue: (() => void)[] = [];
  private running = 0;
  constructor(private max: number) {}
  async acquire() {
    if (this.running >= this.max) {
      await new Promise<void>(r => this.queue.push(r));
    }
    this.running++;
  }
  release() {
    this.running--;
    this.queue.shift()?.();
  }
}
```

The layer loop should look like:

```typescript
if (annotated.execution_plan) {
  for (const layer of annotated.execution_plan.layers) {
    const steps = layer.step_ids.map(id => dag.steps.find(s => s.step_id === id)!);
    
    if (layer.feedback_policy !== "silent") {
      await ctx.onTrace?.({
        ts: Date.now(),
        event: "parallel_layer_started",
        layer_index: layer.layer_index,
        step_count: steps.length,
        strategy: layer.strategy
      });
    }

    if (layer.strategy === "parallel") {
      const sem = new Semaphore(layer.max_concurrency);
      await Promise.all(steps.map(async step => {
        await sem.acquire();
        try { await executeStep(step, ctx); }
        finally { sem.release(); }
      }));
    } else {
      for (const step of steps) {
        await executeStep(step, ctx);
      }
    }

    await ctx.onTrace?.({
      ts: Date.now(),
      event: "parallel_layer_completed",
      layer_index: layer.layer_index,
    });
  }
} else {
  // Legacy: sequential for-loop (existing code)
  const ordered = topoSort(dag);
  for (const step of ordered) { ... }
}
```

**IMPORTANT:** Extract the inner step-execution logic (permission check, approval, jj commit, trace) into a helper `executeStep(step, ctx)` to avoid duplication between the parallel and sequential paths.

---

## Task 5: Install Ecosystem Plugins

### 5a. Configure subtask2

**File:** `Core/opencode.json` [MODIFY]

Add `"@openspoon/subtask2@latest"` to the `plugin` array:

```json
{
  "plugin": [
    "opencode-gemini-auth@latest",
    "opencode-openai-codex-auth@latest",
    "@openspoon/subtask2@latest"
  ]
}
```

Do the same in `Core/opencode-kernel/opencode.json`.

### 5b. Install opencode-notificator

Clone and deploy:

```bash
cd /tmp
git clone https://github.com/panta82/opencode-notificator.git
cd opencode-notificator
npm install
npm run build
npm run deploy
```

Then create the config:

```bash
mkdir -p ~/.config/opencode/plugin
cat > ~/.config/opencode/plugin/notificator.jsonc << 'EOF'
{
  "enabled": true,
  "showDesktopNotification": { "enabled": true },
  "playSound": {
    "enabled": true,
    // Uses built-in ding sounds; replace with custom later
    "fileSeed": 0
  }
}
EOF
```

### 5c. Install opencode-background-agents (optional, lower priority)

Only if OCX is available:

```bash
which ocx && ocx registry add https://registry.kdco.dev --name kdco && ocx add kdco/background-agents
```

If OCX is not installed, skip this — it's not critical for v1.

---

## Task 6: Create Controls Artifacts

Follow the naming conventions in `controls-registry-guide.md` exactly.

### 6a. `Controls/skills/dag-annotate/SKILL.md` [NEW]

```markdown
---
name: dag-annotate
description: >
  Analyzes an EffectDAG dependency graph and annotates it with execution
  strategy metadata. Determines which steps run in parallel vs sequential,
  assigns feedback policies, and calculates parallelism factors.
  Pure deterministic graph analysis with zero LLM inference.
tags: [orchestration, parallel, sequential, dag, performance, meta-planner]
inputs:
  dag: EffectDAG
outputs:
  annotated_dag: AnnotatedDAG
  parallelism_factor: number
---

# dag-annotate

## Purpose

Transforms raw EffectDAGs into AnnotatedDAGs with execution strategy metadata.
Sits between the Planner and Committer in the pipeline.

## When To Use

Automatically invoked by the harness on every EffectDAG before commit.

## Algorithm

1. Build adjacency graph from `depends_on` arrays
2. Topological sort into depth-grouped layers (Kahn's algorithm)
3. Classify each layer: parallel (size > 1), sequential (size = 1), streaming (RENDER_UI)
4. Assign feedback policy per layer (streaming for first/last, phase for middle)
5. Cap concurrency at min(layer_size, 4)

## Trace Events Emitted

- `meta_planner_invoked` — plan_id, step_count, layer_count
- `meta_planner_strategy` — layers[], parallelism_factor, rationale
```

### 6b. `Controls/skills/feedback-stream/SKILL.md` [NEW]

```markdown
---
name: feedback-stream
description: >
  Streams real-time execution feedback to A2UI during pipeline execution.
  Forwards OpenCode SSE events (token streaming, tool execution, phase transitions)
  to the web UI via WebSocket bridge.
tags: [feedback, streaming, a2ui, real-time, events]
inputs:
  session_id: string
  feedback_policy: string
outputs:
  events_forwarded: number
---

# feedback-stream

## Purpose

Bridges OpenCode native SSE events to the A2UI WebSocket for real-time
user feedback during pipeline execution.

## When To Use

Active during all pipeline executions. The feedback policy from the
AnnotatedDAG determines which events are forwarded.

## Event Mapping

| OpenCode Event | A2UI Behavior |
|---------------|---------------|
| `message.part.updated` | Console typewriter output |
| `tool.execute.before` | "Running filesystem-read…" |
| `tool.execute.after` | "✓ filesystem-read (120ms)" |
| `session.idle` | Fade console, show response |
| `session.error` | Error display |

## Trace Events Emitted

- `feedback_stream_started` — session_id, feedback_policy
- `feedback_event_forwarded` — event_type, target
```

### 6c. `Controls/tools/opencode-session.tool.md` [NEW]

```markdown
---
id: opencode-session
kind: tool
name: OpenCode Session
description: >
  Manages OpenCode SDK sessions. Wraps @opencode-ai/sdk client methods
  for creating sessions, sending prompts, subscribing to events, and aborting.
tags: [opencode, session, sdk, llm]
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
safe_mode: Read-only session queries and event subscription.
command: opencode-sdk
---
Use this tool to interact with the OpenCode SDK for LLM sessions.
Supports create, prompt, subscribe, and abort operations.
```

### 6d. `Controls/a2ui/execution-progress.component.json` [NEW]

```json
{
  "id": "execution-progress",
  "kind": "a2ui-component",
  "name": "Execution Progress",
  "description": "Visualizes AnnotatedDAG execution with layer progress, parallel/sequential indicators, step status indicators, and real-time streaming output.",
  "tags": ["execution", "progress", "dag", "parallel", "feedback"],
  "props": {
    "layers": { "type": "array", "description": "ExecutionLayer objects from AnnotatedDAG" },
    "current_layer": { "type": "number", "description": "Index of currently executing layer" },
    "step_statuses": { "type": "object", "description": "Map of step_id to status (pending/running/done/error)" },
    "streaming_output": { "type": "string", "description": "Live streaming text from current step" }
  },
  "events": ["step-click", "abort"]
}
```

### 6e. Remove superseded skill

**DELETE** `Controls/skills/parallel-executor/SKILL.md` (and its parent directory) — it is replaced by `dag-annotate`.

---

## Task 7: Write Tests

**File:** `Core/opencode-kernel/meta-planner.test.ts` [NEW]

Use the `bun:test` pattern from `committer.test.ts`. Write these test cases:

```typescript
import { describe, expect, test } from "bun:test";
import { annotateDAG } from "./meta-planner";
import { randomUUID } from "node:crypto";

describe("meta-planner annotateDAG", () => {
  test("single step → 1 sequential layer", () => {
    const result = annotateDAG({
      plan_id: randomUUID(),
      synthesis_summary: "x",
      steps: [
        { step_id: "s1", capability_id: "test", action: "EXECUTE_TOOL",
          payload: {}, depends_on: [], requires_approval: false }
      ]
    });
    expect(result.execution_plan).toBeDefined();
    expect(result.execution_plan!.layers).toHaveLength(1);
    expect(result.execution_plan!.layers[0].strategy).toBe("sequential");
  });

  test("two independent steps → 1 parallel layer", () => {
    const result = annotateDAG({
      plan_id: randomUUID(),
      synthesis_summary: "x",
      steps: [
        { step_id: "s1", capability_id: "a", action: "EXECUTE_TOOL",
          payload: {}, depends_on: [], requires_approval: false },
        { step_id: "s2", capability_id: "b", action: "EXECUTE_TOOL",
          payload: {}, depends_on: [], requires_approval: false }
      ]
    });
    expect(result.execution_plan!.layers).toHaveLength(1);
    expect(result.execution_plan!.layers[0].strategy).toBe("parallel");
    expect(result.execution_plan!.layers[0].step_ids).toEqual(["s1", "s2"]);
  });

  test("diamond dependency → 3 layers (parallel, seq, seq)", () => {
    const result = annotateDAG({
      plan_id: randomUUID(),
      synthesis_summary: "x",
      steps: [
        { step_id: "s1", capability_id: "a", action: "EXECUTE_TOOL",
          payload: {}, depends_on: [], requires_approval: false },
        { step_id: "s2", capability_id: "b", action: "EXECUTE_TOOL",
          payload: {}, depends_on: [], requires_approval: false },
        { step_id: "s3", capability_id: "c", action: "EXECUTE_TOOL",
          payload: {}, depends_on: ["s1"], requires_approval: false },
        { step_id: "s4", capability_id: "d", action: "RENDER_UI",
          payload: {}, depends_on: ["s1", "s2", "s3"], requires_approval: false }
      ]
    });
    expect(result.execution_plan!.layers.length).toBeGreaterThanOrEqual(3);
    // s1,s2 should be in layer 0 as parallel
    expect(result.execution_plan!.layers[0].step_ids).toContain("s1");
    expect(result.execution_plan!.layers[0].step_ids).toContain("s2");
    expect(result.execution_plan!.layers[0].strategy).toBe("parallel");
    // s4 should be streaming (RENDER_UI)
    const lastLayer = result.execution_plan!.layers[result.execution_plan!.layers.length - 1];
    expect(lastLayer.step_ids).toContain("s4");
    expect(lastLayer.strategy).toBe("streaming");
  });

  test("requires_approval forces sequential", () => {
    const result = annotateDAG({
      plan_id: randomUUID(),
      synthesis_summary: "x",
      steps: [
        { step_id: "s1", capability_id: "a", action: "EXECUTE_TOOL",
          payload: {}, depends_on: [], requires_approval: true },
        { step_id: "s2", capability_id: "b", action: "EXECUTE_TOOL",
          payload: {}, depends_on: [], requires_approval: true }
      ]
    });
    // Both need approval → should NOT be parallel
    expect(result.execution_plan!.layers[0].strategy).toBe("sequential");
  });

  test("first layer always gets streaming feedback", () => {
    const result = annotateDAG({
      plan_id: randomUUID(),
      synthesis_summary: "x",
      steps: [
        { step_id: "s1", capability_id: "a", action: "EXECUTE_TOOL",
          payload: {}, depends_on: [], requires_approval: false }
      ]
    });
    expect(result.execution_plan!.layers[0].feedback_policy).toBe("streaming");
  });

  test("max_concurrency capped at 4", () => {
    const steps = Array.from({ length: 8 }, (_, i) => ({
      step_id: `s${i}`, capability_id: `c${i}`, action: "EXECUTE_TOOL" as const,
      payload: {}, depends_on: [] as string[], requires_approval: false
    }));
    const result = annotateDAG({
      plan_id: randomUUID(),
      synthesis_summary: "x",
      steps
    });
    expect(result.execution_plan!.layers[0].max_concurrency).toBeLessThanOrEqual(4);
  });

  test("parallelism_factor is correct", () => {
    const result = annotateDAG({
      plan_id: randomUUID(),
      synthesis_summary: "x",
      steps: [
        { step_id: "s1", capability_id: "a", action: "EXECUTE_TOOL",
          payload: {}, depends_on: [], requires_approval: false },
        { step_id: "s2", capability_id: "b", action: "EXECUTE_TOOL",
          payload: {}, depends_on: [], requires_approval: false },
        { step_id: "s3", capability_id: "c", action: "RENDER_UI",
          payload: {}, depends_on: ["s1", "s2"], requires_approval: false }
      ]
    });
    // 3 steps, 2 layers → factor ≈ 1.5
    expect(result.execution_plan!.estimated_parallelism_factor).toBeCloseTo(1.5);
  });
});
```

**File:** `Core/opencode-kernel/committer.test.ts` [MODIFY]

Add a new test for the layer-based parallel execution:

```typescript
test("commits annotated dag with parallel layers", async () => {
  const traces: string[] = [];
  const annotated = {
    plan_id: randomUUID(),
    synthesis_summary: "test parallel",
    steps: [
      { step_id: "s1", capability_id: "a", action: "EXECUTE_TOOL",
        payload: {}, depends_on: [], requires_approval: false },
      { step_id: "s2", capability_id: "b", action: "EXECUTE_TOOL",
        payload: {}, depends_on: [], requires_approval: false },
      { step_id: "s3", capability_id: "c", action: "RENDER_UI",
        payload: {}, depends_on: ["s1", "s2"], requires_approval: false }
    ],
    execution_plan: {
      layers: [
        { layer_index: 0, strategy: "parallel", step_ids: ["s1", "s2"],
          max_concurrency: 2, feedback_policy: "streaming" },
        { layer_index: 1, strategy: "streaming", step_ids: ["s3"],
          max_concurrency: 1, feedback_policy: "streaming" }
      ],
      estimated_parallelism_factor: 1.5,
      strategy_rationale: "test"
    }
  };
  await commitDAG(annotated, {
    sessionId: "t2",
    permissions: { EXECUTE_TOOL: "allow", RENDER_UI: "allow" },
    onTrace: async (evt) => { traces.push(evt.event); }
  });
  expect(traces.filter(e => e === "step_completed")).toHaveLength(3);
  expect(traces).toContain("parallel_layer_started");
  expect(traces).toContain("parallel_layer_completed");
});
```

---

## Task 8: Run All Tests

```bash
cd ~/Desktop/Workspaces/newos-computer/newOS/Core/opencode-kernel
bun test
```

All tests must pass: existing `committer.test.ts` AND new `meta-planner.test.ts`.

Also run the schema tests:

```bash
cd ~/Desktop/Workspaces/newos-computer/newOS/Core/schemas
bun test
```

---

## Verification Checklist

Before finishing, verify ALL of these:

- [ ] `Core/schemas/annotated-dag.ts` exists and exports `AnnotatedDAGSchema`, `ExecutionLayerSchema`, `ExecutionPlanSchema`
- [ ] `Core/schemas/index.ts` re-exports the new schemas
- [ ] `Core/opencode-kernel/meta-planner.ts` exports `annotateDAG()` as a pure function
- [ ] `Core/opencode-kernel/harness.ts` calls `annotateDAG()` between Planner and Committer
- [ ] `Core/opencode-kernel/committer.ts` supports layer-based parallel execution with `Promise.all()`
- [ ] `Core/opencode-kernel/committer.ts` falls back to sequential if no `execution_plan`
- [ ] `Core/opencode.json` and `Core/opencode-kernel/opencode.json` both include `"@openspoon/subtask2@latest"` in plugins
- [ ] `Controls/skills/dag-annotate/SKILL.md` created with correct frontmatter
- [ ] `Controls/skills/feedback-stream/SKILL.md` created with correct frontmatter
- [ ] `Controls/tools/opencode-session.tool.md` created with correct frontmatter
- [ ] `Controls/a2ui/execution-progress.component.json` created with correct JSON
- [ ] `Controls/skills/parallel-executor/` directory deleted (superseded)
- [ ] `bun test` passes in both `Core/opencode-kernel/` and `Core/schemas/`
- [ ] No TypeScript errors: `bunx tsc --noEmit` in `Core/opencode-kernel/`

---

## File Summary

| File | Action | Size Estimate |
|------|--------|--------------|
| `Core/schemas/annotated-dag.ts` | NEW | ~45 LOC |
| `Core/schemas/index.ts` | MODIFY | +1 line |
| `Core/opencode-kernel/meta-planner.ts` | NEW | ~80 LOC |
| `Core/opencode-kernel/meta-planner.test.ts` | NEW | ~120 LOC |
| `Core/opencode-kernel/harness.ts` | MODIFY | +15 lines |
| `Core/opencode-kernel/committer.ts` | MODIFY | +60 lines |
| `Core/opencode-kernel/committer.test.ts` | MODIFY | +30 lines |
| `Core/opencode.json` | MODIFY | +1 plugin |
| `Core/opencode-kernel/opencode.json` | MODIFY | +1 plugin |
| `Controls/skills/dag-annotate/SKILL.md` | NEW | ~40 LOC |
| `Controls/skills/feedback-stream/SKILL.md` | NEW | ~40 LOC |
| `Controls/tools/opencode-session.tool.md` | NEW | ~20 LOC |
| `Controls/a2ui/execution-progress.component.json` | NEW | ~15 LOC |
| `Controls/skills/parallel-executor/` | DELETE | — |

**Total:** ~13 files touched, ~0 dependencies added (all schemas are local Zod).
