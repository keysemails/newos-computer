---
name: job-intake
description: >
  Receive a validated JobEnvelope from the Gateway via Unix Domain Socket,
  start a new OpenCode session, and kick off the 3-phase cognitive pipeline
  (Navigate → Plan → Commit). This is the entry point for all work that
  flows into the OpenCode cognitive kernel.
tags: [domain:core, interface:gateway, module:opencode-core]
inputs:
  id: string               # UUID of the job
  source: string            # OMNILINGUAL_ASR | TEXT_PROMPT | TRIGGER | SERVICE
  intent: string            # Canonicalized user request
  context:
    domain: string          # e.g. '04_engineering'
    goal: string
    project: string
    space: string           # pwd context
  timestamp: number
outputs:
  session_id: string        # OpenCode session ID
  status: string            # "accepted" | "rejected" | "error"
  reason: string?           # If rejected, why
---

# job-intake

## Purpose

This skill defines the interface through which the Gateway delivers work to
the OpenCode Core. The harness process listens on `~/.newos/run/gateway.sock`
and receives JSONL-encoded `JobEnvelope` messages. For each valid envelope,
it starts a new OpenCode headless session and initiates the cognitive pipeline.

## When This Fires

Every user interaction ultimately becomes a `JobEnvelope` that arrives here:
- Voice prompt → ASR → canonicalize → `JobEnvelope` → **job-intake**
- Text typed in UI → `JobEnvelope` → **job-intake**
- Cron trigger fires → `trigger-resolve` → `JobEnvelope` → **job-intake**
- External webhook → normalize → `JobEnvelope` → **job-intake**

## Protocol

**Transport:** Unix Domain Socket (`~/.newos/run/gateway.sock`)
**Format:** Newline-delimited JSON (JSONL) — one `JobEnvelope` per line
**Direction:** Gateway → OpenCode Core (inbound)

## Processing Flow

```
JSONL arrives on gateway.sock
  │
  ▼
Parse JSON → validate against JobEnvelopeSchema (Zod)
  │
  ├─ Invalid? → respond { status: "rejected", reason: "..." }
  │
  ▼
Deduplicate by job.id (idempotency guard)
  │
  ├─ Already seen? → respond { status: "rejected", reason: "duplicate" }
  │
  ▼
Start OpenCode headless session:
  - Set workspace to ~/newOS/Store/{domain}/{goal}/{project}/{space}/
  - Inject intent as first message
  - Activate navigator agent
  │
  ▼
Respond { session_id: "...", status: "accepted" }
  │
  ▼
Pipeline proceeds asynchronously: Navigate → Plan → Commit
```

## Leveraging OpenCode Native Features

- **`OpenCode.createSession()`**: Native SDK call to start a headless session
  with a specific agent and workspace context
- **Session isolation**: Each job gets its own session — OpenCode manages
  message history, context limits, and compaction independently
- **Agent routing**: The session starts with `navigator` agent, which
  internally delegates to `planner` after producing the shortlist

## Backpressure

If the harness is at capacity:
- Respond `{ status: "rejected", reason: "backpressure" }`
- The Gateway's queue state machine will re-enqueue the job to `ready/`
  for retry (per its retry policy)

## Trace Events Emitted

- `job_received` — id, source, intent (truncated), domain
- `job_accepted` — id, session_id
- `job_rejected` — id, reason
