---
name: session-write
description: >
  Write a completed session record (markdown + trace JSONL) to the
  Store at the correct domain/goal/project/space path. This is the
  Committer's final step after all DAG execution completes.
---

# Session Write — Committer → Store

## When To Use
Called by the Committer at the end of a successful or failed session to persist
the session record and trace.

## Protocol (Filesystem Write + `jj commit`)

### Step 1: Resolve session path
```typescript
const sessionPath = resolveSessionPath(envelope.context);
// → ~/newOS/Store/04_engineering/goals/newos/projects/controls/spaces/default/sessions/2026-02-16T22-30-00Z
```

### Step 2: Write session markdown
```typescript
const sessionMd = renderSessionMarkdown({
  session_id: session.id,
  domain: envelope.context.domain,
  goal: envelope.context.goal,
  project: envelope.context.project,
  space: envelope.context.space,
  started_at: session.startedAt,
  ended_at: new Date().toISOString(),
  duration_ms: Date.now() - session.startedAt,
  source: envelope.source,
  intent: envelope.intent,
  status: session.failed ? "failed" : "completed",
  valence: computeValence(session.traceEvents),
  jj_commit_range: `${session.firstCommit}..${session.lastCommit}`,
  steps_count: session.stepsCompleted,
  plan: session.plan,
  execution: session.executionLog,
  result: session.synthesizedResult,
});

await Bun.write(`${sessionPath}.md`, sessionMd);
```

### Step 3: Write trace JSONL
```typescript
const traceLines = session.traceEvents
  .map(event => JSON.stringify(event))
  .join("\n") + "\n";

await Bun.write(`${sessionPath}.trace.jsonl`, traceLines);
```

### Step 4: Atomic `jj commit`
```typescript
await jjCommit(
  `session: ${envelope.context.domain}/${envelope.context.goal} — ${envelope.intent}`,
  [sessionPath + ".md", sessionPath + ".trace.jsonl"]
);
```

## Auto-Create Directories
`resolveSessionPath` creates the full directory tree if needed:
```typescript
mkdirSync(dirname(sessionPath), { recursive: true });
```

## Error Handling
- Disk full → log critical error, do NOT retry (user must free space)
- `jj commit` fails → log error, session files still exist on disk (recoverable)
- Path too long → hash the space name (APFS limit: 255 chars per component)
