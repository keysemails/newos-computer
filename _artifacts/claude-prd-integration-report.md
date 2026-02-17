# Claude PRD Integration Report

**Date:** 2026-02-16
**Source:** `claude PRD/` folder (8 files, 7 module PRDs + index)

---

## Module Mapping: Claude's 7 → Our 5

Claude's decomposition splits what we have in our 5-module structure into 7 distinct modules. Before dispatching insights, here's the mapping:

| Claude Module | Claude # | Our Module | Our # |
|---------------|----------|------------|-------|
| Gateway & Queueing | 01 | Gateway & Queueing | 3 (not yet written) |
| OpenCode Kernel | 02 | OpenCode Core | 2 |
| A2UI Renderer | 03 | **Part of Gateway** (Gateway owns ui.sock) | 3 |
| Cognitive Control Plane | 04 | Controls | 1 |
| Navigator | 05 | **Part of Controls** (Navigator is the LSP sub-concern) | 1 |
| Gardener | 06 | Gardener | 5 (not yet written) |
| Store | 07 | Store | 4 (not yet written) |

> [!IMPORTANT]
> Claude treated A2UI and Navigator as standalone modules. In our architecture, A2UI is an interface surface managed by the Gateway, and Navigator is a sub-concern within Controls. The insights are still valuable — they just dispatch into different parent modules.

---

## Insights Dispatched by Module

### Module 1: Controls (`controls-module-PRD.md`)

**New insights to merge from** `04-COGNITIVE-CONTROL-PLANE.md` **+** `05-NAVIGATOR.md`:

#### Universal Card Header refinements
- Keep header minimal — **no** `version`, `author`, `created_at` in frontmatter. Use `jj log` for that.
- Add a `links` array for inter-artifact references (used by Planner to compose multi-capability plans)

#### Type-specific pointer formats
- **`.agent.md`** — includes `model_ref`, `allowed_paths`, `default_skills`  
- **`.model.md`** — includes `provider`, `latency_tier`, `cost_tier`, `strengths`, `constraints`
- **`.tool.md`** — includes `mcp_capabilities`, `side_effects`, `auth`, `safe_mode`
- **`.trigger.yaml`** — includes `match.schedule` (cron), `target.agent_id/skill_id`, `policy.dedupe_key`

#### Naming conventions table
| Type | Pattern | Example |
|------|---------|---------|
| Agent | `<name>.agent.md` | `default-plan.agent.md` |
| Skill | `<name>/SKILL.md` | `voice-listen/SKILL.md` |
| Model | `<name>.model.md` | `claude-sonnet.model.md` |
| Tool | `<name>.tool.md` | `filesystem-read.tool.md` |
| A2UI | `<name>.component.json` | `media-gallery.component.json` |
| Workflow | `<name>.plan.md` | `deploy-project.plan.md` |
| Trigger | `<name>.trigger.yaml` | `morning-briefing.trigger.yaml` |

#### `newos` CLI tool for Controls management
```bash
newos add skill voice-listen    # Scaffold new SKILL.md
newos add tool image-edit       # Scaffold new .tool.md
newos list skills               # List all skills
newos validate                  # Validate all Controls files
```

#### Navigator (Cognitive LSP) — deep technical additions

##### Complete SQLite schema with FTS5
```sql
CREATE TABLE capabilities (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('agent', 'skill', 'plan', 'model', 'tool', 'function', 'trigger', 'a2ui_component')),
  name TEXT NOT NULL,
  description TEXT,
  inputs TEXT,
  outputs TEXT,
  tags TEXT,
  filepath TEXT NOT NULL UNIQUE,
  rlm_score REAL DEFAULT 0.5,
  updated_at INTEGER NOT NULL
);

CREATE TABLE dependencies (
  source_id TEXT NOT NULL,
  target_id TEXT NOT NULL,
  relation TEXT NOT NULL CHECK (relation IN ('requires', 'enhances', 'composes', 'conflicts')),
  PRIMARY KEY (source_id, target_id)
);

CREATE VIRTUAL TABLE capabilities_fts USING fts5(name, description, content=capabilities, content_rowid=rowid);
-- + sync triggers for INSERT/UPDATE/DELETE
```

##### Scoring formula
```
score = (keyword_match × 0.4) + (tag_match × 0.2) + (rlm_score × 0.3) + (recency × 0.1)
```

