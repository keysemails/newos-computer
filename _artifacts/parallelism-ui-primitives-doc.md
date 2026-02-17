# Parallelism System — Documentation for UI Primitive Design

**Date:** 2026-02-17  
**Purpose:** Design UI primitives that let users send prompts and voice notes in real-time while the agent works.

---

## 1. Current Architecture — What Exists Today

### 1.1 The Pipeline (Sequential, Single-Job)

```mermaid
sequenceDiagram
    participant User
    participant A2UI
    participant Gateway
    participant Harness
    participant MetaPlanner
    participant Committer

    User->>A2UI: submitIntent("create dashboard")
    Note over A2UI: setProcessing(true)<br/>clears all state<br/>UI LOCKED
    A2UI->>Gateway: WebSocket { type: TEXT_PROMPT, intent: "..." }
    Gateway->>Harness: processJob(envelope)
    Harness->>Harness: Navigator (find capabilities)
    Harness->>Harness: Planner (create EffectDAG)
    Harness->>MetaPlanner: annotateDAG(dag)
    MetaPlanner-->>Harness: AnnotatedDAG with layers
    Harness->>Committer: commitDAG(annotated)
    Note over Committer: Layer 0: s1,s2 → Promise.all()<br/>Layer 1: s3 → sequential
    Committer-->>Harness: trace events
    Harness->>Harness: Synthesizer (NL response)
    Harness-->>A2UI: PIPELINE_EVENT { phase: "done" }
    Note over A2UI: setProcessing(false)<br/>UI UNLOCKED
```

### 1.2 The Bottleneck: One Job at a Time

