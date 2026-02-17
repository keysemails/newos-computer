# Wire Real LLM Reasoning Into the A2UI Pipeline

## Problem

Right now the pipeline is **fully simulated** — when you send a prompt, the Gateway broadcasts hardcoded status messages with fake delays. Nothing actually calls an LLM. Here's the gap:

```mermaid
graph LR
    UI["A2UI Prompt Bar"] -->|WebSocket| GW["Gateway"]
    GW -->|enqueue| Q["Filesystem Queue"]
    Q -.->|worker NOT running| H["Harness (gateway.sock)"]
    H -.->|MockKernelAdapter| LLM["❌ No LLM Call"]
    H -.->|no broadcast| UI
```

### What's missing (3 things)

| # | Gap | Current State | What's Needed |
|---|-----|---------------|---------------|
| 1 | **No real LLM adapter** | `MockKernelAdapter` returns hardcoded responses | Replace with `AnthropicAdapter` that calls Claude API for planning + synthesis |
| 2 | **Harness doesn't broadcast events to UI** | Writes trace to disk but doesn't send events to WebSocket clients | Harness needs to push `PIPELINE_EVENT` messages to `ui.sock` → Gateway → Browser |
| 3 | **Worker not started with Gateway** | Worker loop exists but isn't imported by `gateway/index.ts` | Start the worker + harness together so the full chain flows |

> [!IMPORTANT]
> You will need a valid `ANTHROPIC_API_KEY` env var to call Claude. If you'd prefer a different provider (OpenAI, local Ollama, etc.), let me know.

## Proposed Changes

### 1. LLM Adapter — Replace Mock with Real Anthropic Calls

#### [MODIFY] [adapter.ts](file:///Users/sofianedelloue/newOS/Core/opencode-kernel/adapter.ts)

- Add `AnthropicKernelAdapter` class implementing the existing `KernelAdapter` interface
- `runNavigator()` — Use a fast, cheap call (Claude Haiku or even a local heuristic) to select capabilities from Controls index
- `runPlanner()` — Call **Claude Sonnet** with the user's intent + ranked capabilities → generate an EffectDAG JSON
- `runSynthesizer()` — Call **Claude Sonnet** with the execution results → produce a natural language response
- Each method streams its output via an `onEvent` callback so the harness can relay token-by-token reasoning to the UI

### 2. Event Broadcasting — Harness → UI Socket Bridge

#### [MODIFY] [harness.ts](file:///Users/sofianedelloue/newOS/Core/opencode-kernel/harness.ts)

- After each pipeline phase, write a `PIPELINE_EVENT` to `ui.sock` (the Gateway's WebSocket bridge)
- Include: `phase`, `model` name being used, `detail` (natural language progress), and the `response` text from the Synthesizer
- The final event includes the full natural language response

### 3. Gateway Wiring — Connect Worker + Remove Simulation

#### [MODIFY] [index.ts](file:///Users/sofianedelloue/newOS/Core/gateway/index.ts)

- Remove the `simulatePipeline()` function
- Start the worker loop (`startWorker()`) alongside the Gateway so queued jobs flow to the harness
- Optionally: start the harness process if not already running

### 4. UI Response Component — Show Model + Natural Language

#### [MODIFY] [App.tsx](file:///Users/sofianedelloue/newOS/Core/a2ui/src/App.tsx)

- Handle a new `PIPELINE_EVENT` phase `"response"` that carries the Synthesizer's natural language answer
- Render it in a distinct "Response" card below the activity feed — showing model name, response text, and latency
- Show which model is powering each phase in the activity feed (e.g., "🧭 Navigator [haiku] …", "📐 Planner [claude-sonnet] …")

## Verification Plan

### Automated

1. **Unit test the Anthropic adapter** (requires API key):
   ```bash
   cd ~/newOS/Core/opencode-kernel && ANTHROPIC_API_KEY=$KEY bun test adapter.test.ts
   ```

2. **Existing harness + committer tests still pass**:
   ```bash
   cd ~/newOS/Core/opencode-kernel && bun test
   ```

### Manual / Browser

1. Start Gateway: `bun run ~/newOS/Core/gateway/index.ts`
2. Open `http://localhost:3210`
3. Send a prompt like "What files are in my Controls directory?"
4. **Verify**: Activity feed shows real model names (e.g., `[claude-sonnet-4-20250514]`)
5. **Verify**: A natural language response appears below the feed
6. **Verify**: Latency is real, not hardcoded delays
