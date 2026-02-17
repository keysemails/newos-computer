# Drag-and-Drop File Upload on Input View

Make the entire white screen (idle + response states) a drag-and-drop zone. Files land in `Store/Downloads/` and are indexed for agent access.

## Proposed Changes

### A2UI Frontend

#### [NEW] DropZone.tsx
- Full-screen invisible overlay that activates on `dragenter`/`dragover`
- Shows a subtle dashed-border + "Drop files" hint on hover
- On `drop`: reads files, POSTs each as `multipart/form-data` to `POST /upload`
- Displays brief upload success/error feedback

#### [MODIFY] App.tsx
- Render `<DropZone />` only when `uiState === "idle" || uiState === "response"` (white screen)
- No changes to existing state machine

#### [MODIFY] index.css
- Add `.dropzone-*` styles: full-screen overlay, dashed border animation, fade transitions

### Gateway Backend

#### [MODIFY] gateway/index.ts
- Add `POST /upload` route in the `fetch` handler
- Parse `multipart/form-data`, write each file to `~/newOS/Store/Downloads/<uuid>-<filename>`
- Append entry to `Downloads/index.jsonl`
- Return `{ ok: true, id, filename, path }`

## Verification Plan

### Browser Testing
1. Build A2UI and start gateway
2. Open `http://localhost:3210`
3. **Idle state**: Drag a file → dashed border appears → drop → success indicator
4. **Execution state**: Drag a file → overlay should NOT appear
5. Verify file exists in `~/newOS/Store/Downloads/`
6. Verify `index.jsonl` has the new entry
