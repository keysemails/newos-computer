---
name: queue-worker
description: >
  Claim a JobEnvelope from `ready/`, atomically move to `running/`,
  dispatch to OpenCode Core via `gateway.sock`, and move to `done/`
  or `dead/` on completion or failure.
---

# Queue Worker — Filesystem Queue → OpenCode Core

## When To Use
Continuously running loop inside the Gateway process. Claims jobs from `ready/` and dispatches them.

## Protocol (Filesystem + Unix Domain Socket)

### Step 1: Scan for ready jobs
```typescript
const jobs = await readdir("~/.newos/queue/ready/");
if (jobs.length === 0) {
  await Bun.sleep(100); // Polling interval
  continue;
}
```

### Step 2: Atomic claim (rename)
```typescript
const jobFile = jobs[0];
const readyPath = `~/.newos/queue/ready/${jobFile}`;
const runningPath = `~/.newos/queue/running/${jobFile}`;

// rename(2) is atomic on APFS
await rename(readyPath, runningPath);
```

### Step 3: Read and validate JobEnvelope
```typescript
const raw = await Bun.file(runningPath).json();
const envelope = JobEnvelopeSchema.parse(raw);
```

### Step 4: Dispatch to OpenCode Core
```typescript
const gatewaySocket = connect("~/.newos/run/gateway.sock");
gatewaySocket.write(JSON.stringify(envelope) + "\n");

// Wait for completion signal from Core
const result = await waitForCompletion(envelope.id, { timeout: 60_000 });
```

### Step 5: Move to done/ or handle failure
```typescript
if (result.success) {
  await rename(runningPath, `~/.newos/queue/done/${jobFile}`);
} else {
  const job = JobEnvelopeSchema.parse(await Bun.file(runningPath).json());
  if (job.retry_count < 3) {
    job.retry_count++;
    await Bun.write(runningPath, JSON.stringify(job));
    await rename(runningPath, `~/.newos/queue/ready/${jobFile}`);
  } else {
    // Append error metadata
    const deadJob = { ...job, error: result.error, failed_at: Date.now() };
    await Bun.write(runningPath, JSON.stringify(deadJob));
    await rename(runningPath, `~/.newos/queue/dead/${jobFile}`);
  }
}
```

## Crash Recovery (on restart)
```typescript
// Reclaim stale running jobs older than TTL
const running = await readdir("~/.newos/queue/running/");
for (const file of running) {
  const stat = await Bun.file(`~/.newos/queue/running/${file}`).stat();
  if (Date.now() - stat.mtimeMs > 60_000) {
    await rename(`~/.newos/queue/running/${file}`, `~/.newos/queue/ready/${file}`);
  }
}
```

## Error Handling
- `rename` fails (ENOENT) → another worker claimed it, skip
- Core socket unavailable → re-queue to `ready/` after 5s delay
- Zod validation fails → move directly to `dead/` (malformed job, no retry)