The current `submitIntent()` in [App.tsx](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Core/a2ui/src/App.tsx#L258-L271) does this:

```typescript
const submitIntent = useCallback((text, source) => {
  setProcessing(true);      // ← LOCKS input
  setResponse(null);        // ← CLEARS previous response
  setLines([]);             // ← CLEARS console history
  setSurfaces([]);          // ← CLEARS UI surfaces
  setConsoleVisible(false);
  spokeRef.current = false;
  window.speechSynthesis.cancel();  // ← KILLS active TTS
  addLine(text.trim());
  clientRef.current.send({ type: source, intent: text.trim() });
}, [addLine]);
```

> [!CAUTION]
> **Every new intent nukes everything.** The UI treats the system as a serial lock — one person talking to one agent. The user cannot send a follow-up, correct a mistake, add context, or issue a new command until `phase === "done"` unlocks the UI.

### 1.3 What the Meta-Planner Added (Layer-Level Parallelism)

The [meta-planner](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Core/opencode-kernel/meta-planner.ts) splits the EffectDAG into **layers** and the [committer](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Core/opencode-kernel/committer.ts) executes them:

| Strategy | Behavior | Use Case |
|----------|----------|----------|
| `parallel` | `Promise.all()` with semaphore | Independent tool calls (fetch + read + search) |
| `sequential` | Serial for-loop | Steps needing approval or chaining |
| `streaming` | Serial with real-time A2UI feedback | `RENDER_UI` steps, first/last layer |

This is **within-job** parallelism. Multiple steps run concurrently inside a single pipeline invocation. But the UI has no visibility into this — it sees the same `"execute"` phase messages regardless.

### 1.4 The Event Flow Today

```
Committer                          Gateway ws-bridge           A2UI
─────────                          ─────────────────           ────
step_started s1 ─→ PIPELINE_EVENT → onMessage() → addLine("Step s1: EXECUTE_TOOL → fetch-data")
step_started s2 ─→ PIPELINE_EVENT → onMessage() → addLine("Step s2: EXECUTE_TOOL → search-fs")
step_completed s1 → PIPELINE_EVENT → onMessage() → addLine("Step s1 completed ✓")
step_completed s2 → PIPELINE_EVENT → onMessage() → addLine("Step s2 completed ✓")
layer_started 1  ─→ (not forwarded yet)
```

> [!IMPORTANT]
> The `parallel_layer_started` and `parallel_layer_completed` trace events are emitted by the committer but **not yet forwarded as PIPELINE_EVENTs**. Only `step_started` and `step_completed` are broadcast. This is the first gap to close.

---

## 2. Parallelism Model — Three Concurrency Dimensions

The system has three independent parallelism axes. UI primitives should expose all three.

### Dimension 1: Within-Job Parallelism (Already Built)

**What:** Multiple steps in the same EffectDAG execute concurrently.  
**Where:** [committer.ts](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Core/opencode-kernel/committer.ts) `Promise.all()` with `Semaphore(max_concurrency)`.  
**UI need:** Show which steps are running in parallel, their individual progress, and layer transitions.

```
Layer 0 (parallel, 3 steps):
  ├─ s1: fetch-data     ████████████████░░░░  80%
  ├─ s2: search-fs      ████████████████████ 100% ✓
  └─ s3: read-config    ██████████░░░░░░░░░░  50%

Layer 1 (streaming, 1 step):
  └─ s4: render-ui      ⏳ waiting for layer 0
```

### Dimension 2: Multi-Job Concurrency (Needs Gateway Changes)

**What:** Multiple jobs from different prompts execute simultaneously in separate pipeline instances.  
**Where:** Currently **not supported**. The [harness](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Core/opencode-kernel/harness.ts) processes one job at a time. The gateway accepts WebSocket messages but funnels to a single socket.  
**UI need:** Job cards/lanes that show multiple active jobs, their pipeline phases, and allow the user to focus on any one.

**Required changes:**
1. Gateway must assign each job a `job_id` and tag all events with it
2. Harness must run concurrent `processJob()` calls (or separate processes)
3. A2UI must track `Map<job_id, JobState>` instead of a single `processing` boolean

### Dimension 3: Interrupt & Amend (Needs New Protocol)

**What:** User sends a new voice note or prompt that modifies, cancels, or extends a running job.  
**Where:** Currently **not supported**. `submitIntent()` nukes state.  
**UI need:** The ability to type/speak a follow-up while the agent works, with the system deciding whether to queue, amend, or cancel.

**Required changes:**
1. New message types: `AMEND_JOB`, `CANCEL_JOB`, `QUEUE_JOB`
2. Gateway must support job lifecycle management
3. A2UI must keep input unlocked and show amendment status

---

## 3. New Event Types for UI

The following events should flow from the Committer through the ws-bridge to A2UI. Some already exist as trace events but aren't forwarded yet.

### 3.1 Layer Lifecycle Events

```typescript
// Emitted by committer, forwarded via PIPELINE_EVENT
type LayerEvent = {
  type: "PIPELINE_EVENT";
  job_id: string;
  phase: "layer";
  layer_index: number;
  layer_count: number;
  strategy: "parallel" | "sequential" | "streaming";
  step_ids: string[];
  status: "started" | "completed";
};
```

### 3.2 Step Progress Events (Granular)

```typescript
type StepEvent = {
  type: "PIPELINE_EVENT";
  job_id: string;
  phase: "step";
  step_id: string;
  capability_id: string;
  action: "EXECUTE_TOOL" | "WRITE_FILE" | "RENDER_UI" | "DELEGATE_AGENT";
  status: "started" | "running" | "completed" | "failed";
  duration_ms?: number;      // on completed/failed
  layer_index: number;       // which layer this step belongs to
  parallel_peers?: string[]; // other step_ids running concurrently
};
```

### 3.3 Job Lifecycle Events (Multi-Job)

```typescript
type JobEvent = {
  type: "JOB_EVENT";
  job_id: string;
  status: "queued" | "started" | "executing" | "synthesizing" | "done" | "failed" | "cancelled" | "amended";
  intent: string;
  layer_progress?: { current: number; total: number };
};
```

### 3.4 Input Acknowledgment Events

```typescript
type InputAckEvent = {
  type: "INPUT_ACK";
  input_id: string;          // correlates to user's sent message
  decision: "queued" | "amending" | "replacing" | "rejected";
  reason?: string;           // "Agent is idle, executing immediately"
  related_job_id?: string;   // which job this amends/replaces
};
```

---

## 4. UI Primitive Catalog

These are the new UI primitives needed to expose the parallelism system.

### 4.1 Job Lane (Multi-Job Visibility)

**What:** A horizontal strip showing all active/recent jobs. Each job is a card with its pipeline phase, layer progress, and a focus button.

```
┌──────────────────────────────────────────────────────────────┐
│ ● "create dashboard"  [████████░░] Layer 2/3  ← focused     │
│ ○ "fix auth bug"      [██████████] Done ✓                   │
│ ○ "research OAuth"    [██░░░░░░░░] Navigate…  ← background  │
└──────────────────────────────────────────────────────────────┘
```

**Properties:**
- `jobs: Map<string, { id, intent, phase, layer_progress, status }>`
- `focused_job_id: string` — which job's console is shown
- Click to switch focus; swipe to dismiss completed

**React state change:**
```typescript
// Replace single processing boolean with job map
const [jobs, setJobs] = useState<Map<string, JobState>>(new Map());
const [focusedJob, setFocusedJob] = useState<string | null>(null);
```

### 4.2 Layer Progress Bar

**What:** A segmented progress bar showing layer execution. Parallel layers are wider; streaming layers pulse.

```
  Navigate   Plan   Meta   ═══Layer 0═══   ══L1══   L2   Synth
  ──────── ───── ──── ████████████████── ────────── ──── ─────
                        s1 ✓  s2 ✓  s3…          s4 ⏳
```

**Properties:**
- `layers: ExecutionLayer[]` — from AnnotatedDAG
- `current_layer: number`
- `step_statuses: Map<string, "pending" | "running" | "done" | "error">`

**Visual encoding:**
| Strategy | Visual | Animation |
|----------|--------|-----------|
| `parallel` | Multi-row, side-by-side dots | Simultaneous fill |
| `sequential` | Single row, left-to-right | Sequential fill |
| `streaming` | Pulsing glow | Typewriter text below |

### 4.3 Always-On Input Strip

**What:** Replace the current locked input with an always-available input strip at the bottom. The user can always type or speak, regardless of pipeline state.

```
┌──────────────────────────────────────────────────────────────┐
│  [🎤]  Type or speak anytime…                        [Send]  │
│  ↳ queued: "also add dark mode" → will run after current     │
└──────────────────────────────────────────────────────────────┘
```

**Behavior matrix:**

| Pipeline State | User Sends Prompt | What Happens |
|----------------|-------------------|-------------|
| **Idle** | Any prompt | Execute immediately as new job |
| **Navigating** | Related prompt | Amend: merge into current job's intent |
| **Navigating** | Unrelated prompt | Queue: create separate job |
| **Planning** | Correction | Amend: re-run planner with merged intent |
| **Executing** | "cancel" / "stop" | Cancel: abort current job |
| **Executing** | Related context | Queue: run after current job completes |
| **Executing** | Unrelated prompt | Parallel: start new concurrent job |
| **Synthesizing** | Any prompt | Queue: run after synthesis |

**React state change:**
```typescript
// Remove setProcessing(true) lock
const submitIntent = useCallback((text, source) => {
  const inputId = crypto.randomUUID();
  // DON'T clear state — append to queue
  clientRef.current.send({
    type: "INTENT",
    input_id: inputId,
    intent: text.trim(),
    source,
    context: { active_job_id: focusedJob }
  });
  // Wait for INPUT_ACK to know what happened
}, [focusedJob]);
```

### 4.4 Parallel Step Grid

**What:** When a parallel layer is executing, show a grid of concurrent steps with individual status.

```
Layer 0 — parallel (3 of 3 running)
┌─────────────────┐ ┌─────────────────┐ ┌─────────────────┐
│  ⚡ fetch-data   │ │  ✓ search-fs    │ │  ⏳ read-config  │
│  1.2s elapsed   │ │  done (0.8s)    │ │  0.4s elapsed   │
│  ████████░░░░░░ │ │  ██████████████ │ │  ██░░░░░░░░░░░░ │
└─────────────────┘ └─────────────────┘ └─────────────────┘
```

### 4.5 Voice Overlay (Continuous Listening)

**What:** The microphone stays hot. The user speaks whenever they want. ASR continuously transcribes, and the system classifies each utterance as a new job, amendment, or ignore.

```
           ┌────────────────────────────────┐
           │ 🎤 "also make it responsive"   │   ← live transcript
           │     → amending current job     │   ← system classification
           └────────────────────────────────┘
```

**Behavior:**
- ASR runs continuously via `useASR` AudioWorklet
- Each `onFinal` sends the transcript with the current pipeline context
- Gateway classifies and returns `INPUT_ACK` with the decision
- UI shows a brief status toast: "queued", "amending job", "starting new job"

### 4.6 Ambient Feedback Layer

**What:** Background visual/audio indicators for jobs not in focus.

| Feedback | Trigger | Effect |
|----------|---------|--------|
| Sound ding | Layer completed | `opencode-notificator` fires `afplay` |
| Border pulse | Step started/completed | CSS animation on job card |
| Completion toast | Job done in background | Slide-in notification |
| Screen flash | Error in any job | Red flash overlay |
| Voice announce | Critical job done | TTS via `speakResponse()` |

---

## 5. Gateway Protocol Changes

### 5.1 New Message Types (UI → Gateway)

```typescript
// Current (keep for backward compat)
type TextPrompt = { type: "TEXT_PROMPT"; intent: string };
type VoicePrompt = { type: "VOICE_PROMPT"; intent: string };

// New
type Intent = {
  type: "INTENT";
  input_id: string;
  intent: string;
  source: "TEXT_PROMPT" | "VOICE_PROMPT" | "VOICE_CONTINUOUS";
  context?: {
    active_job_id?: string;  // current focused job
    amendment?: boolean;     // explicitly an amendment
  };
};

type CancelJob = { type: "CANCEL_JOB"; job_id: string };
type AmendJob = { type: "AMEND_JOB"; job_id: string; amendment: string };
```

### 5.2 New Message Types (Gateway → UI)

```typescript
type JobCreated = { type: "JOB_EVENT"; job_id: string; status: "queued"; intent: string };
type JobUpdate = { type: "JOB_EVENT"; job_id: string; status: string; layer_progress?: { current: number; total: number } };
type InputAck = { type: "INPUT_ACK"; input_id: string; decision: string; related_job_id?: string };
```

### 5.3 Gateway Decision Logic

```mermaid
flowchart TD
    A[User sends INTENT] --> B{Any active jobs?}
    B -->|No| C[Create job, execute immediately]
    B -->|Yes| D{Intent related to active job?}
    D -->|Yes| E{Active job phase?}
    D -->|No| F[Create separate job]
    E -->|navigate/plan| G[Amend: merge intents, restart planner]
    E -->|execute| H[Queue: run after current]
    E -->|synthesize| H
    F --> I{Parallel execution available?}
    I -->|Yes| J[Run concurrently]
    I -->|No| K[Queue]
```

---

## 6. React State Architecture

### 6.1 Current State (Single-Job)

```typescript
// App.tsx today
const [processing, setProcessing] = useState(false);     // single boolean lock
const [lines, setLines] = useState<ConsoleLine[]>([]);    // single console
const [response, setResponse] = useState<Response | null>(null); // single response
```

### 6.2 Proposed State (Multi-Job)

```typescript
type JobState = {
  id: string;
  intent: string;
  status: "queued" | "navigating" | "planning" | "meta-planning" |
          "executing" | "synthesizing" | "done" | "failed" | "cancelled";
  lines: ConsoleLine[];
  response: { text: string; model: string } | null;
  layers?: ExecutionLayer[];
  currentLayer?: number;
  stepStatuses: Map<string, "pending" | "running" | "done" | "error">;
  startedAt: number;
  completedAt?: number;
};

type InputEntry = {
  id: string;
  text: string;
  source: "text" | "voice";
  status: "sending" | "queued" | "amending" | "executing" | "done";
  relatedJobId?: string;
};

// New state
const [jobs, setJobs] = useState<Map<string, JobState>>(new Map());
const [focusedJobId, setFocusedJobId] = useState<string | null>(null);
const [inputHistory, setInputHistory] = useState<InputEntry[]>([]);
const [inputLocked] = useState(false); // NEVER locked — always-on
```

### 6.3 Event Router

```typescript
function routeMessage(msg: Record<string, unknown>) {
  switch (msg.type) {
    case "JOB_EVENT":
      updateJob(msg.job_id, msg);
      break;
    case "PIPELINE_EVENT":
      updateJobPhase(msg.job_id, msg);
      break;
    case "INPUT_ACK":
      updateInput(msg.input_id, msg);
      break;
    case "UI_PATCH":
      manager.applyPatch(msg);
      break;
  }
}
```

---

## 7. Voice-Specific Considerations

### 7.1 Continuous ASR Mode

The [useASR](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Core/a2ui/src/App.tsx#L80-L212) hook currently:
- Opens AudioWorklet only when `recording === true`
- Sends audio chunks to ASR WebSocket at `ws://localhost:9876/asr`
- Fires `onFinal(text)` which triggers `submitIntent()` → **which locks the UI**

**Change needed:** `onFinal` should send `INTENT` without clearing state.

### 7.2 Multi-Turn Voice Interaction

```
User speaks: "create a dashboard"
  → Job A starts (navigate → plan → execute)
  
User speaks: "with a dark mode toggle" (3 seconds later, agent is planning)
  → Gateway: amendment to Job A, re-plan with merged intent
  → UI: shows "amending: create a dashboard + dark mode toggle"

User speaks: "also fix the auth bug" (5 seconds later, agent is executing A)
  → Gateway: new Job B (unrelated)
  → UI: Job B starts in background lane, Job A stays focused

User speaks: "cancel" (agent executing B)
  → Gateway: CANCEL_JOB B
  → UI: Job B card shows "cancelled", Job A still running
```

### 7.3 Disambiguation Problem

When the user speaks during execution, the system must decide: is this a **continuation** of the current job or a **new** job?

| Signal | Continuation | New Job |
|--------|-------------|---------|
| Time gap | < 5 seconds | > 15 seconds |
| Keywords | "also", "and", "but", "with" | "now", "next", "instead" |
| Semantic overlap | References same domain/entities | Different domain/entities |
| User state | Looking at console output | Looking away / idle |

This classification can be done by:
1. A simple keyword heuristic in the gateway (v1)
2. A fast LLM call (`gemini-3-flash` < 200ms) for semantic classification (v2)
3. User explicit prefix: "new: fix auth" vs "add: dark mode" (manual override)

---

## 8. Implementation Phases

### Phase 1: Event Visibility (No Protocol Changes)

| Change | File | Effort |
|--------|------|--------|
| Forward `parallel_layer_started/completed` as `PIPELINE_EVENT` | [harness.ts](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Core/opencode-kernel/harness.ts) | ~10 LOC |
| Add `meta-plan` phase to UI | [App.tsx](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Core/a2ui/src/App.tsx) | ~5 LOC |
| Show layer progress bar | A2UI new component | ~60 LOC |
| Remove input lock during execution | App.tsx | ~15 LOC |

### Phase 2: Multi-Job UI (Gateway Protocol Changes)

| Change | File | Effort |
|--------|------|--------|
| `INTENT` message type with `input_id` | Gateway + A2UI | ~30 LOC |
| `JOB_EVENT` message type | Harness + A2UI | ~40 LOC |
| `INPUT_ACK` message type | Gateway + A2UI | ~20 LOC |
| Multi-job React state | App.tsx | ~80 LOC |
| Job Lane component | A2UI new component | ~100 LOC |

### Phase 3: Interrupt & Amend (Smart Classification)

| Change | File | Effort |
|--------|------|--------|
| `AMEND_JOB` / `CANCEL_JOB` support | Gateway + Harness | ~60 LOC |
| Intent classification heuristic | Gateway | ~40 LOC |
| Continuous ASR mode | useASR hook | ~30 LOC |
| Voice overlay component | A2UI new component | ~80 LOC |

### Phase 4: Ambient Feedback

| Change | File | Effort |
|--------|------|--------|
| Background job notifications | A2UI new component | ~50 LOC |
| Layer completion sounds | `opencode-notificator` config | Config only |
| TTS for background completions | App.tsx | ~20 LOC |

---

## 9. Key Invariants

1. **Input is never locked.** The user can always type or speak.
2. **Every input gets an ACK.** The system always confirms what it did with the user's prompt.
3. **Jobs are tagged.** Every event carries a `job_id` so the UI can route it.
4. **Layers are visible.** The user can see which steps run in parallel and which wait.
5. **Voice and text are equal.** Both go through `INTENT`, both get `INPUT_ACK`.
6. **Backward compatible.** Old `TEXT_PROMPT`/`VOICE_PROMPT` still work, treated as single-job.
7. **Focus doesn't block.** The user focuses on one job but background jobs still run.
8. **Sound is non-blocking.** `opencode-notificator` fires `afplay` asynchronously.
