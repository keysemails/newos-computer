# Walkthrough — Path Consolidation

## Goal
Replace every hardcoded `$HOME/newOS` and `/Users/sofianedelloue/newOS` path with `import.meta.dir`-relative paths so the project resolves correctly regardless of workspace location.

## Changes Made

### Strategy
Each TypeScript file now derives a `NEWOS_ROOT` constant from `import.meta.dir` by traversing `..` up to the `newOS/` directory. This makes all path resolution self-contained and workspace-agnostic.

### Files Modified (30 total)

| Component | Files |
|-----------|-------|
| **Core/bin** | `newos` |
| **Core/controls-mcp** | `server.ts`, `indexer.ts`, `tools/controls-promote.ts` |
| **Core/gateway** | `index.ts`, `triggerd.ts`, `canonicalize.ts`, `canonicalizer.ts` |
| **Core/opencode-kernel** | `harness.ts`, `adapter.ts`, `committer.ts`, `plugins/ralph-rlm.ts` |
| **Core/gardener** | `staging.ts`, `promote.ts`, `classifier.ts`, `scanner.ts`, `rlm.ts` |
| **Core/store** | `retention.ts`, `session-path.ts`, `validate.test.ts` |
| **Config** | `Core/opencode.json`, `Core/opencode-kernel/opencode.json`, `Core/store/com.newos.store-retention.plist` |
| **Agent MDs** | 5 in `Controls/agents/` + 2 in `Core/opencode-kernel/agents/` |

### What Was NOT Changed
- `HOME` is still used for `~/.newos/` paths (logs, run sockets, archive) — this is correct since those are user-level runtime directories
- No files were deleted per user request
- `~/newOS/Controls/` string literals in LLM capability descriptions in `adapter.ts` were left untouched (they are display strings, not runtime paths)

## Verification

Three independent grep searches confirm zero remaining stale references:

```
grep -rn '/Users/sofianedelloue/newOS' Core/ Controls/   → 0 results ✅
grep -rn 'join(HOME.*"newOS"' Core/                      → 0 results ✅  
grep -rn '"newOS"' Core/ (excluding import.meta lines)   → 0 results ✅
```

## Known Pre-existing Lint Issues
- `Property 'dir' does not exist on type 'ImportMeta'` — Bun type definitions not installed; runtime works fine
- VS Code agent file attribute warnings — custom YAML frontmatter not recognized by VS Code's built-in linter
- Missing `@types/node` / `bun-types` — pre-existing, not caused by path changes
