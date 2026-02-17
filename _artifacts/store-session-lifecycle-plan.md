# Space/Session Lifecycle Redesign

Spaces are persistent containers in `Store/Stream/`. Sessions are append-only logs inside spaces. One space is active at a time.

## Lifecycle

```mermaid
stateDiagram-v2
    [*] --> CreateSpace: "start space"
    CreateSpace --> ActiveSession: auto-creates session-1
    ActiveSession --> ActiveSession: interactions append
    ActiveSession --> NewSession: "start space" (new)
    ActiveSession --> PullSpace: "pull space <id>"
    PullSpace --> ActiveSession: creates new session in existing space
    NewSession --> ActiveSession: ends old session, creates new space + session
```

**Rules:**
1. `startSpace(intent, tags)` → creates `Stream/<uuid>/`, writes `space.yaml`, starts session-1, sets as active
2. Every interaction appends to the **current session's** `trace.jsonl` — no new UUIDs per interaction
3. `pullSpace(space_id)` → ends current session, creates a new session inside the pulled space
4. Starting a new space implicitly ends the current session

## Filesystem Layout

```
Store/Stream/<space-uuid>/
├── space.yaml                 # space metadata
├── session-001.trace.jsonl    # first session (append-only)
├── session-001.md             # summary (written on session end)
├── session-002.trace.jsonl    # second session (after pull)
└── session-002.md
```

Sessions use incrementing `session-NNN` names (not UUIDs) — easier to read and sort.

## Active Pointer

`Store/Stream/.active.yaml` tracks current state:
```yaml
space_id: "abc-123..."
session_id: "session-001"
started_at: "2026-02-17T11:00:00Z"
```

Cleared when session ends. Null = no active space.

## Proposed Changes

### Store Module

#### [MODIFY] [session-path.ts](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Core/store/session-path.ts)
- `getStreamRoot()` → returns `Store/Stream/`
- `createSpace()` → writes to `Store/Stream/<uuid>/`
- `resolveSpacePath()` → resolves inside `Store/Stream/`
- `startSession(space_id)` → creates next `session-NNN.trace.jsonl`
- `getActivePointer()` / `setActivePointer()` — read/write `.active.yaml`
- `endSession()` → clears active pointer

#### [MODIFY] [session-writer.ts](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Core/store/session-writer.ts)
- `appendToSession(event)` → appends to active session's trace.jsonl
- `writeSessionSummary()` → writes session-NNN.md on session end
- Remove `writeSession()` (one-shot write replaced by append model)

#### [MODIFY] [schemas.ts](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Core/store/schemas.ts)
- Add `ActivePointerSchema` (space_id, session_id, started_at)
- Update `SessionMetadataSchema` → session_id is now `session-NNN`

#### [MODIFY] [store.test.ts](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Core/store/store.test.ts)
- Test: create space → append events → end session → pull space → new session

#### [MODIFY] [validate.test.ts](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Core/store/validate.test.ts)
- Update acceptance tests for new lifecycle

## Verification Plan

### Automated Tests
```bash
cd ~/newOS/Core/store && bun test
```

- startSpace creates `Stream/<uuid>/space.yaml` + `session-001.trace.jsonl`
- appendToSession adds lines to trace
- endSession writes `session-001.md`
- pullSpace creates `session-002.trace.jsonl` in existing space
- Active pointer tracks current space/session
