---
name: gardener-evaluate
description: >
  The core evaluation logic: scan recent session traces, compute
  valence scores, update RLM capability scores, identify promotion
  candidates, and stage qualifying artifacts for quarantine.
---

# Gardener Evaluate — Trace Analysis → RLM Update → Staging

## When To Use
Called by the Gardener daemon loop every 15 minutes (via `launchd` StartInterval).

## Protocol

### Step 1: Invoke `trace-scan`
```typescript
import { traceScan } from "../skills/trace-scan";

const scanResult = await traceScan({
  storeRoot: "~/newOS/Store",
  sinceMs: config.lastScanTime,
});

// Returns: { sessions_scanned, valences[], promotion_candidates[] }
```

### Step 2: Update RLM scores
```typescript
const scores = loadRLMScores("~/newOS/Controls/.meta/rlm_scores.json");

for (const session of scanResult.valences) {
  for (const capId of session.capabilities_used) {
    const current = scores[capId]?.score ?? 0.5;
    const alpha = 0.1; // Learning rate
    
    scores[capId] = {
      score: current + alpha * (session.valence - current),
      uses: (scores[capId]?.uses ?? 0) + 1,
      last_used: session.timestamp,
    };
  }
}

// Apply recency decay to unused capabilities
for (const [capId, data] of Object.entries(scores)) {
  const daysSinceUse = (Date.now() - data.last_used) / 86400000;
  data.score *= Math.exp(-0.1 * daysSinceUse);
}

persistRLMScores(scores);
```

### Step 3: Evaluate promotion candidates
```typescript
for (const candidate of scanResult.promotion_candidates) {
  // Guardrail checks
  if (candidate.confidence < 0.8) continue;
  if (isRateLimited()) continue;
  if (isCycleDetected(candidate)) continue;
  if (isDuplicate(candidate)) continue;
  if (containsPII(candidate)) continue;
  
  // Stage the artifact
  await stageArtifact(candidate, "~/newOS/Controls/.staging/");
}
```

### Step 4: Promote matured artifacts
```typescript
const manifest = loadStagingManifest();

for (const artifact of manifest.artifacts) {
  if (artifact.status !== "pending") continue;
  
  const age = Date.now() - new Date(artifact.staged_at).getTime();
  if (age < 24 * 60 * 60 * 1000) continue; // 24h quarantine
  
  // Move from .staging/ to main Controls
  const destPath = resolveControlsPath(artifact);
  await rename(
    `~/newOS/Controls/.staging/${artifact.filename}`,
    destPath
  );
  
  // Atomic commit with tag
  await jjCommit(`gardener: promote ${artifact.id}`);
  
  // Signal Navigator to reindex
  await navigatorReindex(destPath);
  
  artifact.status = "promoted";
}

saveStagingManifest(manifest);
```

## Promotion Type Resolution

| Candidate Type | Destination Directory | File Pattern |
|----------------|----------------------|-------------|
| `memory` | `Controls/memories/` | `<id>.memory.md` |
| `belief` | `Controls/beliefs/` | `<id>.belief.md` |
| `skill` | `Controls/skills/<name>/` | `SKILL.md` |
| `program` | `Controls/programs/` | `<name>.ts` |
| `agent` | `Controls/agents/` | `<name>.agent.md` |

## Error Handling
- `trace-scan` failure → log error, retry on next 15-min cycle
- `rlm_scores.json` corrupted → rebuild from all-0.5 scores + log warning
- Staging write failure → skip candidate, retry next cycle
- `jj commit` failure → leave artifact in `.staging/`, retry next cycle
