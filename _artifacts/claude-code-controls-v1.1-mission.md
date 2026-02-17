# Claude Code Mission: Controls Module v1.1 Update

## Context
The Controls module was already built and passes all 7 acceptance criteria. This is a **delta update** to implement 4 new requirements from the updated PRD.

**Working directory**: `~/newOS/`

### What already exists and is working:
- `~/newOS/Controls/` — 19 artifact files (agents, models, skills, tools, a2ui)
- `~/newOS/Core/controls-mcp/` — Bun MCP server with indexer, query engine, 4 tool handlers
- FTS5 virtual table with sync triggers ✅
- WAL mode on in-memory SQLite ✅
- SHA-256 hash-based change detection ✅
- `@parcel/watcher` file watching ✅

---

## Task 1: Watcher Tuning (update `indexer.ts`)

The `@parcel/watcher` callback in `~/newOS/Core/controls-mcp/indexer.ts` currently fires on every event immediately. Update it with these 3 improvements:

### 1.1 Add 50ms debounce
Coalesce rapid file changes (e.g., `jj commit` touching multiple files) into a single index pass. Buffer events for 50ms before processing.

### 1.2 Add 60s periodic full re-scan
As a safety net, run `initialScan()` every 60 seconds in case FSEvents misses events (extremely rare but provides defense-in-depth). Use `setInterval`.

### 1.3 Add ignore patterns
Skip these paths in the watcher callback AND in `initialScan()`:
- `**/.DS_Store`
- `**/node_modules/**`
- `**/.jj/**`
- `**/.git/**`

Use `@parcel/watcher`'s built-in `ignore` option if available, AND add path filtering in the callback as a safety net.

---

## Task 2: Rename A2UI Files (naming convention alignment)

The updated PRD specifies A2UI components should use `.component.json` extension, not plain `.json`.

Rename these files in `~/newOS/Controls/a2ui/`:
```
media-gallery.json       → media-gallery.component.json
voice-indicator.json     → voice-indicator.component.json
confirm-dialog.json      → confirm-dialog.component.json
diff-viewer.json         → diff-viewer.component.json
timeline.json            → timeline.component.json
clarify-form.json        → clarify-form.component.json
```

After renaming, verify:
1. The indexer picks up the renamed files correctly
2. The old filenames are removed from the index
3. Run `jj commit -m "Controls: rename A2UI files to .component.json convention"` in `~/newOS/`

---

## Task 3: Scoring Formula Update (update `query.ts`)

Update the relevance scoring in `~/newOS/Core/controls-mcp/query.ts` to use this weighted formula:

```
score = (keyword_match × 0.4) + (tag_match × 0.2) + (rlm_score × 0.3) + (recency × 0.1)
```

For v1, implement `keyword_match` + `tag_match` only. Set `rlm_score` to 0 (placeholder until Gardener produces valence data). Set `recency` based on `updated_at` timestamp (more recent = higher score, normalized to 0-1).

The current implementation already combines FTS rank with `cumulative_score` — refactor to use the explicit weighted formula above.

---

## Task 4: `newos` CLI Tool

Create a CLI tool at `~/newOS/bin/newos` (a Bun TypeScript executable) that provides convenience commands for Controls management:

### Commands to implement:

```bash
newos add skill <name>        # Scaffold a new SKILL.md with proper frontmatter template
newos add tool <name>         # Scaffold a new .tool.md with proper frontmatter template
newos add trigger <name>      # Scaffold a new .trigger.yaml with proper frontmatter template
newos add agent <name>        # Scaffold a new .agent.md with proper frontmatter template
newos add model <name>        # Scaffold a new .model.md with proper frontmatter template
newos add a2ui <name>         # Scaffold a new .component.json template
newos list skills             # List all skills with id, name, description
newos list agents             # List all agents
newos list tools              # List all tools
newos list models             # List all models
newos list a2ui               # List all A2UI components
newos list triggers           # List all triggers
newos list all                # List everything
newos validate                # Validate all Controls files against Zod schemas
newos gardener pause          # Write a flag file to pause Gardener promotions
newos gardener review         # Show pending artifacts in staging
```

### Implementation notes:
- Use `#!/usr/bin/env bun` as the shebang
- Import and reuse the Zod schemas from `~/newOS/Core/controls-mcp/schemas.ts`
- Import and reuse the `Indexer` class from `~/newOS/Core/controls-mcp/indexer.ts` for `validate` and `list` commands
- For `add` commands, create template files with placeholder frontmatter — the user fills in the details
- For `list` commands, instantiate an `Indexer`, run `initialScan()`, then query the SQLite database
- For `validate`, instantiate an `Indexer`, run `initialScan()`, and report any files that failed validation
- Make the script executable: `chmod +x ~/newOS/bin/newos`
- Use clean, tabular output (consider using padEnd for column alignment)
- After creating, test at least `newos list all` and `newos validate`

---

## Verification

After all 4 tasks are complete:

1. **Watcher debounce**: Create and delete a test file rapidly — verify only one index pass fires
2. **Ignore patterns**: Verify `.DS_Store` files are ignored during initial scan
3. **A2UI renames**: `ls ~/newOS/Controls/a2ui/` shows all `.component.json` files
4. **Scoring**: Run a searchfs query and verify results have relevance scores
5. **CLI**: Run `newos list all` and `newos validate` — both should work
6. **jj**: Run `jj log --limit 3` to verify commits
7. **Tests**: Run `cd ~/newOS/Core/controls-mcp && bun test` — all existing tests should still pass (fix any breakages from the refactoring)

**Do NOT stop until everything passes. Fix all errors.**

---

## CRITICAL RULES
1. Use Bun, not Node
2. Do NOT break existing functionality — the 16 existing tests must still pass
3. All paths use expanded `/Users/sofianedelloue/` (no `~` in code)
4. Commit with `jj` after each logical unit of work
5. Fix all errors before declaring done
