---
name: voice-ingest
description: >
  Receive ASR transcripts from the `asrd` daemon via Unix Domain Socket,
  run canonicalization, and enqueue a JobEnvelope in `ready/`.
  This is the voice → job pipeline entry point.
---

# Voice Ingest — ASR → Gateway → Queue

## When To Use
When the ASR daemon emits a `final` transcript event over `~/.newos/run/asr.sock`.

## Protocol (Unix Domain Socket — JSONL)

### Step 1: Connect to ASR socket
```bash
# asrd emits partial + final on this socket
ASR_SOCK="~/.newos/run/asr.sock"
```

### Step 2: Read transcript events
```jsonl
{ "type": "partial", "text": "Show me my...", "stability": 0.7 }
{ "type": "final", "text": "Show me my recent photos and videos", "language": "en", "confidence": 0.95 }
```

### Step 3: On `final` event — canonicalize
```typescript
const canon = canonicalize(event.text, spacePath);
// Returns { canonical: "show recent photos videos", raw: "Show me my recent photos and videos" }
```

### Step 4: Create JobEnvelope
```typescript
const envelope: JobEnvelope = {
  id: crypto.randomUUID(),
  source: "OMNILINGUAL_ASR",
  intent: canon.canonical,
  context: resolveSpaceContext(process.cwd()),
  timestamp: Date.now(),
  retry_count: 0,
  raw_input: canon.raw,
};
```

### Step 5: Enqueue
```typescript
await Bun.write(`~/.newos/queue/ready/${envelope.id}.json`, JSON.stringify(envelope));
```

## Error Handling
- If `asrd` socket is unavailable → retry with exponential backoff (100ms, 200ms, 400ms)
- If canonicalize fails → enqueue with raw text (graceful degradation)
- If queue write fails → log error, retry once

## Relay to A2UI
While connected to `asr.sock`, **also** relay `partial` events to A2UI via `ui.sock`:
```json
{
  "type": "UI_PATCH",
  "surface_id": "voice-listen-001",
  "patch": [
    { "op": "replace", "path": "/props/transcript", "value": "Show me my..." },
    { "op": "replace", "path": "/props/stability", "value": 0.7 }
  ]
}
```