##### Implementation phasing
1. **v1 (Demo):** Deterministic keyword + tag scorer, FTS5, <50ms
2. **v1.1:** Add `rlm_score` integration
3. **v1.2:** LLM Navigator (Qwen 1.5B) as opt-in deep search
4. **v2:** MCTS when Controls > 500 artifacts

##### Watcher debounce
50ms debounce on `@parcel/watcher` — coalesces rapid file changes (e.g., `jj commit` touching multiple files)

##### Safety net
Periodic full re-scan every 60s as fallback in case FSEvents misses events

##### Navigator token budget
| Step | Input | Output |
|------|-------|--------|
| Card pass (20 frontmatters) | ~2000 | ~200 |
| Deep pass (5 full files) | ~5000 | ~300 |
| **Total** | **~7000** | **~500** |

> [!WARNING]
> 10s for LLM Navigator is too slow for demo. Use deterministic scorer for v1.

---

### Module 2: OpenCode Core (`opencode-core-PRD.md`)

**New insights to merge from** `02-OPENCODE-KERNEL.md`:

#### `KernelAdapter` interface
Abstract behind a `KernelAdapter` interface to protect against OpenCode SDK API changes. Pin to specific SDK version.

#### Structured output enforcement
```
If Zod validation fails → retry once with error message appended.
If second attempt fails → emit run_failed with reason: "planner_schema_violation".
```

#### Performance budget table
| Operation | Target | Fallback |
|-----------|--------|----------|
| Navigator traversal | ≤500ms | ≤2s (with LLM re-ranking) |
| Planner inference (plan) | ≤4s | ≤8s |
| Per-step execution | ≤1s | ≤5s |
| Planner inference (synthesis) | ≤2s | ≤4s |
| `jj commit` | ≤100ms | ≤500ms |
| **Total end-to-end** | **≤8s** | **≤20s** |

#### Committer → Navigator direct sync
After writing to Controls, Committer calls `navigator.reindex(filepath)` synchronously — bypasses FSEvents debounce for immediate availability.

#### Preflight validation
Before executing EffectDAG, validate all `capability_id` references against Navigator index. Prevents executing plans with non-existent capabilities.

#### Comprehensive trace event table
| Event | Trigger | Payload |
|-------|---------|---------|
| `kernel_invoked` | Kernel receives input | `{ job_id, capability_count }` |
| `navigator_started` | Traversal begins | `{ intent, candidate_count }` |
| `navigator_completed` | Ranked cards returned | `{ selected_count, top_card_id }` |
| `planner_started` | Frontier inference starts | `{ model, token_budget }` |
| `planner_completed` | EffectDAG produced | `{ plan_id, step_count }` |
| `step_started` | Step begins | `{ step_id, action, capability_id }` |
| `step_completed` | Step finishes | `{ step_id, duration_ms, success }` |
| `approval_requested` | `requires_approval` step | `{ step_id, surface_id }` |
| `approval_received` | User responds | `{ step_id, decision }` |
| `jj_committed` | Snapshot taken | `{ commit_hash, files_changed }` |
| `run_completed` | All done | `{ plan_id, total_duration_ms }` |
| `run_failed` | Fatal error | `{ plan_id, error, failed_step_id }` |

---

### Module 3: Gateway & Queueing (to be written)

**Key insights from** `01-GATEWAY.md`:

#### ASR: `mlx-whisper` first, SeamlessM4T later
- Start with Whisper large-v3 via `mlx-whisper` (battle-tested on Apple Silicon, ~10x real-time)
- Add Silero VAD (~1MB) to gate the model — avoids wasting compute on silence
- SeamlessM4T for multilingual is Phase 2

#### Canonicalizer = pure function, ~1ms
- Flat YAML synonym map + lowercased matching. No fuzzy matching in v1.
- Space-local `vocab/` files for project-specific terms
- Optional `raw: true` flag for programmatic clients to skip canonicalization

#### Filesystem queue defense
- **Never upgrade to Redis/SQLite.** The inspectability of `ls ready/` is a debugging superpower.
- `dead/` letter queue for jobs that fail 3x with error metadata appended
- Cron trigger moves `done/` files older than 7 days to `archive/`

