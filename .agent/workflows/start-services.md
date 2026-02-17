---
description: Start all newOS services (gateway, ASR server, A2UI dev server) so the UI is fully functional
---

# Start newOS Services

All three services must be running for the full voice-to-pipeline flow to work.

## Prerequisites
- `bun` installed
- Python venv set up at `newOS/Core/gateway/.venv/` (run `bash setup-asr.sh` if not)
- `ffmpeg` installed (`brew install ffmpeg`)

## Steps

// turbo-all

1. **Kill any stale processes** on the required ports:
```bash
lsof -ti:3210 -ti:8765 | xargs kill 2>/dev/null; sleep 1
```

2. **Start the Gateway** (serves UI + WebSocket on :3210):
```bash
cd newOS/Core/gateway && bun run index.ts &
```

3. **Start the ASR Server** (Whisper on :8765):
```bash
cd newOS/Core/gateway && .venv/bin/python3 -c "import asr_server; import asyncio; asyncio.run(asr_server.main())" &
```

4. **Start the A2UI Dev Server** (Vite HMR on :5173, optional for dev):
```bash
cd newOS/Core/a2ui && npm run dev &
```

5. **Verify all services are up**:
```bash
sleep 10 && echo "=== Port Check ===" && lsof -i :3210 -i :8765 | grep LISTEN && echo "=== Health ===" && curl -s http://localhost:3210/health
```

## Expected Output
```
=== Port Check ===
bun    XXXXX  ...  TCP *:3210 (LISTEN)
Python XXXXX  ...  TCP *:8765 (LISTEN)
=== Health ===
{"ok":true,"ws_clients":...,"model":"gemini-3-flash-preview"}
```

## Test Voice Input
1. Open http://localhost:3210 in Chrome
2. Hold spacebar → speak → release spacebar
3. Transcript should appear and submit to pipeline
