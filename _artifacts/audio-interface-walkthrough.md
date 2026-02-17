# Audio Interface — Walkthrough

## What Was Built

A complete real-time voice input pipeline for newOS, replacing all ASR stubs with a working implementation. Includes word-level audio-text synchronization and custom vocabulary support.

### Files Created

| File | Purpose |
|------|---------|
| [asr_server.py](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Core/gateway/asr_server.py) | Python WebSocket ASR server using `mlx-whisper` |
| [requirements.txt](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Core/gateway/requirements.txt) | Python dependencies |
| [setup-asr.sh](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Core/gateway/setup-asr.sh) | One-command install script |
| [pcm-processor.js](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Core/a2ui/public/pcm-processor.js) | AudioWorklet for low-latency mic capture |

### Files Modified

| File | Change |
|------|--------|
| [App.tsx](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Core/a2ui/src/App.tsx) | Added mic button + `useASR` hook for voice capture |
| [index.css](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Core/a2ui/src/index.css) | Mic button styles, pulsing animation |
| [index.ts](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Core/gateway/index.ts) | `VOICE_PROMPT` handler with `source: "OMNILINGUAL_ASR"` |

---

## Architecture

```
Browser (Chrome)                    Python ASR Server (:8765)
┌──────────────────┐               ┌──────────────────────┐
│ getUserMedia()   │               │ mlx-whisper          │
│ → AudioContext   │               │ (whisper-large-v3-   │
│   (16kHz)        │               │  turbo via MLX)      │
│ → AudioWorklet   │──PCM16 WS──→ │                      │
│   (pcm-processor)│               │ partial/final JSONL  │
│                  │←─────────────│                      │
│ Display partial  │               └──────────────────────┘
│ transcript       │
│                  │
│ On final:        │               Bun Gateway (:3210)
│ VOICE_PROMPT ────│──────WS────→ ┌────────────────────┐
│                  │               │ canonicalize()      │
└──────────────────┘               │ → JobEnvelope       │
                                   │ → queue/ready/      │
                                   └────────────────────┘
```

---

## Chrome on Mac — Low Latency Guide

The implementation uses these optimizations for minimal latency:

1. **AudioWorklet** (not ScriptProcessorNode) — audio processing on the audio rendering thread, zero main thread blocking
2. **16kHz sample rate** in `AudioContext` — matches Whisper's native rate, no resampling needed
3. **250ms chunk size** — 4000 samples per buffer, sub-second round-trip
4. **Disabled AGC/Echo/Noise** — `getUserMedia` constraints eliminate browser processing latency:
   ```js
   { echoCancellation: false, autoGainControl: false, noiseSuppression: false }
   ```
5. **Direct PCM16 binary** — `ArrayBuffer` over WebSocket, no JSON serialization overhead
6. **Silence detection server-side** — 1.5s silence threshold auto-finalizes transcript

### Optional Chrome Flags
- `chrome://flags/#enable-webrtc-apm-pipeline` — experimental audio processing pipeline (may reduce latency further)

---

## How To Run

### 1. Start ASR Server (first terminal)
```bash
cd ~/newOS/Core/gateway
source .venv/bin/activate    # or: bash setup-asr.sh (first time)
python3 asr_server.py
```
> First run downloads ~1.5GB Whisper model. Subsequent starts are instant.

### 2. Start Gateway (second terminal)
```bash
cd ~/newOS/Core/gateway
bun run index.ts
```

### 3. Open Chrome
Navigate to `http://localhost:3210` → click the **mic button** → grant permission → speak.

---

## Test Results

| Test | Result |
|------|--------|
| Gateway unit tests (`bun test`) | ✅ 19/19 pass |
| A2UI build (`bun run build`) | ✅ 45 modules, 373ms |
| ASR server startup | ✅ Model loaded, listening on :8765 |
| `pcm-processor.js` in dist | ✅ Vite copies from `public/` |