#### Trigger daemon leverages `launchd` Calendar intervals
- `launchd` fires at correct time even if daemon was down (catch-up execution)
- Trigger schedules in `.plist` are visible and diffable
- `@parcel/watcher` on `Controls/triggers/` for FSWatch-based triggers

#### `launchd` comparison table
| Feature | `launchd` | PM2 | systemd |
|---------|-----------|-----|---------|
| macOS native | ✅ PID 1 | ❌ Userland Node | ❌ Linux |
| Restart speed | ~50ms | ~500ms | ~200ms |
| Socket activation | ✅ | ❌ | ✅ |
| Resource limits | ✅ | ❌ | ✅ |

#### Socket activation detail
`launchd` creates socket before daemon starts → clients connect immediately, `launchd` buffers connections until daemon ready, socket survives crashes. Use `launch_activate_socket()` or `LAUNCH_DAEMON_SOCKET_NAME` env var.

#### Testing strategy
- **Unit:** Canonicalizer (pure fn — property-based testing with `fast-check`)
- **Integration:** Enqueue → appears in `ready/` → claim → appears in `running/`
- **E2E:** WebSocket text prompt → `UI_PATCH` arrives on `ui.sock`
- **Load:** 100 concurrent `JobEnvelopes` — no lost jobs, no duplicate claims

---

### A2UI Renderer → dispatches to Gateway module

**Key insights from** `03-A2UI-RENDERER.md`:

#### WebSocket ↔ Unix Socket Bridge (code pattern)
```typescript
const uiSocket = connect("~/.newos/run/ui.sock");
serve({
  port: 3210,
  fetch(req, server) {
    if (server.upgrade(req)) return;
    return new Response(Bun.file("./dist/index.html"));
  },
  websocket: {
    message(ws, message) { uiSocket.write(message + "\n"); },
    open(ws) { uiSocket.on("data", (data) => { ws.send(data); }); }
  }
});
```

#### React Component Registry pattern
```typescript
const ComponentRegistry = {
  'voice-listen': lazy(() => import('./components/VoiceListen')),
  'media-gallery': lazy(() => import('./components/MediaGallery')),
  'ui-confirm': lazy(() => import('./components/UIConfirm')),
  'ui-clarify-form': lazy(() => import('./components/UIClarifyForm')),
  'diff-viewer': lazy(() => import('./components/DiffViewer')),
  'timeline': lazy(() => import('./components/Timeline')),
};
```

#### Surface lifecycle rules
- Max 20 active surfaces; LRU eviction with `destroy` op
- WebSocket reconnection replays current surface state
- `test` operation in patches prevents race conditions

#### Voice UX details
- Listening indicator must appear **within 100ms** of hotkey press
- ASR partials stream at 10-20 updates/s using transcript `replace` ops
- Stability-based opacity (low stability = dimmer text)
- Confirmation chips for ambiguous intents (interactive surface)
- TTS is Phase 2 — display text responses only for demo

#### Performance budget
| Operation | Target |
|-----------|--------|
| Hotkey → listening indicator | ≤100ms |
| ASR partial → display | ≤50ms |
| Gallery render (20 items) | ≤200ms |
| Approval surface display | ≤150ms |
| User click → Gateway receipt | ≤50ms |

#### Accessibility
A2UI components must be keyboard-navigable and screen-reader compatible. Semantic HTML (`<button>`, `<form>`, `<dialog>`) — **non-negotiable for voice-first system**.

---

### Module 4: Store (to be written)

**Key insights from** `07-STORE.md`:

#### 17 invariant domain taxonomy
```
01_health    02_relationships  03_learning     04_engineering
05_creative  06_career         07_finance      08_legal
09_home      10_travel         11_entertainment 12_fitness
13_spiritual 14_community      15_administration 16_research
17_meta
```
> Taxonomy is frozen. Use Goals/Projects for specificity. `17_meta` is catch-all.

#### Complete TraceEvent Zod schema
```typescript
export const TraceEventSchema = z.object({
  ts: z.number().describe("Unix ms"),
  event: z.enum([
    "job_received", "registry_listed", "grep_ran",
    "candidates_scored", "artifact_opened", "plan_selected",
    "plan_synthesized", "preflight_ok", "preflight_fail",
    "step_started", "step_completed", "tool_called",
    "file_written", "approval_requested", "approval_received",
    "run_completed", "run_failed"
  ]),
}).passthrough();
```

