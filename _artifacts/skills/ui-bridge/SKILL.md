---
name: ui-bridge
description: >
  Bridge WebSocket connections from the A2UI browser client
  to the Unix Domain Socket (`ui.sock`) that OpenCode Core's
  Committer writes UI_PATCH messages to. Bidirectional relay.
---

# UI Bridge — WebSocket ↔ Unix Domain Socket

## When To Use
Always running as part of the Gateway Bun server. Bridges the browser to Core.

## Protocol

### Outbound: Core → Browser (UI_PATCH)
1. Core Committer writes `UI_PATCH` JSONL to `~/.newos/run/ui.sock`
2. Gateway reads from `ui.sock`
3. Gateway relays to connected WebSocket client

```
Core (ui.sock) ──JSONL──→ Gateway ──WebSocket──→ Browser (A2UI)
```

### Inbound: Browser → Core (UI_EVENT)
1. User clicks Approve/Reject/Submit in browser
2. Browser sends `UI_EVENT` JSON via WebSocket
3. Gateway relays to `ui.sock`
4. Core Committer unblocks

```
Browser (A2UI) ──WebSocket──→ Gateway ──JSONL──→ Core (ui.sock)
```

### UI_PATCH format (Core → Browser)
```json
{
  "type": "UI_PATCH",
  "surface_id": "confirm-001",
  "patch": [
    { "op": "add", "path": "/surfaces/confirm-001", "value": {
      "component_type": "ui-confirm",
      "props": { "title": "Delete file?", "description": "..." },
      "interactive": true
    }}
  ]
}
```

### UI_EVENT format (Browser → Core)
```json
{
  "type": "UI_EVENT",
  "surface_id": "confirm-001",
  "action": "APPROVE_COMMIT",
  "payload": {}
}
```

## Reconnection Handling
- Gateway maintains a `Map<surface_id, SurfaceState>` of current surfaces
- On WebSocket reconnect, replay all active surfaces as `add` patches
- Pending approval requests are re-sent automatically
- Never drop an approval request — buffer until client reconnects

## Error Handling
- `ui.sock` unavailable → retry with 500ms backoff (socket activation should prevent this)
- WebSocket disconnected → buffer UI_PATCHes (max 100), flush on reconnect
- Invalid `UI_EVENT` JSON → log warning, do not relay to Core
