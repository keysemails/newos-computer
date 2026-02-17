# newOS — Codebase Review & Shipping Plan

**Author:** Codex Review Agent  
**Date:** 2026-02-16  
**Status:** Awaiting approval

---

## 1. Codebase Review Summary

### What Exists Today

| Asset | Count | Status |
|-------|-------|--------|
| Master PRD | 1 | ✅ Complete (684 lines) |
| Module PRDs | 5 | ✅ Complete (Controls, OpenCode Core, Gateway, Store, Gardener) |
| Integration report | 1 | ✅ Complete (Claude → our mapping) |
| Interface SKILL.md files | 14 | ✅ Drafted, need placement into `~/newOS/Controls/skills/` |
| Mission blueprints | 4 | 🟡 Written for Claude Code dispatch |
| **Implementation code** | **0** | ❌ Nothing built |
| `~/newOS` directory | 0 | ❌ Not bootstrapped |
| `launchd` plists | 0 | ❌ Not installed |
| Zod schemas (runnable) | 0 | ❌ Only inline in PRDs |
| A2UI React app | 0 | ❌ Not started |
| `newos` CLI | 0 | ❌ Not started |

### Critical Observation

> [!CAUTION]
> **The project is 100% specification and 0% implementation.** All six modules are exhaustively designed with contracts, schemas, and interface skills — but zero lines of runnable code exist anywhere. The `~/newOS` directory hasn't even been created.

### Interface Skills Quality

All 14 SKILL.md files are **well-structured** and follow OpenCode's native format. They correctly define:
- Zod-typed inputs/outputs in YAML frontmatter
- Clear "When To Use" sections
- Protocol details (transport, format, direction)
- Implementation code sketches
- Trace events emitted

**No issues found in skill definitions.** They can ship as-is once placed in the correct filesystem locations.

### Architecture Quality

The PRDs are **exceptionally well-designed**:
- Clean unidirectional data flow
- Strict module boundaries (no module both reads and writes)
- Native macOS leverage (launchd, APFS CoW, FSEvents, Unix sockets)
- Filesystem-as-API philosophy is consistent throughout
- Dual-model strategy (fast small model for search, frontier for planning) is sound

**One concern:** The system assumes OpenCode.ai SDK + headless server, which may need version-pinning and API stability validation.

---

## 2. Dependency Graph (Build Order)

```mermaid
graph TD
    A["Sprint 0: Foundation<br/>launchd, IPC lib, jj init, Zod schemas"] --> B["Sprint 1: Controls<br/>Artifact layer + Cognitive LSP"]
    B --> C["Sprint 2: OpenCode Core<br/>Harness + Committer + agents"]
    B --> D["Sprint 3: Store<br/>17-domain scaffold + session writer"]
    C --> E["Sprint 4: Gateway<br/>Queue, canonicalizer, bridges, ASR stub"]
    D --> E
    C --> F["Sprint 5: A2UI Renderer<br/>React app, 6 components, WebSocket"]
    E --> F
    E --> G["Sprint 6: Gardener<br/>Trace scan, RLM scores, staging"]
    D --> G
    F --> H["Sprint 7: E2E Integration<br/>Voice → render demo"]
    G --> H
```

---

## 3. Sprint Plan

### Sprint 0 — Foundation (≈2 days)

**Goal:** Create `~/newOS` directory tree, install tooling, validate prerequisites.

| Task | Files/Dirs | Owner |
|------|-----------|-------|
| Create `~/newOS/{Core,Controls,Store,bin}` tree | dirs | bootstrap script |
| Initialize `jj git init` in Controls + Store | `.jj/` | bootstrap script |
| Create `~/.newos/{run,logs,queue/{ready,running,done,dead},archive}` | dirs | bootstrap script |
| Install Bun (if missing) | n/a | `curl -fsSL https://bun.sh/install \| bash` |
| Validate `jj` installed | n/a | `brew install jj` |
| Create shared Zod schemas package | `~/newOS/Core/schemas/` | codex |
| Extract `JobEnvelopeSchema`, `EffectDAGSchema`, `UIPatchSchema`, `UIEventSchema`, `TraceEventSchema`, `CapabilityCardSchema` from PRDs into runnable `.ts` files | `schemas/*.ts` | codex |
| Create master `launchd` plist templates | `~/newOS/bin/plists/` | codex |
| Write `newos-bootstrap.sh` (full system scaffolding) | `~/newOS/bin/newos-bootstrap.sh` | codex |

