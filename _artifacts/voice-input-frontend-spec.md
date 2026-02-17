# Voice Input — Frontend Developer Specification

**Module:** A2UI Voice Capture
**Last updated:** 2026-02-17
**Status:** Implemented, ready for integration

---

## 1. What This Is

A browser-native microphone capture system that streams audio to a local ASR (Automatic Speech Recognition) server and feeds transcripts into the newOS pipeline. No cloud APIs, no third-party SDKs — everything runs locally on the Mac.

```
┌─────────────── Browser ───────────────┐      ┌─── Local Machine ───┐
│                                       │      │                     │
│  getUserMedia → AudioWorklet          │      │  Python ASR Server  │
│       ↓                               │      │  (mlx-whisper)      │
│  PCM16 binary chunks (250ms)    ──WS──│─────→│  ws://localhost:8765│
│                                       │      │                     │
│  partial/final JSON events      ←─WS──│←─────│  JSONL responses    │
│       ↓                               │      └─────────────────────┘
│  On "final":                          │
│  send VOICE_PROMPT to gateway   ──WS──│─────→ Bun Gateway :3210
│                                       │
└───────────────────────────────────────┘
```

**Two separate WebSocket connections:**

| Connection | URL | Direction | Payload |
|---|---|---|---|
| **ASR** | `ws://localhost:8765` | Browser ↔ ASR server | Binary PCM16 out, JSON events back |
| **Gateway** | `ws://localhost:3210/ws` | Browser ↔ Gateway | JSON messages (same as text prompts) |

---

## 2. Audio Capture Pipeline

### Step 1: Get Microphone Access

```typescript
const stream = await navigator.mediaDevices.getUserMedia({
  audio: {
    channelCount: 1,        // Mono — Whisper expects mono
    sampleRate: 16000,      // 16kHz — Whisper's native rate, zero resampling
    echoCancellation: false, // OFF — no duplex audio, saves ~5ms latency
    autoGainControl: false,  // OFF — prevents AGC latency spikes
    noiseSuppression: false, // OFF — model handles noise, saves ~3ms
  },
});
```

> [!IMPORTANT]
> All three processing flags **must be false**. Enabling any of them adds 5-15ms latency per frame and can cause audio artifacts that degrade Whisper accuracy.

### Step 2: Create AudioContext at 16kHz

```typescript
const ctx = new AudioContext({ sampleRate: 16000 });
```

> [!WARNING]
> If you omit `sampleRate: 16000`, Chrome defaults to 48kHz and the AudioWorklet will produce 3× more data that the server has to downsample. This kills latency.

### Step 3: Load the AudioWorklet

```typescript
await ctx.audioWorklet.addModule("/pcm-processor.js");
```

The file lives at `public/pcm-processor.js` (Vite copies it to `dist/` at build time). It runs on the **audio rendering thread** — not the main thread.

### Step 4: Wire the Audio Graph

```typescript
const source = ctx.createMediaStreamSource(stream);
const workletNode = new AudioWorkletNode(ctx, "pcm-processor");

// AudioWorklet posts ArrayBuffer chunks to main thread
workletNode.port.onmessage = (e: MessageEvent) => {
  if (asrWebSocket.readyState === WebSocket.OPEN) {
    asrWebSocket.send(e.data as ArrayBuffer); // Binary frame
  }
};

source.connect(workletNode);
workletNode.connect(ctx.destination); // Required for processing to run
```

---

## 3. AudioWorklet Processor (`pcm-processor.js`)

This file is **not bundled by Vite** — it must live in `public/` and is loaded at runtime via `addModule()`.

**What it does:**
- Receives 128-sample audio frames from the browser audio thread (~8ms at 16kHz)
- Accumulates into a 4000-sample buffer (250ms at 16kHz)
- Converts `Float32 [-1, 1]` → `Int16 [-32768, 32767]` (PCM16)
- Posts the `ArrayBuffer` to the main thread via `port.postMessage(buffer, [buffer])`

**You should never need to modify this file** unless changing the chunk size. If you do:

| Chunk size | Samples @ 16kHz | Latency | Tradeoff |
|---|---|---|---|
| 125ms | 2000 | Lower | More WebSocket frames, higher CPU |
| **250ms** | **4000** | **Default** | **Best balance** |
| 500ms | 8000 | Higher | Fewer frames, slower partials |

---

## 4. ASR WebSocket Protocol

### Connection

```typescript
const ws = new WebSocket("ws://localhost:8765");
ws.binaryType = "arraybuffer"; // REQUIRED — we send binary PCM16
```

### Outbound: Audio Chunks (Binary)

Send raw `ArrayBuffer` frames directly from the AudioWorklet. No JSON wrapping, no base64 — pure binary PCM16 little-endian.

```typescript
ws.send(arrayBuffer); // Int16Array.buffer from AudioWorklet
```

### Outbound: Control Messages (JSON string)

```typescript
// Force-finalize when user clicks "stop"
ws.send(JSON.stringify({ type: "stop" }));
```

### Inbound: Transcript Events (JSON string)

Two event types come back:

#### Partial (during speech)

