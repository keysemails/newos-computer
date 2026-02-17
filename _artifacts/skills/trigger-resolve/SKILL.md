---
name: trigger-resolve
description: >
  Resolve a trigger definition from Controls into a concrete target —
  the agent ID, skill ID, and workspace context to invoke when the trigger
  fires. This is the interface through which the Gateway (Module 1) reads
  trigger definitions from Controls to know how to route cron events,
  filesystem changes, webhooks, and manual activations.
tags: [domain:core, interface:gateway, module:controls]
inputs:
  trigger_source: string   # "fswatch" | "cron" | "webhook" | "manual"
  event_payload: object    # Raw event data (path, schedule match, HTTP body, etc.)
outputs:
  matched: boolean               # Whether a trigger matched
  trigger_id: string?            # ID of the matched trigger artifact
  target_agent: string?          # Agent ID to invoke
  target_skill: string?          # Skill ID to invoke
  target_workspace: string?      # Workspace path scope
  policy: object?                # Dedupe key, concurrency, rate limit, retry config
  job_envelope_template: object? # Pre-filled JobEnvelope fields
---

# trigger-resolve

## Purpose

When the Gateway receives an event (a cron tick, a filesystem change, a
webhook hit, or a manual invocation), it needs to determine **what to do
with it**. This skill queries the Controls index for matching trigger
definitions and returns the routing target.

This is a **read-only, deterministic** operation — no LLM involved. The
Gateway calls it, gets a concrete answer, and either enqueues a job or
discards the event.

## When To Use

The Gateway calls this skill on every incoming event:
- `triggerd` daemon fires a cron event → `trigger-resolve(source: "cron", ...)`
- `@parcel/watcher` detects a file change → `trigger-resolve(source: "fswatch", ...)`
- HTTP webhook receives a POST → `trigger-resolve(source: "webhook", ...)`
- User clicks a manual trigger in A2UI → `trigger-resolve(source: "manual", ...)`

## Resolution Logic

The resolver matches events against trigger artifacts in
`~/newOS/Controls/triggers/` using these rules:

1. **cron**: Match `event_payload.schedule` against trigger's `match` field
2. **fswatch**: Match `event_payload.path` against trigger's `match` glob
3. **webhook**: Match `event_payload.endpoint` against trigger's `match` route
4. **manual**: Match `event_payload.trigger_id` directly

If multiple triggers match, all are returned (the Gateway handles fan-out).

## Policy Enforcement

Each trigger definition includes a `policy` block:
```yaml
policy:
  dedupe_key: "${trigger_id}:${event_payload.path}"
  concurrency_key: "${target_agent}"
  rate_limit: "10/minute"
  retry:
    max_attempts: 3
    backoff: exponential
```

The Gateway uses these policies to determine whether to enqueue, deduplicate,
rate-limit, or reject the event. The policy is **defined in Controls** but
**enforced by the Gateway** — this keeps Controls purely declarative.

## Example

A trigger file `Controls/triggers/photo-import.trigger.md`:
```yaml
---
id: photo-import
kind: trigger
name: Photo Import Watcher
description: Triggers when new photos appear in ~/Pictures
source: fswatch
match: "~/Pictures/**/*.{jpg,png,heic}"
target_agent: default-plan
target_skill: safe-execute
policy:
  dedupe_key: "photo-import:${path}"
  rate_limit: "5/minute"
---
```

When a new photo appears:
```
→ trigger-resolve({
    trigger_source: "fswatch",
    event_payload: { path: "~/Pictures/vacation/IMG_001.jpg" }
  })

← {
    matched: true,
    trigger_id: "photo-import",
    target_agent: "default-plan",
    target_skill: "safe-execute",
    policy: { dedupe_key: "photo-import:~/Pictures/vacation/IMG_001.jpg", ... }
  }
```

## MCP Tool Binding

```
MCP Server: newos-controls
Tool Name:  trigger_resolve
Permission: allow (read-only, no side effects)
```

## Trace Events Emitted

- `trigger_resolve_queried` — trigger_source, event summary
- `trigger_matched` — trigger_id, target_agent, target_skill
- `trigger_no_match` — trigger_source, event summary
