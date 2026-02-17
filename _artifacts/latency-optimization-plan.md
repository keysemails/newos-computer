# Latency Optimization Plan

## Problem

The fast-ack response takes ~400–800ms more than it should because:
1. We're generating 4096 tokens (allocation overhead)
2. We're sending a system prompt (extra processing)
3. We're using default temperature 0.7 (slower sampling)
4. We're waiting for full TTS synthesis instead of streaming

## Solution

Optimize the `geminiChat` function and `runFastAck` call:

### 1. Update `geminiChat` Signature

Allow passing `GenerationConfig` options:

```typescript
async function geminiChat(
  messages: ...,
  model: string,
  options?: { temperature?: number; maxOutputTokens?: number }
): Promise<string>
```

### 2. Retune `runFastAck`

Use specific low-latency params:
- `maxOutputTokens: 64` (massive TTFT win)
- `temperature: 0.0` (greedy decoding is fastest)
- No system prompt (merge instructions into user prompt)

### 3. Pre-warming (Optional)

If still slow, we can add a `warmup()` function that sends a 1-token dummy request when the microphone activates, but let's do the config optimization first.

## Changes

1.  **[adapter.ts](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Core/opencode-kernel/adapter.ts)**:
    - Update `geminiChat` signature to accept `options`.
    - Pass `options` to the upstream Code Assist API payload.
    - Update `runFastAck` to pass `{ maxOutputTokens: 64, temperature: 0.0 }`.

## Verification

Run the existing tests. They should pass (logic is identical, just faster). Manually verify speed in UI.
