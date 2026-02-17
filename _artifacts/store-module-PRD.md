# Store Module — Product Requirements Document

**Module:** Store (The Memory Layer)
**Author:** Newfoundation AI Research Lab — CTO & Lead Engineer
**Version:** 1.0
**Date:** 2026-02-16
**Build Order:** 4th (after Controls + OpenCode Core + Gateway)

---

## 1. Why Store Fourth

Controls provides capabilities. Core reasons over them. Gateway feeds work in. The Store provides the **memory substrate** — the taxonomy of where user data lives, session traces for observability, and the retention logic that keeps the system from bloating.

The Store doesn't need to exist for the core loop to work (sessions can run without persisting traces), but _without it_ the Gardener (Module 5) has nothing to learn from. In build order, Store comes after Gateway because it only receives writes from the Committer — it's a downstream consumer.

---

## 2. Module Definition

The Store is the **persistent filesystem layer** where all user data, session history, and execution traces live. It is organized around a frozen 17-domain taxonomy that gives the system invariant spatial structure.

### Invariants
- **The 17-domain taxonomy is frozen.** No new domains. Use Goals/Projects/Spaces for specificity.
- **Session markdown is sacred.** Never delete session `.md` files. They are the user's permanent interaction history.
- **Traces are append-only.** `trace.jsonl` files are never modified, only appended to.
- **All mutations go through `jj`.** Every write is an atomic `jj commit` — full history, instant undo.
- **No database.** The Store is a directory tree. Period.

### What Store IS
- A hierarchical filesystem with a fixed taxonomy
- A location for session markdown + execution traces
- A retention layer that compresses old data without deleting meaningful artifacts
- The substrate that the Gardener reads to extract learning

