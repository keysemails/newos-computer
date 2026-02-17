# Instant Voice Response — Implementation Plan

## Problem

After the user sends a voice command, they wait **3–8 seconds** in silence while the full pipeline runs (Navigate → Plan → Meta-Plan → Commit → Synthesize). The response only arrives after the Synthesizer runs at the very end.

## Solution: Dual-Track Response

Fire a **fast Gemini Flash acknowledgment** in parallel with the Navigator — same model, same auth, zero new dependencies. The user gets an instant conversational response in ~300ms while the deep agentic pipeline works in the background.

```mermaid
sequenceDiagram
    participant User
    participant A2UI
    participant Harness
    participant Flash as Gemini Flash (fast-ack)
    participant Pipeline as Deep Pipeline

    User->>A2UI: "create a dashboard"
    A2UI->>Harness: processJob()

    par Instant Response Track
        Harness->>Flash: geminiChat("acknowledge intent")
        Flash-->>Harness: "Got it — I'll set up a dashboard for you"
        Harness-->>A2UI: PIPELINE_EVENT { phase: "fast-ack", response: "..." }
        A2UI-->>User: TTS + display (300ms)
    and Deep Pipeline Track
        Harness->>Pipeline: Navigator → Planner → Meta-Plan → Commit
        Pipeline-->>Harness: full execution trace
        Harness->>Harness: Synthesizer (rich summary)
        Harness-->>A2UI: PIPELINE_EVENT { phase: "done", response: "..." }
        A2UI-->>User: Updated response with execution details
    end
```

## Proposed Changes

### Adapter Layer

#### [MODIFY] [adapter.ts](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Core/opencode-kernel/adapter.ts)

Add a `runFastAck()` method to the `KernelAdapter` interface and all 3 implementations:

```typescript
// In KernelAdapter interface (line 24)
runFastAck(session: Session, intent: string): Promise<string>;
```

Implementation in `GeminiKernelAdapter`:

```typescript
async runFastAck(_session: Session, intent: string): Promise<string> {
  return geminiChat([
    {
      role: "system",
      content: `You are newOS, a voice-first AI operating system. The user just gave a voice command. Respond with a brief, warm acknowledgment (1-2 sentences max) that confirms you understood and are working on it. Be conversational, not robotic. Don't explain what you'll do technically — just confirm naturally, like a smart assistant would.`
    },
    { role: "user", content: intent }
  ], this.model);
}
```

Same pattern for `OllamaKernelAdapter` (uses `ollamaChat`) and `MockKernelAdapter` (returns a canned string).

> [!NOTE]
> The fast-ack uses the **same `geminiChat()` function** with the same OAuth token and model (`gemini-3-flash-preview`). No new API calls, endpoints, or auth. With `maxOutputTokens: 4096` on Flash, a 1-2 sentence response arrives in ~200-400ms.

---

### Pipeline (Harness)

#### [MODIFY] [harness.ts](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Core/opencode-kernel/harness.ts)

Change the `processJob()` function to run `runFastAck()` in parallel with the Navigator:

```diff
 // ─── Navigator ───
+// ─── Fast Ack + Navigator (parallel) ───
+const [caps, fastAck] = await Promise.all([
+  (async () => {
     await appendTrace(envelope.id, { ts: Date.now(), event: "navigator_started", intent: envelope.intent });
     emit({ phase: "navigate", model: "loading…", detail: `Searching capabilities for "${envelope.intent}"…` });
-    const caps = await adapter.runNavigator(session, envelope.intent);
+    return adapter.runNavigator(session, envelope.intent);
+  })(),
+  (async () => {
+    await appendTrace(envelope.id, { ts: Date.now(), event: "fast_ack_started" });
+    try {
+      const ack = await adapter.runFastAck(session, envelope.intent);
+      emit({ phase: "fast-ack", model: "gemini-3-flash", detail: "Instant response", response: ack });
+      await appendTrace(envelope.id, { ts: Date.now(), event: "fast_ack_completed" });
+      return ack;
+    } catch {
+      return null; // fast-ack failure is non-fatal
+    }
+  })(),
+]);
```

> [!IMPORTANT]
> The fast-ack is **fire-and-forget for the pipeline**. If it fails, the pipeline continues. The `fastAck` result is not used anywhere else — it's purely for immediate user feedback.

---

### A2UI (UI)

#### [MODIFY] [App.tsx](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Core/a2ui/src/App.tsx)

Add handling for the `fast-ack` phase — display the quick response immediately and speak it via TTS, but **don't lock the UI** or clear anything when the full response arrives later:

```diff
+              else if (phase === "fast-ack") {
+                // Instant acknowledgment — show and speak immediately
+                if (responseText) {
+                  fadeOutConsole();
+                  setTimeout(() => {
+                    setResponse({ text: responseText, model: model ?? "flash" });
+                    if (!spokeRef.current) { spokeRef.current = true; speakResponse(responseText); }
+                  }, 200);
+                }
+              }
```

Then update the `done` handler to **replace** the fast-ack response with the richer synthesis:

```diff
               } else if (phase === "done") {
                 if (responseText) {
                   fadeOutConsole();
                   setTimeout(() => {
-                    setResponse((prev) => {
-                      if (!prev && !spokeRef.current) { spokeRef.current = true; speakResponse(responseText); }
-                      return prev ?? { text: responseText, model: model ?? "model" };
-                    });
+                    setResponse({ text: responseText, model: model ?? "model" });
+                    // Don't re-speak if we already spoke the fast-ack
                   }, 400);
                 }
                 setProcessing(false);
               }
```

> [!NOTE]
> The fast-ack response is displayed first. When the full synthesis arrives (phase `done`), it **replaces** the fast-ack text silently — no second TTS. The user sees a natural upgrade from quick acknowledgment → detailed response.

---

### Summary of Changes

| File | Change | LOC |
|------|--------|-----|
| `adapter.ts` | Add `runFastAck()` to interface + 3 implementations | ~25 |
| `harness.ts` | `Promise.all([navigator, fastAck])` fork | ~15 |
| `App.tsx` | Handle `fast-ack` phase + update `done` handler | ~12 |
| **Total** | | **~52 LOC** |

**No new dependencies, no new APIs, no new auth.** Uses the same `geminiChat()` / `ollamaChat()` / mock functions already in the adapter.

---

## Verification Plan

### Automated Tests

The existing tests should still pass since this is an additive change:

```bash
cd ~/Desktop/Workspaces/newos-computer/newOS/Core/opencode-kernel
bun test
```

### Manual Verification

1. **Start the server:**
   ```bash
   cd ~/Desktop/Workspaces/newos-computer
   kill $(lsof -ti:3210) 2>/dev/null
   bun run newOS/Core/a2ui/server.ts
   ```

2. **Open http://localhost:3210 in the browser**

3. **Send a voice or text command** (e.g., "create a dashboard")

4. **Expected behavior:**
   - Within ~300ms: A conversational acknowledgment appears (e.g., "Got it — I'll set up a dashboard for you") and is spoken via TTS
   - The console continues showing pipeline progress (navigate, plan, execute…)
   - After full pipeline completes (3-8s): The response text updates to the richer synthesis
   - TTS does NOT fire a second time — the fast-ack speech is the only one

5. **Verify no regressions:**
   - Previous pipeline phases (navigate, plan, meta-plan, execute, done) still display correctly
   - Error handling still works (try an invalid command)
   - Mock mode (`NEWOS_MOCK_LLM=1`) still works
