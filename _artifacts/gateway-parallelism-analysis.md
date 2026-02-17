# Gateway, Queueing & Parallelism — Architecture Analysis

**Date:** 2026-02-17  
**Scope:** Gateway module, OpenCode Kernel (harness/adapter/committer), A2UI pipeline, sound effects

---

## 1. Current Architecture — What Does What

### The Pipeline (End-to-End)

```
User (voice/text) → A2UI App.tsx → WebSocket → Gateway index.ts
    → canonicalize → enqueue to ready/
    → worker.ts polls every 300ms
    → claims job (ready/ → running/)
    → dispatches to gateway.sock
    → harness.ts processJob()
        → Navigate (LLM call)
        → Plan (LLM call)
        → Commit DAG steps (sequential for-loop)
        → Synthesize (LLM call)
    → PIPELINE_EVENT broadcast to A2UI via ui.sock
    → A2UI renders console lines + response
```

### Key Files

| File | Role |
|------|------|
| [index.ts](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Core/gateway/index.ts) | Bun HTTP/WS server on port 3210, spawns harness, starts worker |
| [worker.ts](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Core/gateway/worker.ts) | Polls `ready/` every 300ms, processes **one job at a time** |
| [queue.ts](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Core/gateway/queue.ts) | Filesystem queue state machine (ready→running→done/dead) |
| [bridge.ts](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Core/gateway/bridge.ts) | WebSocket↔unix socket bridge with surface state caching |
| [ws-bridge.ts](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Core/gateway/ws-bridge.ts) | Creates `ui.sock` server + forwards lines to WebSocket clients |
| [harness.ts](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Core/opencode-kernel/harness.ts) | Pipeline orchestrator: Navigate→Plan→Commit→Synthesize |
| [adapter.ts](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Core/opencode-kernel/adapter.ts) | LLM adapters (Ollama, Gemini, Codex) — all blocking, no streaming |
| [committer.ts](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Core/opencode-kernel/committer.ts) | Executes EffectDAG steps — has `topoSort()` but runs steps in a **sequential for-loop** |
| [App.tsx](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Core/a2ui/src/App.tsx) | React frontend — console with typewriter, TTS, pipeline event display |

---

## 2. Bottlenecks Identified