**Verification:**
- `~/newOS/` tree exists with all subdirectories
- `bun --version` returns ≥1.0
- `jj --version` returns valid
- `bun test schemas/` passes for all Zod schemas

---

### Sprint 1 — Controls Module (≈3 days)

**Goal:** Artifact layer + Cognitive LSP indexer + `searchfs` MCP tool.

| Task | File | Details |
|------|------|---------|
| Place all 14 SKILL.md files under `~/newOS/Controls/skills/` | `skills/*/SKILL.md` | Copy from `_artifacts/skills/` |
| Create seed artifacts: `default-plan.agent.md`, `claude-sonnet.model.md`, `qwen-1.5b.model.md`, `filesystem-read.tool.md` | `Controls/{agents,models,tools}` | From PRD specs |
| Create seed A2UI component JSONs: `media-gallery.component.json`, `voice-indicator.component.json`, `confirm-dialog.component.json` | `Controls/a2ui/` | From PRD specs |
| Build Cognitive LSP indexer daemon | `Core/controls-mcp/indexer.ts` | `@parcel/watcher` → parse YAML → UPSERT bun:sqlite |
| Build `searchfs` MCP server | `Core/controls-mcp/server.ts` | FTS5 scoring, MCP stdio transport |
| Build `controls_promote` MCP tool | `Core/controls-mcp/promote.ts` | Write to Controls + jj commit |
| Build `trigger_resolve` MCP tool | `Core/controls-mcp/trigger-resolve.ts` | Parse trigger YAML |
| Build `trace_index` MCP tool | `Core/controls-mcp/trace-index.ts` | Index session data |
| Install `launchd` plist for indexer | `com.newos.controls-indexer.plist` | KeepAlive, log routing |

**Verification:**
- Drop a new SKILL.md into `Controls/skills/test-skill/` → appears in `searchfs` results within 100ms
- Kill indexer → `launchd` restarts → SQLite rebuilds from files → all artifacts re-indexed
- `bun test controls-mcp/` passes

---

### Sprint 2 — OpenCode Core (≈3 days)

**Goal:** Harness, Committer, agent configs, `ralph-rlm` plugin stub.

| Task | File |
|------|------|
| Create `opencode.json` config | `Core/opencode-kernel/opencode.json` |
| Build harness (job intake → session management) | `Core/opencode-kernel/harness.ts` |
| Build Committer (EffectDAG executor, jj commit, trace append) | `Core/opencode-kernel/committer.ts` |
| Create Navigator agent prompt | `Core/opencode-kernel/agents/navigator.agent.md` |
| Create Planner agent prompt | `Core/opencode-kernel/agents/planner.agent.md` |
| Create Synthesizer agent prompt | `Core/opencode-kernel/agents/synthesizer.agent.md` |
| Build KernelAdapter abstraction | `Core/opencode-kernel/adapter.ts` |
| Build `ralph-rlm` plugin (stub — scores from `rlm_scores.json`) | `Core/opencode-kernel/plugins/ralph-rlm.ts` |
| Install `launchd` plist | `com.newos.opencode-kernel.plist` |

**Verification:**
- `bun run harness.ts` starts, binds to `gateway.sock`, waits for JSONL
- Send test `JobEnvelope` → Navigator calls `searchfs` → Planner produces `EffectDAG` → Committer executes
- `jj log` shows atomic commits for each step
- `bun test opencode-kernel/` passes

---

### Sprint 3 — Store Module (≈1 day)

**Goal:** 17-domain scaffold, session writer, retention daemon.

| Task | File |
|------|------|
| Run `store-bootstrap.sh` (17 domains, queue dirs) | `bin/store-bootstrap.sh` |
| Build `resolveSessionPath()` | `Core/store/session-path.ts` |
| Build session markdown writer | `Core/store/session-writer.ts` |
| Build trace JSONL appender | `Core/store/trace-writer.ts` |
| Build retention daemon (warm compression, cold archive) | `Core/store/retention.ts` |
| Install `launchd` plist for retention (daily 3 AM) | `com.newos.store-retention.plist` |