```json
{
  "type": "partial",
  "text": "Show me my recent",
  "stability": 0.7
}
```

- `stability`: `0.0` → `1.0` — how likely this text will remain in the final transcript
- Partials arrive every ~1-2 seconds during active speech
- **Display immediately** — replace the previous partial

#### Final (after silence)

```json
{
  "type": "final",
  "text": "Show me my recent photos and videos",
  "language": "en",
  "confidence": 0.95
}
```

- Emitted after ~1.5 seconds of silence
- `confidence`: `0.0` → `1.0` — speech probability
- **This is the transcript you submit to the gateway**

---

## 5. Gateway Submission

When you receive a `final` event, submit to the gateway WebSocket (the same one used for text prompts):

```typescript
gatewayWs.send(JSON.stringify({
  type: "VOICE_PROMPT",   // NOT "TEXT_PROMPT"
  intent: finalEvent.text
}));
```

The gateway handles it identically to `TEXT_PROMPT` but tags the `JobEnvelope` with `source: "OMNILINGUAL_ASR"` for traceability.

**Response format** (same as text):
```json
{ "ok": true, "queued": "uuid-here", "intent": "canonicalized text" }
```

---

## 6. UI States

The mic button cycles through these states:

```
IDLE ──click──→ LISTENING ──silence──→ PROCESSING ──response──→ IDLE
                    │                       ↑
                    └──click (stop)─────────┘
```

| State | Mic Button | Input Field | Action |
|---|---|---|---|
| **IDLE** | 🎤 icon (dim) | Editable, placeholder "Ask newOS anything…" | Click → start recording |
| **LISTENING** | ● pulsing dot | Read-only, shows partial transcript | Click → stop & finalize |
| **PROCESSING** | Spinner (same as text) | Disabled | Pipeline running |

### CSS Classes

| Class | Applied when |
|---|---|
| `.mic-btn` | Always on the mic button |
| `.mic-btn.mic-active` | Recording is active |
| `.mic-pulse` | The pulsing dot element (replaces SVG icon) |
| `.recording-input` | On the input field during recording |

---

## 7. Cleanup

When stopping recording, **clean up in this exact order:**

```typescript
// 1. Send stop signal to ASR (triggers final transcript for remaining buffer)
asrWs.send(JSON.stringify({ type: "stop" }));

// 2. Wait briefly for final transcript, then close ASR WebSocket
setTimeout(() => asrWs.close(), 2000);

// 3. Disconnect AudioWorklet
workletNode.disconnect();

// 4. Close AudioContext
audioContext.close();

// 5. Stop all mic tracks
stream.getTracks().forEach(t => t.stop());
```

> [!CAUTION]
> If you skip step 5, the browser mic indicator (red dot in tab) stays on. Always stop tracks.

---

## 8. Error Handling

| Scenario | What happens | What to do |
|---|---|---|
| Mic permission denied | `getUserMedia` throws `NotAllowedError` | Show toast: "Microphone access required" |
| ASR server not running | WebSocket fails to connect | Show toast: "ASR server offline", keep text input working |
| ASR WebSocket drops mid-recording | `onclose` fires | Stop recording, clean up, show toast |
| No speech detected | `final` with empty `text` | Ignore, don't submit to gateway |
| Chrome blocks autoplay AudioContext | `AudioContext` state is `"suspended"` | Call `ctx.resume()` on user gesture |

---

## 9. Latency Budget

| Segment | Target | Notes |
|---|---|---|
| Mic → AudioWorklet buffer | 250ms | Fixed by chunk size |
| WebSocket send | < 1ms | localhost, binary frames |
| Whisper inference | 100-500ms | Depends on audio length |
| WebSocket receive | < 1ms | localhost |
| React re-render | < 16ms | Single `setState` call |
| **Total round-trip** | **~350-750ms** | First partial visible |

---

## 10. File Reference

| File | Location | What it does |
|---|---|---|
| [pcm-processor.js](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Core/a2ui/public/pcm-processor.js) | `public/` (static) | AudioWorklet: Float32→PCM16, 250ms chunks |
| [App.tsx](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Core/a2ui/src/App.tsx) | `src/` | `useASR` hook: mic capture + ASR WebSocket |
| [index.css](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Core/a2ui/src/index.css) | `src/` | `.mic-btn`, `.mic-pulse`, `.recording-input` |
| [asr_server.py](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Core/gateway/asr_server.py) | `gateway/` | Python WebSocket ASR server (don't touch) |
| [index.ts](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Core/gateway/index.ts) | `gateway/` | VOICE_PROMPT handler (don't touch) |

---

## 11. Quick Test Checklist

```
□ Open http://localhost:3210 in Chrome
□ Mic icon visible next to input field
□ Click mic → Chrome permission prompt appears
□ Grant permission → pulsing dot replaces mic icon
□ Speak → partial transcript appears in input field
□ Stop speaking → after ~1.5s, transcript submits to pipeline
□ Console shows "→ [your transcript]" line
□ Pipeline processes normally (same as text input)
□ Click pulsing dot → recording stops immediately
□ Tab mic indicator (red dot) disappears after stop
```
