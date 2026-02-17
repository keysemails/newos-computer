# Gardener Module — Product Requirements Document

**Module:** Gardener (The Self-Improvement Engine)
**Author:** Newfoundation AI Research Lab — CTO & Lead Engineer
**Version:** 1.0
**Date:** 2026-02-16
**Build Order:** 5th (final — depends on all other modules)

---

## 1. Why Gardener Last

Controls provides capabilities. Core reasons over them. Gateway feeds work in. Store persists history. The Gardener **closes the recursive loop** — it reads session traces from the Store, evaluates what worked and what didn't, and promotes new artifacts into Controls.

This is the module that makes newOS _alive_. Without it, the system is static. With it, the system learns from every interaction and gets better over time. It must be last because it depends on all four other modules being operational.

---

## 2. Module Definition

The Gardener is a **background daemon** that periodically scans session traces in the Store, evaluates outcomes, updates capability scores, and — when sufficient evidence accumulates — promotes new artifacts into Controls.

### Invariants
- **Never modifies the Store.** Read-only access to session traces.
- **Never modifies existing Controls artifacts.** Only _adds_ new artifacts via staging.
- **Rate-limited.** Max 5 promotions per hour. Confidence threshold ≥ 0.8.
- **Reversible.** Every promotion is a `jj commit` tagged `gardener/<artifact_id>` — one command to revert.
- **No LLM calls in the hot loop.** Valence evaluation is deterministic. LLM is only used for artifact _synthesis_ during promotion (cold path).

### What Gardener IS
- A periodic scanner of session traces
- An RLM (Reinforcement Learning from Memory) score updater
- An artifact promotion engine with quarantine staging
- The mechanism that makes Controls grow organically

