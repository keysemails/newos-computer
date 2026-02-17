---
name: text-ingest
description: >
  Receive a text prompt from the WebSocket endpoint, canonicalize it,
  and enqueue a JobEnvelope in `ready/`. This is the text → job pipeline.
---

# Text Ingest — WebSocket → Gateway → Queue

## When To Use
When a text message arrives on the Bun WebSocket server (port 3210).

## Protocol (WebSocket — JSON)

### Step 1: Receive text prompt
```json
{
  "type": "TEXT_PROMPT",
  "text": "show pics from last week",
  "context": {
    "domain": "05_creative",
    "goal": "media-management",
    "project": "photos",
    "space": "default"
  }
}
```

### Step 2: Canonicalize
```typescript
const canon = canonicalize(message.text, resolveSpacePath(message.context));
// "show pics from last week" → "show photos from last week"
```

### Step 3: Create JobEnvelope
```typescript
const envelope: JobEnvelope = {
  id: crypto.randomUUID(),
  source: "TEXT_PROMPT",
  intent: canon.canonical,
  context: message.context,
  timestamp: Date.now(),
  retry_count: 0,
  raw_input: canon.raw,
};
```

### Step 4: Enqueue
```typescript
await Bun.write(`~/.newos/queue/ready/${envelope.id}.json`, JSON.stringify(envelope));
```

### Step 5: Acknowledge
```json
{ "type": "ACK", "job_id": "<uuid>", "canonical_intent": "show photos from last week" }
```

## Skip Canonicalization (Programmatic)
If the message includes `"raw": true`, skip canonicalization:
```json
{ "type": "TEXT_PROMPT", "text": "exact intent text", "raw": true }
```

## Error Handling
- Invalid JSON → send `{ "type": "ERROR", "message": "Invalid JSON" }`
- Missing required fields → send `{ "type": "ERROR", "message": "Missing field: text" }`
- Queue write fails → send `{ "type": "ERROR", "message": "Queue unavailable" }` + retry once
