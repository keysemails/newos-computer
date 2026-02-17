---
name: trace-scan
description: >
  Read session traces from the Store to extract learning signals for
  the Gardener. Walks recent sessions, parses JSONL traces, computes
  valence scores, and identifies promotion candidates.
---

# Trace Scan — Store → Gardener

## When To Use
Called periodically by the Gardener daemon (every 15 minutes or on demand) to scan
recent sessions for learning signals.

## Protocol (Filesystem Read)

### Step 1: List recent sessions
```typescript
import { readdir, stat } from "fs/promises";
import { join } from "path";

async function listRecentSessions(
  storeRoot: string,
  sinceMs: number = Date.now() - 24 * 60 * 60 * 1000 // Last 24h
): Promise<string[]> {
  const sessions: string[] = [];
  
  // Walk all 17 domains recursively
  for (const domain of await readdir(storeRoot)) {
    const domainPath = join(storeRoot, domain);
    // Recursively find all .trace.jsonl files newer than `sinceMs`
    await walkForTraces(domainPath, sinceMs, sessions);
  }
  
  return sessions.sort(); // Chronological order
}
```

### Step 2: Parse trace JSONL
```typescript
import { TraceEventSchema } from "../schemas/trace-event";

async function parseTrace(tracePath: string): Promise<TraceEvent[]> {
  const content = await Bun.file(tracePath).text();
  return content
    .split("\n")
    .filter(line => line.trim().length > 0)
    .map(line => TraceEventSchema.parse(JSON.parse(line)));
}
```

### Step 3: Compute valence score
```typescript
interface SessionValence {
  session_id: string;
  domain: string;
  intent: string;
  valence: number;           // -1.0 to 1.0
  capabilities_used: string[];
  duration_ms: number;
  success: boolean;
}

function computeValence(events: TraceEvent[]): number {
  const completed = events.find(e => e.event === "run_completed");
  const failed = events.find(e => e.event === "run_failed");
  
  if (failed) return -0.5;
  if (!completed) return 0.0;
  
  // Positive signal: fast + successful
  const duration = completed.total_duration_ms ?? 20000;
  const speedBonus = Math.max(0, 1 - (duration / 20000)); // 0-1, faster = higher
  
  return Math.min(1.0, 0.5 + speedBonus * 0.5);
}
```

### Step 4: Return scan results
```typescript
interface TraceScanResult {
  sessions_scanned: number;
  period_start: number;
  period_end: number;
  valences: SessionValence[];
  promotion_candidates: PromotionCandidate[];
}

interface PromotionCandidate {
  type: "memory" | "belief" | "skill" | "program";
  source_session: string;
  evidence: string;        // Why this is a candidate
  confidence: number;      // 0-1
}
```

## Decompression Handling
If trace file is `.jsonl.zst` (warm tier), decompress before parsing:
```typescript
const isCompressed = tracePath.endsWith(".zst");
const content = isCompressed
  ? new TextDecoder().decode(Bun.gunzipSync(await Bun.file(tracePath).arrayBuffer()))
  : await Bun.file(tracePath).text();
```

## Error Handling
- Malformed JSONL line → log warning, skip line, continue scan
- Missing trace file for a session → skip session, log warning
- Corrupted `.zst` file → log error, skip, flag for manual review
