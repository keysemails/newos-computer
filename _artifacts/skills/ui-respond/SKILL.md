---
name: ui-respond
description: >
  Receive a UI_EVENT from the A2UI renderer (uird) over Unix Domain Socket
  when the user interacts with an interactive surface. This is the callback
  interface that unblocks the Committer when it's waiting for user approval,
  form submission, or action selection.
tags: [domain:core, interface:a2ui, module:opencode-core]
inputs:
  type: string               # Always "UI_EVENT"
  surface_id: string         # Which surface the event came from
  action: string             # APPROVE_COMMIT | REJECT | FORM_SUBMIT
  payload: object?           # Form data, selection, or metadata
outputs:
  acknowledged: boolean      # Whether the Committer received the event
  pipeline_action: string    # "continue" | "skip_step" | "abort_session"
---

# ui-respond

## Purpose

When the Committer sends an interactive `UI_PATCH` (e.g., an approval
dialog), it blocks and waits for the user's response. This skill handles
the inbound `UI_EVENT` that arrives when the user clicks "Approve",
"Reject", or submits a form.

## When This Fires

- User clicks **Approve** on a commit approval surface → `APPROVE_COMMIT`
- User clicks **Reject** → `REJECT`
- User fills out a clarification form and submits → `FORM_SUBMIT`

## Protocol

**Transport:** Unix Domain Socket (`~/.newos/run/ui.sock`)
**Format:** JSONL — one `UIEvent` per line
**Direction:** A2UI → OpenCode Core (inbound, same socket as ui-render)

## Event Contract

```typescript
// Received FROM ~/.newos/run/ui.sock TO Committer
const UIEventSchema = z.object({
  type: z.literal("UI_EVENT"),
  surface_id: z.string(),
  action: z.enum(["APPROVE_COMMIT", "REJECT", "FORM_SUBMIT"]),
  payload: z.record(z.any()).optional()
});
```

## Committer Response Logic

```
UI_EVENT arrives on ui.sock
  │
  ▼
Validate against UIEventSchema (Zod)
  │
  ▼
Match surface_id to the blocked Committer step
  │
  ├─ No match? → log warning, ignore (stale event)
  │
  ▼
Switch on action:
  │
  ├─ APPROVE_COMMIT
  │   → Unblock Committer
  │   → Continue executing the approved step
  │   → pipeline_action = "continue"
  │
  ├─ REJECT
  │   → Unblock Committer
  │   → Skip this step (do not execute)
  │   → Log rejection to trace
  │   → Continue with remaining steps
  │   → pipeline_action = "skip_step"
  │
  └─ FORM_SUBMIT
      → Extract payload (form data)
      → Inject into Planner context as additional parameters
      → Re-plan with updated context
      → pipeline_action = "continue"
```

## Bidirectional Socket Pattern

`ui.sock` is a **bidirectional** Unix Domain Socket:
- **Outbound** (`ui-render`): Committer → uird (UI_PATCH)
- **Inbound** (`ui-respond`): uird → Committer (UI_EVENT)

Both use the same socket. The Committer distinguishes direction by the
`type` field: `"UI_PATCH"` is outbound, `"UI_EVENT"` is inbound.

```typescript
// Harness listens for both directions on the same socket
const uiSocket = Bun.listen({
  unix: "~/.newos/run/ui.sock",
  socket: {
    data(socket, data) {
      const msg = JSON.parse(data.toString());
      if (msg.type === "UI_EVENT") {
        handleUIEvent(msg); // Unblocks waiting Committer step
      }
    }
  }
});
```

## Leveraging Native Technologies

- **Bun UDS bidirectional**: Bun's `Bun.listen()` handles bidirectional
  communication on a single socket — no need for separate request/response
  channels
- **Zod validation**: Every inbound event is validated before processing.
  Malformed events are logged and dropped.
- **Promise-based blocking**: The Committer's approval wait is implemented
  as a simple `await` on a Promise that resolves when the matching
  `UI_EVENT` arrives

## Trace Events Emitted

- `ui_event_received` — surface_id, action
- `ui_event_approved` — surface_id, step_id that was unblocked
- `ui_event_rejected` — surface_id, step_id that was skipped
- `ui_event_form_submitted` — surface_id, payload keys
