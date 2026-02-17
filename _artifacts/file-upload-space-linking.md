# File Upload & Space Linking — Agent Reference

> **Purpose**: This document explains how files enter the system via drag-and-drop,
> where they're stored, and how they get linked to Spaces at the session level.
> All agents that touch files, Spaces, or the Store should read this.

---

## Architecture

```
Browser (DropZone) ──POST /upload──▶ Gateway ──┬──▶ Store/Downloads/<uuid>-<file>  (canonical copy)
                                               ├──▶ Store/Downloads/index.jsonl    (global manifest)
                                               ├──▶ Store/Stream/<space>/assets/   (symlink → Downloads)
                                               └──▶ Store/Stream/<space>/trace.jsonl  (file_ingested event)
```

## POST /upload Contract

**Endpoint**: `POST /upload` (multipart/form-data)

| Field      | Type     | Required | Description                                |
|------------|----------|----------|--------------------------------------------|
| `file`     | File     | ✅       | The binary file to upload                  |
| `space_id` | string   | optional | UUID of the active Space to link the file  |

**Response** (JSON):
```json
{
  "ok": true,
  "id": "cad905f4-...",
  "filename": "original-name.pdf",
  "path": "/Users/.../Store/Downloads/cad905f4-...-original-name.pdf",
  "space_id": "474f0149-..."
}
```

## Storage Layout

### Global store: `Store/Downloads/`
- Files always land here first as `<uuid>-<sanitized_filename>`
- `index.jsonl` — append-only manifest with `{id, filename, mime, bytes, timestamp, space_id?}`
- This is the **single source of truth** for file bytes

### Per-Space link: `Store/Stream/<space_id>/assets/`
- Created on first upload to that space
- Contains **symlinks** → `Store/Downloads/<uuid>-<file>`
- Never contains actual file data (keeps jj/VCS history lean)

### Per-Space trace: `Store/Stream/<space_id>/trace.jsonl`
- Append-only event log
- Upload appends: `{"event":"file_ingested","ts":...,"id":"...","filename":"...","mime":"...","bytes":...}`

## Frontend Flow

1. `App.tsx` tracks `activeSpaceId` state:
   - Set when user selects a space in **Time Machine** (`handleTimeMachineContinue`)
   - Set when pipeline WS events include a `space_id` field
   - `null` when no space is active (fresh idle state)

2. `DropZone` component:
   - Renders when `uiState === "idle" || "response"` (white screen only)
   - Receives `spaceId` prop from `App.tsx`
   - Includes `space_id` in FormData if available
   - Shows toast feedback: uploading → ✓ done / ✗ error

## Important Notes for Agents

- **Never copy files into Space directories** — always symlink from `Store/Downloads/`
- **To find files for a Space**: read `Store/Stream/<space>/assets/` (symlinks) or scan `trace.jsonl` for `file_ingested` events
- **To search all files globally**: read `Store/Downloads/index.jsonl`
- **The `index.jsonl` includes `space_id`** when the upload was linked to a space, enabling cross-referencing
- **File names are sanitized**: `[^a-zA-Z0-9._-]` → `_`, prefixed with UUID for uniqueness