#### Storage projections (important for capacity planning)
| Usage | Sessions/Day | Annual Growth |
|-------|-------------|---------------|
| Light | 10 | ~55 MB |
| Moderate | 50 | ~270 MB |
| Heavy | 200 | ~1.1 GB |

#### Tiered retention policy
1. **Hot (0-30 days):** Full markdown + JSONL
2. **Warm (30-180 days):** Markdown + compressed `.jsonl.zst`
3. **Cold (180+ days):** Markdown only, JSONL archived
4. **Never delete session markdown** — treat as sacred interaction history

#### APFS CoW leverage
`jj` snapshots use APFS copy-on-write — no data duplication. Nanosecond timestamps for trace ordering.

#### CLI observability tools
```bash
newos trace <session-id>    # Pretty-print trace
newos stats                 # Session count, avg duration, success rate
newos timeline              # Chronological recent sessions
newos search "filesystem"   # Full-text search across sessions
```

#### Sensitive data protection
Trace events hash sensitive args (`args_hash: "sha256:abc..."`) — never log raw secrets or API keys.

---

### Module 5: Gardener (to be written)

**Key insights from** `06-GARDENER.md`:

#### 5 promotion types (richer than our current spec)
1. **Memory** (`memory.md`) — factual knowledge about user's environment/preferences
2. **Program** (`program.ts`) — executable functions extracted from inline session code
3. **Belief** (`belief.md`) — heuristic rules that improved outcomes across sessions
4. **Skill** (`SKILL.md`) — reusable multi-step execution paths
5. **Agent** (`agent.md`) — specialized persona configurations (rare)

#### Quarantine/staging system
- New artifacts go to `Controls/.staging/` first
- Move to main Controls after 24 hours or manual approval
- Collision detection: check for duplicate `id` or fuzzy description match

#### Safety guardrails
- Max 5 promotions per hour
- Confidence threshold ≥ 0.8 for promotion
- Cycle detection: same intent within 24h = block
- PII detection filter: never promote file contents, only paths/metadata
- Every promotion tagged: `gardener/<artifact_id>` for easy revert

#### `rlm_scores.json` persistence
Persist in `~/newOS/Controls/.meta/rlm_scores.json` — avoids full Store re-scan on Navigator restart. Gardener updates periodically.

#### RLM scoring formula  
```
rlm_score = rlm_score + α × (valence - rlm_score)
// α = 0.1 (learning rate), exponential moving average
```

#### CLI commands
```bash
newos gardener pause     # Stop all promotions
newos gardener review    # Show pending in staging
```

#### Metrics to track
| Metric | Target |
|--------|--------|
| Promotion rate | 1-3/day |
| Survive quarantine | >80% |
| Navigator hit rate improvement | +5% monthly |
| Revert rate | <10% |
| Mean session valence | Trending positive |

#### Phased implementation
1. **Sprint 4:** Valence evaluation only → `rlm_scores.json`
2. **Phase 2:** Memory promotion
3. **Phase 3:** Belief promotion
4. **Phase 4:** Skill promotion
5. **Phase 5:** Program extraction

---

## Sprint Roadmap (from Claude's Index)

| Sprint | Weeks | Focus |
|--------|-------|-------|
| 0 | 1-2 | Foundation: `launchd` plists, IPC lib, `jj` init, queue primitives |
| 1 | 3-5 | Core Loop: Text ingress + queue + OpenCode SDK + minimal uird + Store |
| 2 | 6-8 | Intelligence: Navigator + Controls seed files + dual-model strategy |
| 3 | 9-10 | Voice + Demo: ASR daemon + voice UI surfaces + media gallery |
| 4 | 11-12 | Self-Improvement: Gardener daemon + recursive loop validation |

---

## Recommended Actions

1. **Merge** type-specific pointer formats, naming conventions, and `newos` CLI into `controls-module-PRD.md`
2. **Merge** performance budgets, `KernelAdapter`, preflight validation, and structured output retry into `opencode-core-PRD.md`
3. **Use** Gateway insights when writing Module 3 PRD (next)
4. **Use** Store insights when writing Module 4 PRD
5. **Use** Gardener insights when writing Module 5 PRD
6. **Delete** `claude PRD/` folder after integration is complete
