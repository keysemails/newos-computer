# Consolidate newOS to Single Workspace

All newOS code and paths must resolve to the **canonical workspace**: `~/Desktop/Workspaces/newos-computer/newOS/`

## Audit Results

| Location | Type | Action |
|---|---|---|
| `~/Desktop/Workspaces/newos-computer/newOS/` | Canonical workspace | ✅ Keep |
| `~/newOS` | Symlink → workspace | 🗑 Delete (unnecessary indirection) |
| `~/Desktop/Bureau/newOS` | Stale file from Feb 2025 | 🗑 Delete |
| `~/.newos/` | Runtime data (logs, queue, run) | ✅ Keep as-is |

## Proposed Changes

The approach: introduce a **`NEWOS_ROOT`** constant derived from `__dirname` (relative path resolution from each source file upward to the `newOS/` root) instead of `$HOME/newOS`. This makes the code work regardless of where the workspace lives.

---

### Core Infrastructure — Path Resolution

#### [MODIFY] [newos](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Core/bin/newos)
- Line 10: Change `join(HOME, "newOS")` → derive from `__dirname` walking up to the workspace  
  ```diff
  -const ROOT = join(HOME, "newOS");
  +const ROOT = join(import.meta.dir, "..", "..");  // bin → Core → newOS
  ```

---

#### [MODIFY] [controls-promote.ts](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Core/controls-mcp/tools/controls-promote.ts)
- Lines 11-12: Replace hardcoded absolute paths with `__dirname`-relative resolution
  ```diff
  -const CONTROLS_ROOT = "/Users/sofianedelloue/newOS/Controls";
  -const NEWOS_ROOT = "/Users/sofianedelloue/newOS";
  +const NEWOS_ROOT = join(import.meta.dir, "..", "..", "..");
  +const CONTROLS_ROOT = join(NEWOS_ROOT, "Controls");
  ```

---

#### [MODIFY] [server.ts](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Core/controls-mcp/server.ts)
- Lines using `join(HOME, "newOS", "Controls")` → use `__dirname`-relative resolution
  ```diff
  +const NEWOS_ROOT = join(import.meta.dir, "..", "..");
  -join(HOME, "newOS", "Controls")
  +join(NEWOS_ROOT, "Controls")
  ```

---

#### [MODIFY] [indexer.ts](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Core/controls-mcp/indexer.ts)
- Line 51: Same pattern

---

#### [MODIFY] [index.ts](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Core/gateway/index.ts)
- Lines 14-16, 43: Replace `join(HOME, "newOS", ...)` with `__dirname`-relative
  ```diff
  +const NEWOS_ROOT = join(import.meta.dir, "..");  // gateway → Core → (join ..) → newOS
  -const A2UI_DIST = join(HOME, "newOS", "Core", "a2ui", "dist");
  +const A2UI_DIST = join(NEWOS_ROOT, "Core", "a2ui", "dist");
  ```

---

#### [MODIFY] [triggerd.ts](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Core/gateway/triggerd.ts)
- Line 9: Same pattern

#### [MODIFY] [canonicalize.ts](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Core/gateway/canonicalize.ts)
- Line 5: Update fallback to `__dirname`-relative

---

#### [MODIFY] [harness.ts](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Core/opencode-kernel/harness.ts)
- Line 15: Replace `join(HOME, "newOS", ...)` with `__dirname`-relative

#### [MODIFY] [adapter.ts](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Core/opencode-kernel/adapter.ts)
- Line 957: Same pattern

#### [MODIFY] [committer.ts](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Core/opencode-kernel/committer.ts)
- Lines 221, 231: Same pattern

#### [MODIFY] [ralph-rlm.ts](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Core/opencode-kernel/plugins/ralph-rlm.ts)
- Line 13: Same pattern

---

### Config Files — Hardcoded Absolute Paths

#### [MODIFY] [opencode.json](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Core/opencode.json)
- Line 46: Change to relative path `"../controls-mcp/server.ts"` or use `./Core/controls-mcp/server.ts`

#### [MODIFY] [opencode.json](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Core/opencode-kernel/opencode.json)
- Line 71: Same — use relative path

#### [MODIFY] [com.newos.store-retention.plist](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Core/store/com.newos.store-retention.plist)
- Line 12: Update path to workspace location
  ```diff
  -/Users/sofianedelloue/newOS/Core/store/retention.ts
  +/Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Core/store/retention.ts
  ```

---

### Agent Markdown Files — `allowed_paths`

All 7 agent files reference `/Users/sofianedelloue/newOS` → update to workspace path.

| File | Current | New |
|---|---|---|
| `Controls/agents/oracle.agent.md` | `/Users/sofianedelloue/newOS` | `/Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS` |
| `Controls/agents/default-plan.agent.md` | `/Users/sofianedelloue/newOS/Controls` | `/Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Controls` |
| `Controls/agents/explorer.agent.md` | `/Users/sofianedelloue/newOS` | `/Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS` |
| `Controls/agents/reviewer.agent.md` | `/Users/sofianedelloue/newOS` | `/Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS` |
| `Controls/agents/librarian.agent.md` | `/Users/sofianedelloue/newOS` | `/Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS` |
| `Core/opencode-kernel/agents/navigator.agent.md` | `/Users/sofianedelloue/newOS/Controls` | `/Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Controls` |
| `Core/opencode-kernel/agents/planner.agent.md` | `/Users/sofianedelloue/newOS/Controls` | `/Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Controls` |

---

### Filesystem Cleanup

1. **Delete symlink** `~/newOS` 
2. **Delete stale file** `~/Desktop/Bureau/newOS`

---

### Documentation Artifacts

> [!NOTE]  
> The `_artifacts/*.md` files contain many `~/newOS` references. These are **documentation-only** and don't affect runtime. We will leave them as-is to avoid a massive, low-value churn. The code is what matters.

## Verification Plan

### Automated Tests
1. Run existing test suite to confirm nothing breaks:
   ```bash
   cd ~/Desktop/Workspaces/newos-computer/newOS/Core/store && bun test
   cd ~/Desktop/Workspaces/newos-computer/newOS/Core/gateway && bun test
   cd ~/Desktop/Workspaces/newos-computer/newOS/Core/controls-mcp && bun test
   ```

2. Grep verification — confirm no code files reference `$HOME/newOS` or `/Users/sofianedelloue/newOS`:
   ```bash
   grep -rn "sofianedelloue/newOS" --include="*.ts" --include="*.json" --include="*.plist" ~/Desktop/Workspaces/newos-computer/newOS/
   ```

### Manual Verification
1. Restart the gateway: `rm -f ~/.newos/run/gateway.sock && pkill -f "harness.ts" ; cd ~/Desktop/Workspaces/newos-computer/newOS/Core/gateway && bun run index.ts`
2. Open `http://localhost:3210/` — confirm the A2UI loads
3. Send a test query and confirm the pipeline completes
