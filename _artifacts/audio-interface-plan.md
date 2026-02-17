# Audio Interface — mlx-whisper ASR + Browser Mic Integration

## Problem

There is **no real audio interface** in newOS. The existing code consists entirely of stubs:
- `asrd.ts` / `asrd-stub.ts` — emit hardcoded simulated transcript events
- `VoiceListen.tsx` — display-only component, no mic capture
- `App.tsx` — text input + TTS output only, no voice input

The PRD specifies `mlx-whisper` (Whisper large-v3 on Apple Silicon via MLX) as the ASR engine. The user mentioned "omnilingual ASR from Meta" — `mlx-whisper` **is** the recommended path per the PRD (battle-tested, ~10× real-time on M-series). Meta's MMS is overkill for MVP per CTO recommendation.

## Architecture

```mermaid
sequenceDiagram
    participant Browser as Chrome (A2UI)
    participant GW as Bun Gateway :3210
    participant ASR as Python ASR Server :8765

    Browser->>Browser: getUserMedia() → AudioWorklet
    Browser->>ASR: WebSocket: raw PCM16 chunks (250ms)
    ASR->>ASR: mlx-whisper transcribe
    ASR->>Browser: WebSocket: {"type":"partial/final", "text":"..."}
    Browser->>GW: WebSocket: {"type":"VOICE_PROMPT", "intent":"..."}
    GW->>GW: canonicalize → enqueue JobEnvelope
```

**Why this architecture?**
- **Lowest latency**: Direct browser → ASR WebSocket bypasses the gateway for audio data (no double-hop)
- **AudioWorklet**: Runs on audio thread, prevents main thread jank
- **PCM16 @ 16kHz**: Native Whisper input format — no transcoding overhead
- **250ms chunks**: Sweet spot between latency (~250ms) and transcription quality

## User Review Required

> [!IMPORTANT]
> The PRD recommends `mlx-whisper` (OpenAI Whisper via MLX), not Meta's MMS model. Both are excellent, but `mlx-whisper` is battle-tested on Apple Silicon with ~10× real-time performance. **Should I proceed with `mlx-whisper` as the PRD specifies, or do you specifically want Meta MMS?**

> [!WARNING]
> The Python ASR server will download the Whisper large-v3 model (~3GB) on first run. A lighter `whisper-large-v3-turbo` model (~1.5GB) is also available if you want faster startup.

---

## Proposed Changes

### Python ASR Server (NEW)

#### [NEW] [asr_server.py](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Core/gateway/asr_server.py)

A standalone Python WebSocket server that:
1. Accepts raw PCM16 audio chunks over WebSocket on `ws://localhost:8765`
2. Accumulates chunks into a buffer
3. Runs `mlx_whisper.transcribe()` on accumulated audio
4. Emits `partial` events during speech, `final` event after silence detection
5. Also writes events to `~/.newos/run/asr.sock` for the existing gateway ingest pipeline

#### [NEW] [requirements.txt](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Core/gateway/requirements.txt)

```
mlx-whisper>=0.4.0
websockets>=12.0
numpy>=1.26
```

#### [NEW] [setup-asr.sh](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Core/gateway/setup-asr.sh)

Install script: creates venv, installs dependencies, verifies `ffmpeg`.

---

### Browser Mic Capture (A2UI)

#### [MODIFY] [App.tsx](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Core/a2ui/src/App.tsx)

- Add a **mic button** next to the text input (toggles recording)
- On click: `navigator.mediaDevices.getUserMedia()` → `AudioContext` → `AudioWorkletNode`
- Stream PCM16 chunks via a dedicated WebSocket to the ASR server (`ws://localhost:8765`)
- Receive partial/final transcripts back
- On `final`: send `{ type: "VOICE_PROMPT", intent: text }` to gateway WebSocket (same as text prompt)
- Display live partial transcript in the prompt input field
- Visual feedback: pulsing dot when listening

#### [NEW] [pcm-processor.js](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Core/a2ui/public/pcm-processor.js)

AudioWorklet processor that:
- Receives 128-sample audio frames on the audio thread
- Accumulates into 250ms chunks (4000 samples @ 16kHz)
- Posts PCM16 Int16Array buffers to main thread via `port.postMessage()`

#### [MODIFY] [index.css](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Core/a2ui/src/index.css)

- Add mic button styles (matches existing B&W design system)
- Pulsing animation for active recording state
- Transcript overlay styles

---

### Gateway Integration

#### [MODIFY] [index.ts](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Core/gateway/index.ts)

- Add handler for `VOICE_PROMPT` message type (same as `TEXT_PROMPT` but with `source: "OMNILINGUAL_ASR"`)

---

## Chrome on Mac — Low Latency Guide

The implementation will include these optimizations, documented in the code:

1. **AudioWorklet** instead of ScriptProcessorNode — runs on audio thread (no main thread blocking)
2. **16kHz sample rate** in AudioContext — matches Whisper's native rate (no resampling)
3. **250ms chunk size** — sub-second round-trip latency
4. **Auto-gain control disabled** via `getUserMedia` constraints — prevents AGC latency
5. **Echo cancellation disabled** — we're not doing duplex audio
6. **`chrome://flags/#enable-webrtc-apm-pipeline`** — can be toggled for even lower latency (optional)

---

## Verification Plan

### Automated Tests

1. **Existing gateway tests** — verify no regressions:
   ```bash
   cd ~/newOS/Core/gateway && bun test
   ```
   These cover schemas, canonicalization, and queue operations.

2. **ASR server smoke test** — verify the Python server starts and responds:
   ```bash
   cd ~/newOS/Core/gateway && python3 -c "
   import asyncio, websockets, struct
   async def test():
       async with websockets.connect('ws://localhost:8765') as ws:
           # Send 1 second of silence (16000 samples of zeros)
           silence = struct.pack('<' + 'h' * 16000, *([0] * 16000))
           await ws.send(silence)
           response = await asyncio.wait_for(ws.recv(), timeout=10)
           print('Response:', response)
   asyncio.run(test())
   "
   ```

3. **A2UI build verification** — verify the frontend compiles:
   ```bash
   cd ~/newOS/Core/a2ui && bun run build
   ```

### Manual Verification (Browser)

1. Start the ASR server: `cd ~/newOS/Core/gateway && python3 asr_server.py`
2. Start the gateway: `cd ~/newOS/Core/gateway && bun run index.ts`
3. Open Chrome at `http://localhost:3210`
4. Click the mic button → Chrome should ask for microphone permission → grant it
5. Speak "Show me my recent photos" → should see partial transcript text appearing live
6. After ~1s of silence → transcript finalizes and sends to pipeline
7. Check console log for `{ source: "OMNILINGUAL_ASR" }` job envelope