**Verification:**
- `ls ~/newOS/Store/` shows all 17 domain directories
- Write a test session → `.md` + `.trace.jsonl` appear in correct path
- `jj log` shows session commit
- `bun test store/` passes

---

### Sprint 4 — Gateway & Queueing (≈4 days)

**Goal:** Filesystem queue, canonicalizer, WebSocket bridge, ASR stub, trigger daemon.

| Task | File |
|------|------|
| Build Gateway main process (HTTP + WebSocket server) | `Core/gateway/index.ts` |
| Build canonicalizer (synonym map, pure fn) | `Core/gateway/canonicalizer.ts` |
| Build queue state machine (ready → running → done/dead) | `Core/gateway/queue.ts` |
| Build queue worker loop | `Core/gateway/worker.ts` |
| Build WebSocket ↔ Unix Socket bridge | `Core/gateway/ws-bridge.ts` |
| Build ASR daemon stub (mock transcripts for testing) | `Core/gateway/asrd-stub.ts` |
| Build trigger daemon | `Core/gateway/triggerd.ts` |
| Build webhook ingress handler | `Core/gateway/webhook.ts` |
| Create default synonym map | `Store/17_meta/goals/system/projects/default/spaces/default/vocab/synonyms.yaml` |
| Install `launchd` plists (gateway, asrd, triggerd) | `com.newos.gateway.plist`, `com.newos.asrd.plist` |

**Verification:**
- WebSocket text prompt → `JobEnvelope` appears in `ready/` within 10ms
- Queue: `ready/ → running/ → done/` with atomic rename
- Dead letter: 3× failures → `dead/` with error metadata
- Canonicalizer: "show pics" → "show recent photos"
- `bun test gateway/` passes

---

### Sprint 5 — A2UI Renderer (≈4 days)

**Goal:** React web app with 6 components, JSON Patch engine, WebSocket client.

| Task | File |
|------|------|
| Init Vite+React project | `Core/a2ui/` |
| Build WebSocket client + reconnection logic | `Core/a2ui/src/ws-client.ts` |
| Build JSON Patch engine (RFC 6902) | `Core/a2ui/src/patch-engine.ts` |
| Build Surface Manager (state, lifecycle, LRU eviction) | `Core/a2ui/src/surface-manager.ts` |
| Build SurfaceRenderer (component resolution) | `Core/a2ui/src/SurfaceRenderer.tsx` |
| Build `VoiceListen` component (glow, transcript, chips) | `Core/a2ui/src/components/VoiceListen.tsx` |
| Build `MediaGallery` component (grid/list/masonry) | `Core/a2ui/src/components/MediaGallery.tsx` |
| Build `UIConfirm` component (approve/reject) | `Core/a2ui/src/components/UIConfirm.tsx` |
| Build `UIClarifyForm` component (dynamic fields) | `Core/a2ui/src/components/UIClarifyForm.tsx` |
| Build `DiffViewer` component | `Core/a2ui/src/components/DiffViewer.tsx` |
| Build `Timeline` component | `Core/a2ui/src/components/Timeline.tsx` |
| Style: dark mode, glassmorphism, voice glow animation | `Core/a2ui/src/index.css` |

**Verification:**
- `npm run dev` serves on `localhost:3210`
- Send mock `UI_PATCH` → components render correctly
- Gallery shows 20 test media items within 200ms
- Voice glow animation works on "listening" state
- Keyboard and accessibility checks pass
- Browser recording of component rendering

---

### Sprint 6 — Gardener (≈2 days)

**Goal:** Trace scanner, RLM score updater, quarantine staging, promotion engine.

| Task | File |
|------|------|
| Build Gardener daemon loop | `Core/gardener/daemon.ts` |
| Build trace scanner (read JSONL, compute valence) | `Core/gardener/scanner.ts` |
| Build RLM score updater (EMA formula) | `Core/gardener/rlm.ts` |
| Build promotion candidate identifier | `Core/gardener/candidates.ts` |
| Build staging system (`.staging/`, manifest, quarantine) | `Core/gardener/staging.ts` |
| Build promotion executor (move to Controls + jj commit) | `Core/gardener/promote.ts` |
| Build safety guardrails (rate limit, cycle detection, PII filter) | `Core/gardener/guardrails.ts` |
| Install `launchd` plist | `com.newos.gardener.plist` |