### What Store IS NOT
- A database or data warehouse
- A search engine (that's the Navigator in Controls)
- Something that "thinks" — it's passive storage with lifecycle rules

---

## 3. Filesystem Layout

```
~/newOS/Store/
├── 01_health/
│   ├── goals/
│   │   └── <goal>/
│   │       └── projects/
│   │           └── <project>/
│   │               └── spaces/
│   │                   └── <space>/
│   │                       ├── sessions/
│   │                       │   ├── 2026-02-16T22-30-00Z.md
│   │                       │   └── 2026-02-16T22-30-00Z.trace.jsonl
│   │                       ├── artifacts/
│   │                       │   └── <file>
│   │                       └── vocab/
│   │                           └── synonyms.yaml
│   └── ...
├── 02_relationships/
├── 03_learning/
├── 04_engineering/
├── 05_creative/
├── 06_career/
├── 07_finance/
├── 08_legal/
├── 09_home/
├── 10_travel/
├── 11_entertainment/
├── 12_fitness/
├── 13_spiritual/
├── 14_community/
├── 15_administration/
├── 16_research/
└── 17_meta/                   # Catch-all for system-level sessions
```

### Hierarchy Rules

| Level | Naming | Created By |
|-------|--------|------------|
| Domain | `NN_name` (frozen) | Bootstrap script |
| Goal | User-defined slug | First session referencing it |
| Project | User-defined slug | First session referencing it |
| Space | `default` + user-defined | First session (auto-`default`) |

> [!IMPORTANT]
> The taxonomy is **frozen at 17 domains**. This is deliberate — it prevents category explosion and gives the Gardener a stable coordinate system. If a session doesn't fit neatly, it goes in `17_meta/`.

---

## 4. Session Anatomy

Every interaction with newOS produces a session. A session consists of:

### 4.1 Session Markdown (`<timestamp>.md`)

```markdown
---
session_id: "a1b2c3d4-..."
domain: "04_engineering"
goal: "newos-development"
project: "controls-module"
space: "default"
started_at: "2026-02-16T22:30:00Z"
ended_at: "2026-02-16T22:30:08Z"
duration_ms: 8200
source: "OMNILINGUAL_ASR"
intent: "add a new voice-listen skill"
status: "completed"
valence: 0.85
jj_commit_range: "abc123..def456"
steps_count: 3
---

## Intent
Add a new voice-listen skill to Controls.

## Plan
1. Create `Controls/skills/voice-listen/SKILL.md`
2. Populate with frontmatter and instructions
3. Verify indexer picks it up via `searchfs`

## Execution
- Step 1: ✅ Created SKILL.md (commit abc123)
- Step 2: ✅ Populated frontmatter (commit bcd234)
- Step 3: ✅ Verified — searchfs returns voice-listen in 12ms

## Result
Skill `voice-listen` is now discoverable in Controls.
```

**Key property:** This markdown is **human-readable**. A user can `cat` any session file and understand what happened, when, and why. This is the canonical record of every interaction.

### 4.2 Trace JSONL (`<timestamp>.trace.jsonl`)

Machine-readable execution trace, one JSON object per line:

```jsonl
{"ts":1708120200000,"event":"kernel_invoked","job_id":"a1b2c3d4","capability_count":42}
{"ts":1708120200050,"event":"navigator_started","intent":"add voice-listen skill","candidate_count":42}
{"ts":1708120200100,"event":"navigator_completed","selected_count":3,"top_card_id":"voice-listen"}
{"ts":1708120200150,"event":"planner_started","model":"claude-sonnet","token_budget":4096}
{"ts":1708120204000,"event":"planner_completed","plan_id":"plan-001","step_count":3}
{"ts":1708120204050,"event":"preflight_ok","checks":["capabilities_exist","no_cycles","tools_registered"]}
{"ts":1708120204100,"event":"step_started","step_id":"s1","action":"WRITE_FILE","capability_id":"voice-listen"}
{"ts":1708120205000,"event":"step_completed","step_id":"s1","duration_ms":900,"success":true}
{"ts":1708120205050,"event":"jj_committed","commit_hash":"abc123","files_changed":1}
{"ts":1708120208200,"event":"run_completed","plan_id":"plan-001","total_duration_ms":8200,"valence":0.85}
```

### 4.3 TraceEvent Schema

```typescript
import { z } from "zod";

export const TraceEventSchema = z.object({
  ts: z.number().describe("Unix timestamp in milliseconds"),
  event: z.enum([
    "kernel_invoked",
    "navigator_started", "navigator_completed",
    "planner_started", "planner_completed",
    "preflight_ok", "preflight_fail",
    "step_started", "step_completed",
    "tool_called", "file_written",
    "approval_requested", "approval_received",
    "jj_committed",
    "run_completed", "run_failed"
  ]),
}).passthrough(); // Allow event-specific fields
```

> [!NOTE]
> `.passthrough()` allows each event type to carry its own payload without separate schemas. The `event` discriminator is sufficient for consumers to interpret payload shape.

---

## 5. Sensitive Data Protection

### Hash Sensitive Arguments

Trace events **never** log raw secrets, API keys, or file contents. Sensitive args are hashed:

```typescript
function sanitizeTracePayload(payload: Record<string, any>): Record<string, any> {
  const sensitive = ["api_key", "token", "password", "secret", "content"];
  const sanitized = { ...payload };

  for (const key of Object.keys(sanitized)) {
    if (sensitive.some(s => key.toLowerCase().includes(s))) {
      sanitized[key] = `sha256:${hash(JSON.stringify(sanitized[key]))}`;
    }
  }

  return sanitized;
}
```

### File Content Rule
- Log **file paths**, never file contents in traces
- Log **operation type** (create, modify, delete), not the diff
- Exception: session markdown includes a human-readable summary written by the Synthesizer

---

## 6. Tiered Retention Policy

### 6.1 Retention Tiers

| Tier | Age | Session `.md` | Trace `.jsonl` | Artifacts |
|------|-----|---------------|----------------|-----------|
| **Hot** | 0-30 days | Full markdown | Full JSONL | Untouched |
| **Warm** | 30-180 days | Full markdown | Compressed `.jsonl.zst` | Untouched |
| **Cold** | 180+ days | Full markdown | Archived to `~/.newos/archive/` | Untouched |

> [!CAUTION]
> **Never delete session markdown.** It is the user's sacred interaction history. The retention policy only compresses/archives trace data — the human-readable session record is permanent.

### 6.2 Compression

Use **Zstandard** (`.zst`) for warm tier — 3-10× compression ratio, streaming decompression, built into Bun:

```typescript
async function compressTrace(tracePath: string): Promise<void> {
  const input = Bun.file(tracePath);
  const output = Bun.file(`${tracePath}.zst`);
  
  const compressed = Bun.gzipSync(await input.arrayBuffer()); // Use zstd when available
  await Bun.write(output, compressed);
  
  // Verify decompression before removing original
  const roundtrip = Bun.gunzipSync(await output.arrayBuffer());
  if (roundtrip.byteLength !== (await input.arrayBuffer()).byteLength) {
    throw new Error("Compression verification failed");
  }
  
  await unlink(tracePath);
}
```

### 6.3 Archive Trigger

A `launchd` Calendar interval trigger runs daily at 3 AM:

```xml
<key>StartCalendarInterval</key>
<dict>
  <key>Hour</key>
  <integer>3</integer>
  <key>Minute</key>
  <integer>0</integer>
</dict>
```

### 6.4 Storage Projections

| Usage Pattern | Sessions/Day | Avg Session Size | Annual Growth |
|---------------|-------------|------------------|---------------|
| Light | 10 | ~1.5 KB | ~55 MB |
| Moderate | 50 | ~1.5 KB | ~270 MB |
| Heavy | 200 | ~1.5 KB | ~1.1 GB |

With warm-tier compression, effective storage is ~30-40% of raw size.

---

## 7. APFS Copy-on-Write Leverage

`jj` snapshots use APFS copy-on-write (CoW) — creating a commit does **not** duplicate data. Modified files are stored as deltas at the filesystem level:

- **Commit cost:** Near-zero for unchanged files (only metadata pointer)
- **Snapshot cost:** Proportional to changed bytes only
- **Timestamp resolution:** APFS provides nanosecond timestamps — sufficient for trace event ordering without synthetic clocks

This means `jj commit` after every step costs almost nothing in storage — the entire session history is essentially free.

---

## 8. Native Technology Leverage

| Technology | Specific Use | Why This Choice |
|---|---|---|
| **Filesystem** | All storage — sessions, traces, artifacts, vocab | No database. `ls`, `cat`, `grep` work. Inspectable by default. |
| **APFS** | Copy-on-write for `jj` commits | Near-zero cost for frequent atomic commits. |
| **`jj`** | Atomic commits, history, undo | Every session mutation is a commit. `jj undo` restores any prior state. |
| **Zstandard (`.zst`)** | Warm-tier trace compression | 3-10× ratio. Streaming. Built into modern runtimes. |
| **JSONL** | Trace format | One object per line. Append-only. `grep`-able. No parser needed for scanning. |
| **YAML frontmatter** | Session metadata | Same format as Controls artifacts. Consistent across the system. |
| **`launchd`** | Retention cron | Calendar intervals survive daemon restarts. Catch-up execution. |
| **Zod** | Validate TraceEvent on write | Type-safe guarantee at the trace boundary. |

---

## 9. Interfaces with Other Modules

| Interface | Direction | Mechanism |
|---|---|---|
| **Core → Store** | Committer writes session `.md` + `trace.jsonl` | Filesystem write + `jj commit` (via `session-commit` skill) |
| **Store → Controls** | Indexer reads traces for session context | Filesystem read (via `trace-index` skill) |
| **Store → Gardener** | Gardener reads traces to extract learning | Filesystem read (via `trace-scan` skill) |
| **Gateway → Store** | Queue state archived in Store | `done/` jobs moved to domain-appropriate session dir |

> [!NOTE]
> The `session-commit` and `trace-index` skills are already defined in the OpenCode Core and Controls PRDs respectively. Store only needs one new skill: `trace-scan` (Gardener's read interface).

---

## 10. Session Path Resolution

When a `JobEnvelope` arrives, the Committer resolves the session path from context:

```typescript
function resolveSessionPath(context: JobContext): string {
  const { domain, goal, project, space } = context;
  const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
  
  const basePath = join(
    process.env.HOME!, "newOS", "Store",
    domain,
    "goals", goal,
    "projects", project,
    "spaces", space,
    "sessions"
  );
  
  // Auto-create directory tree if it doesn't exist
  mkdirSync(basePath, { recursive: true });
  
  return join(basePath, timestamp);
}

// Usage:
// resolveSessionPath({ domain: "04_engineering", goal: "newos", project: "controls", space: "default" })
// → ~/newOS/Store/04_engineering/goals/newos/projects/controls/spaces/default/sessions/2026-02-16T22-30-00Z
```

---

## 11. CLI Observability Tools

```bash
# Pretty-print a session trace with timing
newos trace <session-id>

# Show system stats — session count, avg duration, success rate
newos stats

# Chronological view of recent sessions
newos timeline

# Full-text search across session markdown files
newos search "voice-listen"

# Show storage usage by domain
newos storage

# Manual retention run
newos retention --dry-run    # Preview what would be compressed/archived
newos retention --run        # Execute retention policy
```

---

## 12. Bootstrap Script

```bash
#!/bin/bash
# ~/newOS/bin/store-bootstrap.sh
# Scaffolds the 17-domain taxonomy

set -euo pipefail

STORE_ROOT="${HOME}/newOS/Store"

# Create all 17 domains
for domain in \
  01_health 02_relationships 03_learning 04_engineering \
  05_creative 06_career 07_finance 08_legal \
  09_home 10_travel 11_entertainment 12_fitness \
  13_spiritual 14_community 15_administration 16_research \
  17_meta; do
  mkdir -p "${STORE_ROOT}/${domain}"
done

# Create archive directory
mkdir -p "${HOME}/.newos/archive"

# Create queue directories
mkdir -p "${HOME}/.newos/queue"/{ready,running,done,dead}

# Initialize jj
cd "${STORE_ROOT}"
if [ ! -d ".jj" ]; then
  jj git init
  jj commit -m "Store: initial 17-domain scaffold"
fi

echo "Store module bootstrapped."
echo "Domains: $(ls -1 ${STORE_ROOT} | wc -l | tr -d ' ')"
```

---

## 13. `launchd` Configuration (Retention Daemon)

```xml
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN"
  "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>com.newos.store-retention</string>
  <key>ProgramArguments</key>
  <array>
    <string>/opt/homebrew/bin/bun</string>
    <string>run</string>
    <string>~/newOS/Core/store/retention.ts</string>
  </array>
  <key>StartCalendarInterval</key>
  <dict>
    <key>Hour</key>
    <integer>3</integer>
    <key>Minute</key>
    <integer>0</integer>
  </dict>
  <key>StandardOutPath</key>
  <string>~/.newos/logs/store-retention.out.log</string>
  <key>StandardErrorPath</key>
  <string>~/.newos/logs/store-retention.err.log</string>
</dict>
</plist>
```

---

## 14. Acceptance Criteria

1. **Taxonomy scaffold:** Bootstrap script creates all 17 domain directories
2. **Session write:** Committer writes `<timestamp>.md` + `<timestamp>.trace.jsonl` in correct domain path
3. **Path resolution:** `resolveSessionPath()` auto-creates intermediate directories
4. **Trace append:** JSONL events append correctly — valid JSON per line
5. **Trace validation:** All events pass `TraceEventSchema.parse()`
6. **Sensitive data:** No raw secrets/API keys appear in traces — verified by scan
7. **Warm compression:** Traces older than 30 days are compressed to `.zst` (daily cron)
8. **Cold archive:** Traces older than 180 days are moved to `~/.newos/archive/`
9. **Session permanence:** No session `.md` file is ever deleted by any automated process
10. **`jj` tracking:** Every session write produces a `jj commit` with traceable hash
11. **CLI observability:** `newos trace`, `newos stats`, `newos timeline` produce correct output
