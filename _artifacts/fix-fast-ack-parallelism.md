# Fix Fast-Ack Parallelism — Implementation Plan

## Problem

The `Promise.all([navigator, fastAck])` structure is correct — both start at the same millisecond. But the **Gemini Code Assist API enforces 1 concurrent request per user**. The second request gets a 429 `RATE_LIMIT_EXCEEDED` and waits ~11 seconds.

**Trace evidence:**
```
ts: 1771352623049  navigator_started      ← same ms
ts: 1771352623049  fast_ack_started        ← same ms
ts: 1771352623838  run_failed: 429         ← navigator got through, fast-ack rate-limited
ts: 1771352634331  fast_ack_completed      ← 11 seconds later
```

## Solution: Route fast-ack through Ollama (local model)

Use `ollamaChat()` for the fast-ack instead of `geminiChat()`. The fast-ack task is trivial (1-2 sentence acknowledgment) — well within the capability of a local 4B model. This gives **true parallelism** since the navigator hits Google's API while the fast-ack runs on local compute.

> [!NOTE]
> Claude Code independently confirmed this is the best architecture. The `ollamaChat()` function and `stripThinking()` helper are already wired up in adapter.ts.

## Proposed Changes

### [MODIFY] [adapter.ts](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Core/opencode-kernel/adapter.ts)

In `GeminiKernelAdapter.runFastAck()` and `CodexKernelAdapter.runFastAck()`, swap `geminiChat()`/`codexChat()` for `ollamaChat()`:

```diff
 // GeminiKernelAdapter
 async runFastAck(_session: Session, intent: string): Promise<string> {
-    return geminiChat([...], this.model);
+    // Use local Ollama — avoids 429 contention with navigator on Gemini API
+    const raw = await ollamaChat([...]);
+    return stripThinking(raw);
 }
```

Same change for `CodexKernelAdapter.runFastAck()`.

No changes to `harness.ts` — the `Promise.all` structure is correct.
No changes to `App.tsx` — the fast-ack phase handler is correct.

## Verification Plan

### Automated Tests
```bash
cd ~/Desktop/Workspaces/newos-computer/newOS/Core/opencode-kernel && bun test
```

### Manual Verification
1. Open http://localhost:3211
2. Send a voice command
3. **Expected**: fast-ack response appears within ~1s (Ollama local), while reasoning continues on the right
4. Check trace: `fast_ack_completed` timestamp should be within 1-2s of `fast_ack_started` (not 11s)