**Verification:**
- Write test session traces → Gardener computes correct valence
- `rlm_scores.json` updates with EMA formula
- High-confidence candidate → appears in `.staging/`
- 24h quarantine enforced (or manual override via CLI)
- Rate limit: 6th promotion in 1 hour → blocked
- `bun test gardener/` passes

---

### Sprint 7 — End-to-End Integration (≈3 days)

**Goal:** Wire everything together. Voice demo: "Show me my recent photos."

| Task | Details |
|------|---------|
| Build `newos` CLI tool | `bin/newos` — `add`, `list`, `validate`, `trace`, `stats`, `gardener` subcommands |
| Wire ASR stub → Gateway → Core → A2UI pipeline | Integration testing |
| Test: voice prompt → media gallery renders | E2E test |
| Test: approval flow (ask permission → UI confirm → continue) | E2E test |
| Test: daemon crash → launchd restart → zero lost state | Resilience test |
| Test: 8-hour soak test — no manual restarts needed | Stability test |
| Performance audit: time-to-first-feedback ≤ 300ms | Benchmark |

**Verification:**
- Demo recording: voice input → media gallery renders in browser
- All 6 daemons survive 8-hour uptime test
- `newos validate` reports zero errors
- `newos stats` shows session history

---

## 4. Risk Register

| Risk | Likelihood | Impact | Mitigation |
|------|-----------|--------|------------|
| OpenCode SDK API instability | Medium | High | Pin version, abstract behind `KernelAdapter` |
| `@parcel/watcher` build fails on current macOS | Low | High | Fallback to `chokidar` with polling |
| Qwen 1.5B too slow for Navigator role | Medium | Medium | Use FTS5 deterministic scorer for v1, skip LLM Navigator |
| `jj` not installed or wrong version | Low | Medium | Check in bootstrap, pin version |
| `launchd` plist misconfiguration | High | Medium | `plutil -lint` validation in bootstrap |
| ASR model too large for target hardware | Medium | High | Start with Whisper-medium, benchmark before large-v3 |

---

## 5. File Count Estimate

| Module | New Files | Lines (est.) |
|--------|-----------|-------------|
| Foundation (schemas, bootstrap) | ~10 | ~800 |
| Controls (indexer, MCP server) | ~12 | ~1,200 |
| OpenCode Core (harness, committer) | ~8 | ~900 |
| Store (writers, retention) | ~6 | ~500 |
| Gateway (queue, bridges, daemons) | ~12 | ~1,500 |
| A2UI (React app, 6 components) | ~15 | ~2,000 |
| Gardener (daemon, scanner, staging) | ~8 | ~900 |
| CLI (`newos` tool) | ~3 | ~400 |
| **Total** | **~74 files** | **~8,200 lines** |

---

## 6. Recommended Dispatch Strategy

Since the user has been dispatching work to **Claude Code** and **Codex** agents, the recommended approach is:

| Sprint | Agent | Reason |
|--------|-------|--------|
| Sprint 0 | Codex | Scaffolding + schemas — deterministic, parallel-safe |
| Sprint 1 | Claude Code | Controls MCP server — requires understanding OpenCode MCP protocol |
| Sprint 2 | Claude Code | Harness + Committer — needs OpenCode SDK knowledge |
| Sprint 3 | Codex | Store is simple filesystem ops + Zod validation |
| Sprint 4 | Claude Code | Gateway is complex (WebSocket, UDS, queue SM, canonicalizer) |
| Sprint 5 | Codex / Antigravity | A2UI React app — visual components, CSS |
| Sprint 6 | Claude Code | Gardener has subtle safety logic |
| Sprint 7 | Manual + Antigravity | Integration testing needs interactive debugging |

---

## 7. Immediate Next Steps

1. **Approve this plan** → begin Sprint 0
2. Create `~/newOS` and run bootstrap script
3. Extract all Zod schemas from PRDs into a shared `Core/schemas/` package
4. Install `bun` and `jj` if not present
5. Dispatch Sprint 1 (Controls) to Claude Code with the existing `claude-code-controls-mission.md` blueprint