### 🔴 B1: Worker is Single-Threaded Sequential
[worker.ts:43-49](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Core/gateway/worker.ts#L43-L49) — `startWorker()` polls one job, waits for completion, then polls again. No concurrency at all.

### 🔴 B2: DAG Steps Execute Serially Despite Topo-Sort
[committer.ts:156-187](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Core/opencode-kernel/committer.ts#L156-L187) — The `commitDAG()` function has a proper `topoSort()` but then iterates the sorted steps in a plain `for` loop. Independent steps that *could* run in parallel (e.g., two filesystem reads with no mutual dependency) still wait for each other.

> The `parallel-executor` skill exists as a SKILL.md spec but **has no implementation** — it's just a description file.

### 🟡 B3: No Token Streaming
All LLM calls in [adapter.ts](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Core/opencode-kernel/adapter.ts) use `stream: false` (Ollama) or non-streaming Gemini/Codex calls. The user sees phase-level updates ("Navigating…", "Planning…") but not real-time token output. For a voice-based product, this means multi-second dead silences between phases.

### 🟡 B4: Instant Feedback is Phase-Level Only
The only thing the user sees immediately after submitting a prompt is:
1. `{ ok: true, queued: job_id }` — a queue confirmation
2. Then silence until the first `PIPELINE_EVENT` from the harness

There's no **acknowledgment of what the system is doing** between queue insertion and the first LLM completing. The harness cold-start + `Bun.sleep(500)` on line 52 of `index.ts` adds latency.

### 🟡 B5: No Sound Effects
No audio feedback at any point in the pipeline — no sounds for:
- Prompt received / accepted
- Processing started
- Phase transitions (navigate, plan, execute, synthesize)
- Success / error
- TTS uses browser `speechSynthesis` — no custom sound design

### 🟢 B6: Worker Polling Interval
300ms poll interval means up to 300ms of wasted latency between job arrival and pickup. Not critical but easy to fix.

---

## 3. Proposed Improvements

### 🎯 P1: Concurrent Worker (Multi-Job Processing)

**What:** Allow the worker to process N jobs in parallel instead of one-at-a-time.

**Where:** [worker.ts](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Core/gateway/worker.ts)

**How:**
```typescript
// Instead of: poll → process → sleep → poll
// Do: poll → spawn promise → continue polling (up to max_concurrency)
const MAX_CONCURRENT = 3;
const active = new Set<Promise<void>>();
```

---

### 🎯 P2: Parallel DAG Layer Execution (Implement `parallel-executor`)

**What:** Group topo-sorted DAG steps into layers; execute each layer concurrently via `Promise.all()`.

**Where:** [committer.ts](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Core/opencode-kernel/committer.ts)

**How:** Replace the sequential for-loop with layer-based execution:
```typescript
// Group steps by layer (no mutual dependencies within a layer)
const layers = topoLayers(dag);
for (const layer of layers) {
  await Promise.all(layer.map(step => executeStep(step, ctx)));
}
```

---

### 🎯 P3: Streaming Token Output

**What:** Stream LLM tokens to the A2UI in real-time during Navigate/Plan/Synthesize phases.

**Where:** 
- [adapter.ts](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Core/opencode-kernel/adapter.ts) — change `stream: true` for Ollama, use streaming APIs for Gemini/Codex
- [harness.ts](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Core/opencode-kernel/harness.ts) — broadcast token events
- [App.tsx](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Core/a2ui/src/App.tsx) — render streaming tokens

**New event type:**
```typescript
{ type: "PIPELINE_EVENT", phase: "stream_token", token: "Hello", phase_context: "synthesize" }
```

---

### 🎯 P4: Instant Acknowledge & Progress Events

**What:** Give the user immediate, rich feedback the moment a prompt is submitted, and throughout processing.

**Where:** 
- [index.ts](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Core/gateway/index.ts) — send richer acknowledgment
- [harness.ts](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Core/opencode-kernel/harness.ts) — add sub-phase events

**Proposed feedback timeline:**
| Moment | Event | Latency Target |
|--------|-------|-----------------|
| Prompt received | `ACKNOWLEDGED` + echo prompt back | <10ms |
| Job queued | `QUEUED` with job ID | <20ms |
| Harness picks up | `PROCESSING_STARTED` with model info | <350ms |
| Navigator begins | `NAVIGATE_STARTED` | immediate |
| Navigator token stream | `STREAM_TOKEN` | per-token |
| Navigator found caps | `NAVIGATE_DONE` + capability list | - |
| Planner begins | `PLAN_STARTED` | immediate |
| Plan ready | `PLAN_DONE` + step summary | - |
| Each DAG step starts | `STEP_STARTED` + step description | immediate |
| Each DAG step done | `STEP_DONE` | immediate |
| Synthesis streaming | `STREAM_TOKEN` (response tokens) | per-token |
| Response complete | `DONE` + full response | - |

---

### 🎯 P5: Sound Effects System

**What:** Add sound effects for key pipeline events — like Apple's system sounds but custom for newOS.

**Where:** A2UI frontend ([App.tsx](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Core/a2ui/src/App.tsx))

**Sounds to add:**
| Event | Sound Character |
|-------|----------------|
| Prompt accepted | Soft "ping" — like sending a message |
| Processing started | Subtle ambient hum or "power up" |
| Phase transition | Quiet click / tick |
| Success (done) | Satisfying chime — like macOS "Glass" |
| Error | Low, gentle "bonk" |
| Typing/streaming tokens | Very quiet keyboard tapping (optional) |

**Implementation:** Use `Web Audio API` with generated tones (no external files needed), or include small `.mp3`/`.webm` files in `a2ui/public/sounds/`.

---

### 🎯 P6: Event-Driven Worker (Replace Polling)

**What:** Use `@parcel/watcher` or `fs.watch` on `ready/` instead of polling every 300ms.

**Where:** [worker.ts](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Core/gateway/worker.ts)

**Benefit:** Zero-delay job pickup — as soon as `enqueue()` writes the file, the watcher fires.

---

## 4. Priority Matrix

| # | Improvement | Impact | Effort | Priority |
|---|-------------|--------|--------|----------|
| P4 | Instant acknowledge + progress events | 🔥 High — user perceives system as "alive" | Low | **1st** |
| P5 | Sound effects | 🔥 High — voice product needs sonic feedback | Low-Med | **2nd** |
| P3 | Token streaming | High — eliminates dead silences | Med | **3rd** |
| P2 | Parallel DAG execution | Med — faster multi-step tasks | Low | **4th** |
| P6 | Event-driven worker | Med — removes 300ms worst-case delay | Low | **5th** |
| P1 | Concurrent worker | Low (single-user system) | Med | **6th** |

---

## 5. What I'd Recommend Building First

For a voice-based agentic product, **perceived responsiveness > actual throughput**. The user should *always* know what the system is doing.

**Quick wins (can ship today):**
1. **P4** — Richer instant feedback on prompt submit + sub-phase events
2. **P5** — Sound effects via Web Audio API (synthesized tones, no asset files needed)
3. **P6** — Replace polling worker with watcher-triggered pickup

**Bigger wins (next session):**
4. **P3** — Streaming tokens from LLM to UI
5. **P2** — Parallel DAG layer execution

Let me know which ones you want me to build!