### What Gardener IS NOT
- A real-time agent (it runs on a timer, not per-request)
- A policy engine (it doesn't decide what's allowed — that's Permissions in Core)
- A data pipeline (it doesn't transform or move data — it reads Store and writes Controls)

---

## 3. Architecture

```
                          ┌──────────────────┐
                          │  Store (read-only)│
                          │  session traces   │
                          └────────┬─────────┘
                                   │
                            trace-scan skill
                                   │
                          ┌────────▼─────────┐
                          │  Gardener Daemon  │
                          │                   │
                          │  ┌─────────────┐  │
                          │  │ Valence      │  │
                          │  │ Evaluator    │  │
                          │  └──────┬──────┘  │
                          │         │          │
                          │  ┌──────▼──────┐  │
                          │  │ RLM Score    │  │
                          │  │ Updater      │  │
                          │  └──────┬──────┘  │
                          │         │          │
                          │  ┌──────▼──────┐  │
                          │  │ Promotion    │  │
                          │  │ Engine       │  │
                          │  └──────┬──────┘  │
                          └─────────┼─────────┘
                                    │
                   ┌────────────────┼────────────────┐
                   │                │                 │
            ┌──────▼──────┐  ┌─────▼──────┐  ┌──────▼──────┐
            │ .staging/   │  │ rlm_scores │  │ Navigator   │
            │ (quarantine)│  │   .json    │  │ reindex     │
            │             │  │            │  │             │
            └──────┬──────┘  └────────────┘  └─────────────┘
                   │
            24h or manual
                   │
            ┌──────▼──────┐
            │ Controls/   │
            │ (promoted)  │
            │ + jj commit │
            └─────────────┘
```

---

## 4. The Recursive Loop

This is newOS's core innovation — a self-improving cognitive system:

```
User speaks
  → Gateway creates JobEnvelope
    → Core navigates Controls (scored by RLM)
      → Core plans + executes
        → Committer writes session to Store
          → Gardener reads session trace
            → Updates RLM scores (capabilities that worked get boosted)
            → Promotes new artifacts to Controls (if evidence is strong)
              → Next session benefits from better scores + new capabilities
                → Loop repeats, system improves
```

The key insight: **the Gardener doesn't need to be fast.** It runs in the background. The improvement feeds forward into _future_ sessions, not the current one. This means it can be conservative, careful, and slow without impacting user-facing latency.

---

## 5. 5 Promotion Types

### 5.1 Memory (`memory.md`)

Factual knowledge about the user's environment, preferences, or workflows.

**Example:** After 5 sessions where the user asks about "photos" and always means `~/Pictures/`, the Gardener creates:

```markdown
---
id: mem-photos-location
kind: memory
name: Photos Default Location
description: User's photos are stored at ~/Pictures/
tags: [domain:creative, type:location]
confidence: 0.92
source_sessions: ["sess-a1", "sess-a2", "sess-a3", "sess-a4", "sess-a5"]
---

The user stores photos at `~/Pictures/`. When asked to "show photos",
resolve to this location. Includes both Apple Photos Library and
loose files.
```

**Promotion trigger:** Same factual pattern observed ≥3 sessions spanning ≥24 hours.

### 5.2 Belief (`belief.md`)

Heuristic rules that improved outcomes across sessions.

**Example:** After observing that `jj commit` with descriptive messages leads to higher session valence:

```markdown
---
id: belief-descriptive-commits
kind: belief
name: Descriptive Commit Messages
description: Sessions with descriptive jj commit messages have 30% higher valence
tags: [domain:engineering, type:heuristic]
confidence: 0.85
evidence_sessions: 12
---

When constructing jj commit messages, include:
1. The intent category (e.g., "session: creative/photos — ...")
2. The specific action taken
3. The number of files changed

Evidence: 12 sessions with descriptive messages averaged 0.82 valence
vs 0.63 for generic messages.
```

**Promotion trigger:** Statistical pattern across ≥10 sessions with p < 0.05.

### 5.3 Skill (`SKILL.md`)

Reusable multi-step execution paths extracted from successful sessions.

**Example:** After 3 sessions where the user asks to "organize photos by date" and the Planner produces the same EffectDAG:

```markdown
---
name: organize-photos-by-date
description: >
  Sort photos in a directory into year/month subdirectories based
  on EXIF date metadata. Handles JPEG, PNG, HEIC formats.
---

# Organize Photos by Date

## Steps
1. Read all image files from source directory
2. Extract EXIF date from each file
3. Create year/month directory structure
4. Move files into appropriate directories
5. Report summary (moved count, skipped count)
```

**Promotion trigger:** Same EffectDAG shape observed ≥3 sessions with ≥0.8 valence.

### 5.4 Program (`program.ts`)

Executable functions extracted from inline session code.

**Example:** A shell command that the user runs frequently gets extracted:

```typescript
// programs/resize-images.ts
export async function resizeImages(
  dir: string,
  maxWidth: number = 1920
): Promise<{ processed: number; skipped: number }> {
  // Extracted from sessions sess-b1, sess-b2, sess-b3
  const files = await glob(`${dir}/**/*.{jpg,png,heic}`);
  let processed = 0, skipped = 0;
  
  for (const file of files) {
    const img = await sharp(file);
    const meta = await img.metadata();
    if ((meta.width ?? 0) <= maxWidth) { skipped++; continue; }
    await img.resize(maxWidth).toFile(file + ".tmp");
    await rename(file + ".tmp", file);
    processed++;
  }
  
  return { processed, skipped };
}
```

**Promotion trigger:** Same executable pattern used ≥3 sessions. Must pass lint + type-check.

### 5.5 Agent (`agent.md`)

Specialized persona configurations — the rarest promotion type.

**Example:** After many sessions in a specific domain, the Gardener notices a distinct persona pattern:

```markdown
---
id: agent-photo-curator
kind: agent
name: Photo Curator
model_ref: claude-sonnet
allowed_tools: [filesystem-read, filesystem-write, image-metadata]
default_skills: [organize-photos-by-date, resize-images]
system_prompt: |
  You are a Photo Curator. You help organize, tag, and manage
  the user's photo library. Prefer non-destructive operations.
  Always create backups before moving files.
---
```

**Promotion trigger:** ≥20 sessions in the same domain/goal with consistent tool usage patterns. Very rare — expect <1/month.

---

## 6. Quarantine Staging

New artifacts go to `Controls/.staging/` first — never directly to main Controls.

```
~/newOS/Controls/.staging/
├── mem-photos-location.memory.md
├── organize-photos-by-date/
│   └── SKILL.md
└── .staging-manifest.json
```

### Staging Manifest

```json
{
  "artifacts": [
    {
      "id": "mem-photos-location",
      "type": "memory",
      "staged_at": "2026-02-16T23:00:00Z",
      "confidence": 0.92,
      "source_sessions": ["sess-a1", "sess-a2", "sess-a3"],
      "auto_promote_at": "2026-02-17T23:00:00Z",
      "status": "pending"
    }
  ]
}
```

### Promotion Rules

| Check | Rule |
|-------|------|
| **Confidence** | ≥ 0.8 |
| **Quarantine period** | 24 hours (or manual `newos gardener promote <id>`) |
| **Duplicate check** | No existing artifact with same `id` or fuzzy description match (Levenshtein ≤ 0.3) |
| **Cycle detection** | Same intent promoted and reverted within 24h → block |
| **Rate limit** | Max 5 promotions per hour |
| **PII filter** | Never promote file contents — only paths, metadata, patterns |

### On Promotion

1. Move artifact from `.staging/` to appropriate Controls directory
2. `jj commit -m "gardener: promote <artifact_id>"`
3. Tag commit: `gardener/<artifact_id>` (for easy revert)
4. Signal Navigator to reindex: `navigator.reindex(filepath)`
5. Remove from staging manifest

### On Rejection

```bash
newos gardener reject <artifact_id>   # Remove from staging, log reason
```

---

## 7. RLM Score System

### 7.1 Score Persistence

Scores persist in `~/newOS/Controls/.meta/rlm_scores.json`:

```json
{
  "voice-listen": { "score": 0.75, "uses": 42, "last_used": 1708120200000 },
  "organize-photos-by-date": { "score": 0.92, "uses": 8, "last_used": 1708120100000 },
  "filesystem-read": { "score": 0.60, "uses": 156, "last_used": 1708120200000 }
}
```

### 7.2 Update Formula (Exponential Moving Average)

```typescript
function updateRLMScore(
  currentScore: number,
  sessionValence: number,  // -1.0 to 1.0
  alpha: number = 0.1      // Learning rate
): number {
  return currentScore + alpha * (sessionValence - currentScore);
}
```

- **α = 0.1** — slow learning rate, resistant to noise
- Positive valence → score drifts up → Navigator ranks capability higher
- Negative valence → score drifts down → Navigator deprioritizes
- Unused capabilities decay via `recency_decay = exp(-0.1 × days_since_last_use)`

### 7.3 Score Integration

The Navigator's `searchfs` scoring formula uses `rlm_score`:

```
final_score = (keyword_match × 0.4) + (tag_match × 0.2) + (rlm_score × 0.3) + (recency × 0.1)
```

This means capabilities that consistently produce good outcomes float to the top, while unreliable capabilities sink — **without any explicit programming**.

### 7.4 Bootstrap (Cold Start)

When no `rlm_scores.json` exists (first boot):
- All capabilities start at `score: 0.5` (neutral)
- First 10 sessions establish baseline
- Scores stabilize after ~50 sessions

---

## 8. Safety Guardrails

| Guardrail | Implementation |
|-----------|---------------|
| **Rate limit** | Max 5 promotions/hour, enforced by counter in `.staging-manifest.json` |
| **Confidence threshold** | ≥ 0.8 or promotion blocked |
| **Cycle detection** | If same intent promoted + reverted within 24h → block for 7 days |
| **PII protection** | Never promote file contents. Only paths, metadata, structural patterns. |
| **Commit tagging** | Every promotion tagged `gardener/<id>` — `jj undo` reverts cleanly |
| **Pause command** | `newos gardener pause` stops all promotions immediately |
| **Review command** | `newos gardener review` shows all pending staging artifacts |
| **Max staging** | Max 20 artifacts in `.staging/` at once — queue excess |
| **Duplicate prevention** | Fuzzy match against existing Controls artifacts before staging |
| **Promotion hours** | Promotions only execute during 02:00-06:00 (configurable) — never during active use |

---

## 9. Native Technology Leverage

| Technology | Specific Use | Why This Choice |
|---|---|---|
| **Bun runtime** | Gardener daemon, JSONL parsing, file operations | Native TS, fast startup, built-in test runner |
| **`launchd`** | Supervise daemon + Calendar interval scheduling | Periodic wake every 15 min. Catch-up execution if missed. |
| **`jj`** | Atomic promotion commits, tagged for easy revert | `jj undo` reverses any promotion. `jj log --revisions gardener/` shows all. |
| **Zod** | Validate staging manifest, trace events | Type safety at every boundary |
| **JSONL** | Read session traces | Line-by-line streaming — handle large trace files without OOM |
| **`@parcel/watcher`** | Watch `.staging/` for manual file drops | Allow user to stage artifacts manually |
| **SQLite (optional, v2)** | Aggregate scoring analytics | Only if `rlm_scores.json` exceeds ~10K entries |

---

## 10. `launchd` Configuration

```xml
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN"
  "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>com.newos.gardener</string>
  <key>ProgramArguments</key>
  <array>
    <string>/opt/homebrew/bin/bun</string>
    <string>run</string>
    <string>~/newOS/Core/gardener/daemon.ts</string>
  </array>
  <key>KeepAlive</key>
  <true/>
  <key>StartInterval</key>
  <integer>900</integer>
  <key>StandardOutPath</key>
  <string>~/.newos/logs/gardener.out.log</string>
  <key>StandardErrorPath</key>
  <string>~/.newos/logs/gardener.err.log</string>
  <key>EnvironmentVariables</key>
  <dict>
    <key>NEWOS_HOME</key>
    <string>~/newOS</string>
    <key>GARDENER_ALPHA</key>
    <string>0.1</string>
  </dict>
</dict>
</plist>
```

**`StartInterval: 900`** — wakes every 15 minutes to scan traces. `launchd` guarantees catch-up if missed.

---

## 11. Daemon Loop

```typescript
async function gardenerLoop(): Promise<void> {
  const config = loadConfig();
  
  // 1. Scan recent traces
  const scanResult = await traceScan(config.storeRoot, config.lastScanTime);
  
  // 2. Update RLM scores
  for (const valence of scanResult.valences) {
    updateRLMScore(valence.capabilities_used, valence.valence);
  }
  persistRLMScores();
  
  // 3. Identify promotion candidates
  const candidates = identifyPromotionCandidates(scanResult);
  
  // 4. Stage candidates (if quarantine checks pass)
  for (const candidate of candidates) {
    if (!passesGuardrails(candidate)) continue;
    if (isDuplicate(candidate)) continue;
    await stageArtifact(candidate);
  }
  
  // 5. Check quarantine — promote mature staged artifacts
  await promoteMaturedArtifacts();
  
  // 6. Update last scan time
  config.lastScanTime = Date.now();
  saveConfig(config);
  
  // 7. Log summary
  log({
    scanned: scanResult.sessions_scanned,
    scores_updated: scanResult.valences.length,
    candidates: candidates.length,
    promoted: promotedCount,
  });
}
```

---

## 12. Interfaces with Other Modules

| Interface | Direction | Mechanism | Skill |
|---|---|---|---|
| **Store → Gardener** | Gardener reads traces | Filesystem read | `trace-scan` |
| **Gardener → Controls** | Promotes new artifacts | Filesystem write + `jj commit` | `controls-promote` |
| **Gardener → Navigator** | Signals reindex after promotion | `navigator.reindex(filepath)` | Direct call |
| **Gardener → Controls** | Updates RLM scores | Write `rlm_scores.json` | File write |

> [!NOTE]
> The `trace-scan` skill is defined in the Store PRD. The `controls-promote` skill is defined in the Controls PRD. The Gardener needs one new skill: `gardener-evaluate` (the valence evaluation + promotion decision logic).

---

## 13. Metrics & Observability

### Target Metrics

| Metric | Target | Measurement |
|--------|--------|-------------|
| Promotion rate | 1-3/day | Count of artifacts moved from `.staging/` to Controls |
| Quarantine survival | >80% | % of staged artifacts that actually promote |
| Navigator hit rate improvement | +5% monthly | % of sessions where top-ranked capability is used |
| Revert rate | <10% | % of promotions reverted by user or cycle detection |
| Mean session valence | Trending positive | Rolling 30-day average of all session valences |
| RLM score convergence | <50 sessions | Number of sessions before scores stabilize |

### CLI Commands

```bash
newos gardener status          # Show daemon status, last scan, pending count
newos gardener pause           # Stop all promotions
newos gardener resume          # Resume promotions
newos gardener review          # List all artifacts in .staging/
newos gardener promote <id>    # Manually promote a staged artifact
newos gardener reject <id>     # Reject a staged artifact
newos gardener scores          # Show top/bottom RLM scores
newos gardener history         # Show recent promotions (from jj log)
```

---

## 14. Phased Implementation

| Phase | Sprint | Focus | Deliverable |
|-------|--------|-------|-------------|
| 1 | Sprint 4 | **Valence evaluation only** | `trace-scan` → compute valence → write `rlm_scores.json` |
| 2 | Sprint 5 | **Memory promotion** | Extract factual patterns → stage `.memory.md` artifacts |
| 3 | Sprint 6 | **Belief promotion** | Extract heuristic rules → stage `.belief.md` artifacts |
| 4 | Sprint 7 | **Skill promotion** | Extract EffectDAG patterns → stage `SKILL.md` artifacts |
| 5 | Sprint 8 | **Program extraction** | Extract executable functions → stage `.ts` programs |

> [!WARNING]
> Agent promotion (type 5) is intentionally excluded from the phased plan. It requires ≥20 sessions in a single domain before triggering — unlikely to happen naturally before Phase 5 is validated. Implement only after Phases 1-4 are proven stable.

---

## 15. Acceptance Criteria

1. **Daemon starts:** `bun run daemon.ts` starts, connects to Store, and performs first scan
2. **Valence computation:** Scan produces correct valence scores for test session traces
3. **RLM score update:** `rlm_scores.json` updates correctly after scan — scores drift toward valence
4. **Staging:** High-confidence candidates appear in `Controls/.staging/` with correct manifest
5. **Quarantine period:** Staged artifacts are NOT promoted before 24h (or manual override)
6. **Duplicate detection:** Artifact with same `id` or similar description is blocked from staging
7. **Rate limiting:** 6th promotion within an hour is blocked
8. **Cycle detection:** Promoted-then-reverted artifact is blocked for 7 days
9. **Promotion commit:** Promoted artifacts produce `jj commit` tagged `gardener/<id>`
10. **Revert:** `jj undo` cleanly removes promoted artifact from Controls
11. **Navigator reindex:** After promotion, `searchfs` returns the new artifact within 100ms
12. **Pause/Resume:** `newos gardener pause` and `resume` work correctly
13. **PII safety:** No file contents, API keys, or passwords appear in promoted artifacts
