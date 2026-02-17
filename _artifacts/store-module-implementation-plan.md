# Store Module — Implementation Plan

Build the entire Store module (Module 4) for newOS — the persistent filesystem memory layer.

## System Context

- **OS**: macOS, **Runtime**: Bun (`~/.bun/bin/bun`), **VCS**: jj (`/opt/homebrew/bin/jj`)
- **Workspace**: `~/newOS/` exists with `.jj` repo, Controls, Core (controls-mcp, gateway, opencode-kernel), bin/newos CLI
- **`~/newOS/Store/`** does NOT exist yet — this plan creates it
- **`~/.newos/{logs,queue,run}`** already exist

## Phases

1. **Scaffold & Bootstrap** — directory tree, package.json, bootstrap script, 17 domains
2. **Schemas & Types** — TraceEvent, SessionMetadata, path resolution, sanitization
3. **Session Writer** — session `.md` + `.trace.jsonl` writer, trace appender
4. **Retention Engine** — hot/warm/cold tiered retention, gzip compression, archival
5. **CLI Observability** — `newos trace/stats/timeline/search/storage/retention` commands
6. **Validation Tests** — `bun test` covering all 11 acceptance criteria
7. **Integration** — copy `trace-scan` SKILL.md to Controls, `jj commit`
