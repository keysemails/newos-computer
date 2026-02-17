---
name: ui-render
description: >
  Send a UI_PATCH to the A2UI renderer (uird) over Unix Domain Socket to
  dynamically render, update, or remove UI surfaces. This is the interface
  through which the OpenCode Core (Committer) pushes visual output to the
  user — media galleries, confirmation dialogs, clarification forms,
  progress indicators, and diff viewers.
tags: [domain:core, interface:a2ui, module:opencode-core]
inputs:
  surface_id: string         # Stable surface identifier (create or update)
  patch: array               # RFC 6902 JSON Patch operations
    - op: string             # add | replace | remove | test
      path: string           # JSON Pointer to target
      value: any?            # A2UI component JSON definition
  interactive: boolean       # If true, Committer pauses until UI_EVENT
outputs:
  delivered: boolean         # Whether uird acknowledged receipt
  surface_exists: boolean    # Whether the surface was created or updated
---

# ui-render

## Purpose

This skill pushes visual output from the Committer to the user's browser.
The Committer does not render UI directly — it sends **RFC 6902 JSON Patch**
messages over `~/.newos/run/ui.sock` that the A2UI React renderer applies
to its component tree.

## When To Use

The Committer invokes this skill when:
- The `EffectDAG` contains a `RENDER_UI` action step
- The Committer needs user approval (`requires_approval: true`) — renders
  a confirmation dialog surface
- The Planner wants to clarify missing parameters — renders a form surface
- Execution completes — renders the final output (media gallery, diff, etc.)
- ASR partials arrive — streams live transcript to the voice indicator surface

## Protocol

**Transport:** Unix Domain Socket (`~/.newos/run/ui.sock`)
**Format:** JSONL — one `UIPatch` per line
**Direction:** OpenCode Core → A2UI (outbound)

## Patch Semantics (RFC 6902)

```json
{
  "type": "UI_PATCH",
  "surface_id": "main-output",
  "patch": [
    {
      "op": "add",
      "path": "/components/-",
      "value": {
        "component": "media-gallery",
        "props": {
          "items": [...],
          "layout": "grid",
          "columns": 3
        }
      }
    }
  ],
  "interactive": false
}
```

Supported operations:
- **`add`**: Add a component or prop to a surface
- **`replace`**: Update a component's props (e.g., progress bar percentage)
- **`remove`**: Remove a component from a surface
- **`test`**: Assert a value before applying subsequent operations

## Interactive Mode

When `interactive: true`:
1. The Committer sends the `UI_PATCH` and **blocks**
2. `uird` renders the surface (e.g., approval buttons, form fields)
3. The user interacts → `uird` sends a `UI_EVENT` back (handled by `ui-respond`)
4. Only then does the Committer continue

This is how permission `"ask"` flows translate to actual user interaction.

## Surface Lifecycle

```
RENDER_UI step in EffectDAG
  │
  ▼
Committer resolves A2UI component ID from Controls
  │
  ▼
Build UI_PATCH with component JSON
  │
  ▼
Send over ui.sock
  │
  ├─ interactive=false → fire and forget, continue execution
  │
  ├─ interactive=true → block, wait for UI_EVENT on ui.sock
  │
  ▼
uird applies JSON Patch to React component tree → browser re-renders
```

## Leveraging Native Technologies

- **Unix Domain Sockets**: `Bun.connect()` to `ui.sock` — sub-millisecond
  delivery, no HTTP overhead
- **RFC 6902**: Standard JSON Patch — the A2UI renderer needs no custom
  diffing logic, just applies the patch
- **React reconciliation**: A2UI uses React's built-in reconciliation on
  the patched JSON → minimal DOM updates

## Trace Events Emitted

- `ui_patch_sent` — surface_id, op count, interactive flag
- `ui_patch_delivered` — surface_id, acknowledged
- `ui_patch_interactive_waiting` — surface_id, waiting for UI_EVENT
