# Claude Code Mission: Build the Gateway & Queueing Module

## Objective
Build the **entire Gateway & Queueing module** for newOS. This includes:
1. The directory scaffold (`~/newOS/Core/gateway/`)
2. The filesystem queue (`~/.newos/queue/{ready,running,done,dead}/`)
3. The Gateway main process (`index.ts`) — Bun HTTP + WebSocket server
4. The Canonicalizer (`canonicalize.ts`) — deterministic synonym replacement
5. The Queue State Machine (`queue.ts`) — atomic rename transitions
6. The Queue Worker loop (`worker.ts`) — claim → dispatch → done/dead
7. The WebSocket ↔ Unix Socket bridge (`bridge.ts`) — A2UI relay
8. The ASR daemon stub (`asrd.ts`) — JSONL over Unix socket
9. The Trigger daemon (`triggerd.ts`) — FSEvents + trigger resolution
10. The Webhook ingress handler (inside `index.ts`)
11. All Zod schemas (`schemas.ts`) — JobEnvelope, UI_PATCH, UI_EVENT, etc.
12. Default vocab synonym map (`vocab/default-synonyms.yaml`)
13. The `launchd` plists for gateway and asrd
14. Interface skill files copied to Controls
15. Validation tests (`validate.test.ts`)
16. Bootstrap script (`setup.sh`)

**Do NOT stop until every acceptance criterion passes.**

---

## System Context

- **OS**: macOS
- **Runtime**: Bun (at `/Users/sofianedelloue/.bun/bin/bun`)
- **VCS**: Jujutsu (`jj`) at `/opt/homebrew/bin/jj`
- **Workspace**: `~/newOS/` already exists with `.jj` repo init
- **Controls module**: Already exists at `~/newOS/Controls/` with agents, models, skills, a2ui, tools, triggers
- **OpenCode Core**: Already exists at `~/newOS/Core/opencode-kernel/` with harness, committer, schemas
- **`~/.newos/run/` and `~/.newos/logs/` already exist**
- **`~/newOS/Core/gateway/` does NOT exist yet** — you must create it
- **Interface skill drafts**: Available in workspace at `_artifacts/skills/` for `queue-worker`, `text-ingest`, `voice-ingest`, `trigger-resolve`, `ui-bridge`

---

## Phase 1: Directory Scaffold

### 1.1 Create the gateway directory tree
```
~/newOS/Core/gateway/
├── package.json
├── tsconfig.json
├── index.ts               # Main Bun server (HTTP + WebSocket + bridge)
├── schemas.ts             # All Zod schemas
├── canonicalize.ts        # Deterministic vocabulary normalization
├── queue.ts               # Filesystem queue state machine
├── worker.ts              # Queue worker loop
├── bridge.ts              # WebSocket ↔ Unix Socket bridge
├── asrd.ts                # ASR daemon stub
├── triggerd.ts            # Trigger daemon
├── validate.test.ts       # Bun test suite
├── setup.sh               # Bootstrap script
└── vocab/
    └── default-synonyms.yaml  # Default synonym map
```

### 1.2 Create queue directories
```bash
mkdir -p ~/.newos/queue/ready
mkdir -p ~/.newos/queue/running
mkdir -p ~/.newos/queue/done
mkdir -p ~/.newos/queue/dead
```

---

## Phase 2: Schemas (`schemas.ts`)

```typescript
import { z } from "zod";

// === JobEnvelope (the universal job format) ===
export const JobEnvelopeSchema = z.object({
  id: z.string().uuid(),
  source: z.enum(["OMNILINGUAL_ASR", "TEXT_PROMPT", "TRIGGER", "SERVICE"]),
  intent: z.string().min(1).describe("The canonicalized request"),
  context: z.object({
    domain: z.string(),
    goal: z.string(),
    project: z.string(),
    space: z.string(),
  }),
  timestamp: z.number(),
  retry_count: z.number().default(0),
  raw_input: z.string().optional().describe("Pre-canonicalization text"),
});
export type JobEnvelope = z.infer<typeof JobEnvelopeSchema>;

// === Text Prompt Message (inbound from WebSocket) ===
export const TextPromptSchema = z.object({
  type: z.literal("TEXT_PROMPT"),
  text: z.string().min(1),
  context: z.object({
    domain: z.string().default("default"),
    goal: z.string().default("general"),
    project: z.string().default("inbox"),
    space: z.string().default("default"),
  }).optional(),
  raw: z.boolean().optional(),
});
export type TextPrompt = z.infer<typeof TextPromptSchema>;

// === ASR Event (from asrd) ===
export const ASREventSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("partial"),
    text: z.string(),
    stability: z.number().min(0).max(1),
  }),
  z.object({
    type: z.literal("final"),
    text: z.string(),
    language: z.string().default("en"),
    confidence: z.number().min(0).max(1),
  }),
]);
export type ASREvent = z.infer<typeof ASREventSchema>;

// === UI Patch (outbound to A2UI) ===
export const UIPatchOpSchema = z.object({
  op: z.enum(["add", "replace", "remove", "test"]),
  path: z.string(),
  value: z.any().optional(),
});

export const UIPatchSchema = z.object({
  type: z.literal("UI_PATCH"),
  surface_id: z.string(),
  patch: z.array(UIPatchOpSchema),
  interactive: z.boolean().default(false),
});
export type UIPatch = z.infer<typeof UIPatchSchema>;

// === UI Event (inbound from A2UI) ===
export const UIEventSchema = z.object({
  type: z.literal("UI_EVENT"),
  surface_id: z.string(),
  action: z.enum(["APPROVE_COMMIT", "REJECT", "FORM_SUBMIT", "SELECT_CANDIDATE"]),
  payload: z.record(z.any()).optional(),
});
export type UIEvent = z.infer<typeof UIEventSchema>;

// === Canonicalize Result ===
export const CanonicalizeResultSchema = z.object({
  canonical: z.string(),
  candidates: z.array(z.string()).optional(),
  raw: z.string(),
});
export type CanonicalizeResult = z.infer<typeof CanonicalizeResultSchema>;

// === Webhook Message ===
export const WebhookMessageSchema = z.object({
  source: z.string(),
  payload: z.record(z.any()),
  signature: z.string().optional(),
});
export type WebhookMessage = z.infer<typeof WebhookMessageSchema>;

// === Trigger Definition ===
export const TriggerDefSchema = z.object({
  id: z.string(),
  kind: z.literal("trigger"),
  name: z.string(),
  description: z.string().optional(),
  source: z.enum(["fswatch", "cron", "webhook", "manual"]),
  match: z.string(),
  target_agent: z.string().optional(),
  target_skill: z.string().optional(),
  intent_template: z.string().optional(),
  policy: z.object({
    dedupe_key: z.string().optional(),
    rate_limit: z.string().optional(),
    concurrency_key: z.string().optional(),
  }).optional(),
});
export type TriggerDef = z.infer<typeof TriggerDefSchema>;
```

---

## Phase 3: Canonicalizer (`canonicalize.ts`)

```typescript
import { readFileSync, existsSync, readdirSync } from "fs";
import { parse as parseYaml } from "yaml";
import type { CanonicalizeResult } from "./schemas";

const NEWOS_ROOT = process.env.NEWOS_ROOT ?? `${process.env.HOME}/newOS`;

// Load synonyms from a YAML file
function loadSynonyms(vocabDir: string): Record<string, string> {
  const synonyms: Record<string, string> = {};
  if (!existsSync(vocabDir)) return synonyms;

  for (const file of readdirSync(vocabDir)) {
    if (!file.endsWith(".yaml") && !file.endsWith(".yml")) continue;
    try {
      const content = readFileSync(`${vocabDir}/${file}`, "utf-8");
      const parsed = parseYaml(content);
      if (parsed && typeof parsed === "object") {
        Object.assign(synonyms, parsed);
      }
    } catch {
      // Skip invalid YAML files
    }
  }
  return synonyms;
}

// Load default synonyms from gateway vocab
const defaultVocabDir = `${import.meta.dir}/vocab`;
let defaultSynonyms: Record<string, string> | null = null;

function getDefaultSynonyms(): Record<string, string> {
  if (!defaultSynonyms) {
    defaultSynonyms = loadSynonyms(defaultVocabDir);
  }
  return defaultSynonyms;
}

export function canonicalize(
  raw: string,
  spacePath?: string
): CanonicalizeResult {
  // Merge default + space-specific synonyms
  const defaults = getDefaultSynonyms();
  const spaceVocab = spacePath ? loadSynonyms(`${spacePath}/vocab`) : {};
  const synonyms = { ...defaults, ...spaceVocab };

  let text = raw.toLowerCase().trim();

  // Apply synonym replacements (word-boundary aware)
  for (const [from, to] of Object.entries(synonyms)) {
    const regex = new RegExp(`\\b${from.toLowerCase()}\\b`, "gi");
    text = text.replace(regex, to);
  }

  // Collapse multiple spaces
  text = text.replace(/\s+/g, " ").trim();

  return { canonical: text, raw };
}
```

---

## Phase 4: Queue State Machine (`queue.ts`)

```typescript
import { readdir, rename, stat } from "fs/promises";
import { existsSync, mkdirSync } from "fs";
import { JobEnvelopeSchema, type JobEnvelope } from "./schemas";

const QUEUE_ROOT = `${process.env.HOME}/.newos/queue`;
const QUEUE_DIRS = ["ready", "running", "done", "dead"] as const;
const TTL_MS = 60_000; // 60 seconds

// Ensure queue directories exist
export function ensureQueueDirs(): void {
  for (const dir of QUEUE_DIRS) {
    const path = `${QUEUE_ROOT}/${dir}`;
    if (!existsSync(path)) mkdirSync(path, { recursive: true });
  }
}

// Enqueue a job to ready/
export async function enqueue(envelope: JobEnvelope): Promise<void> {
  // Validate before writing
  JobEnvelopeSchema.parse(envelope);
  const path = `${QUEUE_ROOT}/ready/${envelope.id}.json`;
  await Bun.write(path, JSON.stringify(envelope, null, 2));
  console.error(`[queue] Enqueued job ${envelope.id} to ready/`);
}

// Claim the oldest job from ready/ → running/ (atomic rename)
export async function claim(): Promise<JobEnvelope | null> {
  const readyDir = `${QUEUE_ROOT}/ready`;
  let files: string[];
  try {
    files = await readdir(readyDir);
  } catch {
    return null;
  }

  const jsonFiles = files.filter(f => f.endsWith(".json"));
  if (jsonFiles.length === 0) return null;

  // Sort by name (UUID, effectively random but consistent)
  jsonFiles.sort();
  const file = jsonFiles[0];
  const readyPath = `${readyDir}/${file}`;
  const runningPath = `${QUEUE_ROOT}/running/${file}`;

  try {
    // Atomic rename(2) on APFS
    await rename(readyPath, runningPath);
  } catch (err: any) {
    if (err.code === "ENOENT") return null; // Another worker claimed it
    throw err;
  }

  const raw = await Bun.file(runningPath).json();
  return JobEnvelopeSchema.parse(raw);
}

// Complete a job: running/ → done/
export async function complete(jobId: string): Promise<void> {
  const file = `${jobId}.json`;
  await rename(`${QUEUE_ROOT}/running/${file}`, `${QUEUE_ROOT}/done/${file}`);
  console.error(`[queue] Job ${jobId} completed → done/`);
}

// Fail a job: retry or dead-letter
export async function fail(jobId: string, error: string): Promise<void> {
  const file = `${jobId}.json`;
  const runningPath = `${QUEUE_ROOT}/running/${file}`;

  const raw = await Bun.file(runningPath).json();
  const job = JobEnvelopeSchema.parse(raw);

  if (job.retry_count < 3) {
    // Increment retry and re-queue
    const updated = { ...job, retry_count: job.retry_count + 1 };
    await Bun.write(runningPath, JSON.stringify(updated, null, 2));
    await rename(runningPath, `${QUEUE_ROOT}/ready/${file}`);
    console.error(`[queue] Job ${jobId} retry ${updated.retry_count}/3 → ready/`);
  } else {
    // Dead letter
    const deadJob = { ...job, error, failed_at: Date.now() };
    await Bun.write(runningPath, JSON.stringify(deadJob, null, 2));
    await rename(runningPath, `${QUEUE_ROOT}/dead/${file}`);
    console.error(`[queue] Job ${jobId} dead-lettered → dead/`);
  }
}

// Reclaim stale running jobs (crash recovery)
export async function reclaimStale(): Promise<number> {
  const runningDir = `${QUEUE_ROOT}/running`;
  let files: string[];
  try {
    files = await readdir(runningDir);
  } catch {
    return 0;
  }

  let reclaimed = 0;
  for (const file of files) {
    if (!file.endsWith(".json")) continue;
    try {
      const fileStat = await stat(`${runningDir}/${file}`);
      if (Date.now() - fileStat.mtimeMs > TTL_MS) {
        await rename(`${runningDir}/${file}`, `${QUEUE_ROOT}/ready/${file}`);
        console.error(`[queue] Reclaimed stale job: ${file}`);
        reclaimed++;
      }
    } catch {
      // File may have been moved by another process
    }
  }
  return reclaimed;
}

// List jobs in a queue directory
export async function listJobs(
  state: (typeof QUEUE_DIRS)[number]
): Promise<string[]> {
  try {
    const files = await readdir(`${QUEUE_ROOT}/${state}`);
    return files.filter(f => f.endsWith(".json"));
  } catch {
    return [];
  }
}
```

---

## Phase 5: WebSocket ↔ Unix Socket Bridge (`bridge.ts`)

```typescript
import { connect, type Socket } from "net";
import type { ServerWebSocket } from "bun";
import type { UIPatch } from "./schemas";

const UI_SOCK = `${process.env.HOME}/.newos/run/ui.sock`;

// Surface state cache for reconnection replay
const surfaceState = new Map<string, any>();
// Buffered patches during disconnect (max 100)
const patchBuffer: string[] = [];
const MAX_BUFFER = 100;

let uiSocket: Socket | null = null;
let activeWs: ServerWebSocket<any> | null = null;

// Connect to ui.sock with retry
function connectToUISocket(): void {
  if (uiSocket) {
    try { uiSocket.destroy(); } catch {}
  }

  uiSocket = connect(UI_SOCK);

  uiSocket.on("data", (data: Buffer) => {
    const message = data.toString().trim();
    if (!message) return;

    for (const line of message.split("\n")) {
      // Cache surface state for reconnection
      try {
        const parsed = JSON.parse(line);
        if (parsed.type === "UI_PATCH" && parsed.surface_id) {
          surfaceState.set(parsed.surface_id, parsed);
        }
      } catch {}

      // Forward to browser
      if (activeWs && activeWs.readyState === 1) {
        activeWs.send(line);
      } else {
        // Buffer for reconnection
        if (patchBuffer.length < MAX_BUFFER) {
          patchBuffer.push(line);
        }
      }
    }
  });

  uiSocket.on("error", (err: Error) => {
    console.error(`[bridge] ui.sock error:`, err.message);
    setTimeout(connectToUISocket, 500);
  });

  uiSocket.on("close", () => {
    console.error(`[bridge] ui.sock closed, reconnecting...`);
    setTimeout(connectToUISocket, 500);
  });
}

// Handle WebSocket connection from browser
export function onWebSocketOpen(ws: ServerWebSocket<any>): void {
  activeWs = ws;
  console.error(`[bridge] Browser WebSocket connected`);

  // Replay cached surface state
  for (const [_, patch] of surfaceState) {
    ws.send(JSON.stringify(patch));
  }

  // Flush buffered patches
  while (patchBuffer.length > 0) {
    const msg = patchBuffer.shift()!;
    ws.send(msg);
  }
}

// Handle WebSocket message from browser (UI_EVENT)
export function onWebSocketMessage(
  ws: ServerWebSocket<any>,
  message: string | Buffer
): void {
  const msg = message.toString();
  console.error(`[bridge] Browser → Core:`, msg);

  // Forward to ui.sock
  if (uiSocket && !uiSocket.destroyed) {
    uiSocket.write(msg + "\n");
  } else {
    console.error(`[bridge] ui.sock not connected, cannot relay UI_EVENT`);
  }
}

// Handle WebSocket close
export function onWebSocketClose(ws: ServerWebSocket<any>): void {
  if (activeWs === ws) {
    activeWs = null;
  }
  console.error(`[bridge] Browser WebSocket disconnected`);
}

// Initialize bridge
export function initBridge(): void {
  connectToUISocket();
  console.error(`[bridge] Initialized, connecting to ${UI_SOCK}`);
}

// Send a UI_PATCH directly (for Gateway-originated patches like voice-listen)
export function sendUIPatch(patch: UIPatch): void {
  const msg = JSON.stringify(patch);
  surfaceState.set(patch.surface_id, patch);

  if (activeWs && activeWs.readyState === 1) {
    activeWs.send(msg);
  } else {
    if (patchBuffer.length < MAX_BUFFER) {
      patchBuffer.push(msg);
    }
  }
}
```

---

## Phase 6: Queue Worker (`worker.ts`)

```typescript
import { claim, complete, fail, reclaimStale } from "./queue";
import { connect } from "net";
import type { JobEnvelope } from "./schemas";

const GATEWAY_SOCK = `${process.env.HOME}/.newos/run/gateway.sock`;
const POLL_INTERVAL = 100; // ms

// Dispatch a claimed job to OpenCode Core via gateway.sock
async function dispatchToCore(job: JobEnvelope): Promise<boolean> {
  return new Promise((resolve) => {
    try {
      const socket = connect(GATEWAY_SOCK);
      let resolved = false;

      socket.on("connect", () => {
        socket.write(JSON.stringify(job) + "\n");
        console.error(`[worker] Dispatched job ${job.id} to Core`);
        // For now, consider dispatch success = job success
        // In production, wait for completion signal
        socket.end();
        if (!resolved) { resolved = true; resolve(true); }
      });

      socket.on("error", (err: Error) => {
        console.error(`[worker] Core dispatch error: ${err.message}`);
        if (!resolved) { resolved = true; resolve(false); }
      });

      // Timeout after 5 seconds
      setTimeout(() => {
        if (!resolved) {
          resolved = true;
          socket.destroy();
          resolve(false);
        }
      }, 5000);
    } catch (err) {
      console.error(`[worker] Cannot connect to Core:`, err);
      resolve(false);
    }
  });
}

// Main worker loop
export async function startWorker(): Promise<void> {
  console.error(`[worker] Starting queue worker...`);

  // Reclaim stale jobs on startup
  const reclaimed = await reclaimStale();
  if (reclaimed > 0) {
    console.error(`[worker] Reclaimed ${reclaimed} stale jobs`);
  }

  // Polling loop
  while (true) {
    try {
      const job = await claim();
      if (!job) {
        await Bun.sleep(POLL_INTERVAL);
        continue;
      }

      console.error(`[worker] Claimed job ${job.id}: "${job.intent}"`);

      const success = await dispatchToCore(job);
      if (success) {
        await complete(job.id);
      } else {
        await fail(job.id, "Core dispatch failed");
      }
    } catch (err) {
      console.error(`[worker] Worker error:`, err);
      await Bun.sleep(POLL_INTERVAL * 5);
    }
  }
}
```

---

## Phase 7: ASR Daemon Stub (`asrd.ts`)

```typescript
/**
 * asrd — ASR Daemon Stub
 *
 * In production, this runs mlx-whisper for real-time transcription.
 * For initial build, this is a stub that:
 * 1. Creates the asr.sock Unix Domain Socket
 * 2. Accepts connections
 * 3. Emits simulated partial + final events for testing
 */

import { unlinkSync, existsSync } from "fs";

const ASR_SOCK = `${process.env.HOME}/.newos/run/asr.sock`;

// Remove stale socket
if (existsSync(ASR_SOCK)) {
  try { unlinkSync(ASR_SOCK); } catch {}
}

console.error(`[asrd] Starting ASR daemon stub...`);
console.error(`[asrd] Listening on ${ASR_SOCK}`);

const server = Bun.listen({
  unix: ASR_SOCK,
  socket: {
    open(socket) {
      console.error(`[asrd] Client connected`);
      // Send a test sequence after 1 second
      setTimeout(async () => {
        const partials = [
          { type: "partial", text: "Show", stability: 0.3 },
          { type: "partial", text: "Show me", stability: 0.5 },
          { type: "partial", text: "Show me my recent", stability: 0.7 },
          { type: "partial", text: "Show me my recent photos", stability: 0.9 },
        ];
        for (const p of partials) {
          socket.write(JSON.stringify(p) + "\n");
          await Bun.sleep(200);
        }
        // Final transcript
        socket.write(JSON.stringify({
          type: "final",
          text: "Show me my recent photos and videos",
          language: "en",
          confidence: 0.95,
        }) + "\n");
        console.error(`[asrd] Sent test transcript sequence`);
      }, 1000);
    },
    data(socket, data) {
      // asrd doesn't expect inbound data
    },
    close(socket) {
      console.error(`[asrd] Client disconnected`);
    },
    error(socket, error) {
      console.error(`[asrd] Socket error:`, error);
    },
  },
});

console.error(`[asrd] ASR daemon stub ready`);
```

---

## Phase 8: Trigger Daemon (`triggerd.ts`)

```typescript
/**
 * triggerd — Trigger Daemon
 *
 * Watches ~/newOS/Controls/triggers/ for .trigger.yaml files
 * and enqueues JobEnvelopes when triggers fire.
 *
 * Uses @parcel/watcher for FSEvents-based watching.
 * Cron triggers use setInterval as a launchd Calendar interval stub.
 */

import { readFileSync, readdirSync, existsSync } from "fs";
import { parse as parseYaml } from "yaml";
import { enqueue, ensureQueueDirs } from "./queue";
import { TriggerDefSchema, type TriggerDef, type JobEnvelope } from "./schemas";
import { randomUUID } from "crypto";

const NEWOS_ROOT = process.env.NEWOS_ROOT ?? `${process.env.HOME}/newOS`;
const TRIGGERS_DIR = `${NEWOS_ROOT}/Controls/triggers`;

// Load all trigger definitions
function loadTriggers(): TriggerDef[] {
  if (!existsSync(TRIGGERS_DIR)) return [];
  const triggers: TriggerDef[] = [];

  for (const file of readdirSync(TRIGGERS_DIR)) {
    if (!file.endsWith(".trigger.yaml") && !file.endsWith(".trigger.md")) continue;
    try {
      const content = readFileSync(`${TRIGGERS_DIR}/${file}`, "utf-8");
      // Extract YAML frontmatter
      const match = content.match(/^---\n([\s\S]*?)\n---/);
      if (!match) continue;
      const parsed = parseYaml(match[1]);
      const trigger = TriggerDefSchema.parse(parsed);
      triggers.push(trigger);
      console.error(`[triggerd] Loaded trigger: ${trigger.id} (${trigger.source})`);
    } catch (err) {
      console.error(`[triggerd] Failed to load ${file}:`, err);
    }
  }
  return triggers;
}

// Create a JobEnvelope from a trigger
function triggerToEnvelope(trigger: TriggerDef, eventPayload?: any): JobEnvelope {
  return {
    id: randomUUID(),
    source: "TRIGGER",
    intent: trigger.intent_template ?? `trigger:${trigger.id}`,
    context: {
      domain: "system",
      goal: "automation",
      project: "triggers",
      space: "default",
    },
    timestamp: Date.now(),
    retry_count: 0,
    raw_input: JSON.stringify({ trigger_id: trigger.id, event: eventPayload }),
  };
}

export async function startTriggerd(): Promise<void> {
  console.error(`[triggerd] Starting trigger daemon...`);
  ensureQueueDirs();

  const triggers = loadTriggers();
  console.error(`[triggerd] Loaded ${triggers.length} trigger(s)`);

  // Set up FSWatch triggers using @parcel/watcher if available
  const fswatchTriggers = triggers.filter(t => t.source === "fswatch");
  if (fswatchTriggers.length > 0) {
    try {
      const watcher = await import("@parcel/watcher");
      for (const trigger of fswatchTriggers) {
        const watchPath = trigger.match.replace("~", process.env.HOME!).replace(/\/\*\*\/.*$/, "");
        if (existsSync(watchPath)) {
          watcher.subscribe(watchPath, (err, events) => {
            if (err) { console.error(`[triggerd] Watch error:`, err); return; }
            for (const event of events) {
              console.error(`[triggerd] FSWatch: ${event.type} ${event.path}`);
              const envelope = triggerToEnvelope(trigger, { path: event.path, type: event.type });
              enqueue(envelope).catch(e => console.error(`[triggerd] Enqueue error:`, e));
            }
          });
          console.error(`[triggerd] Watching: ${watchPath} for trigger ${trigger.id}`);
        }
      }
    } catch {
      console.error(`[triggerd] @parcel/watcher not available, skipping FSWatch triggers`);
    }
  }

  // Set up cron triggers (using setInterval as stub)
  const cronTriggers = triggers.filter(t => t.source === "cron");
  for (const trigger of cronTriggers) {
    // Simple interval parsing: "*/5 * * * *" → every 5 minutes
    const intervalMs = 5 * 60 * 1000; // Default 5 min
    setInterval(async () => {
      console.error(`[triggerd] Cron fire: ${trigger.id}`);
      const envelope = triggerToEnvelope(trigger);
      await enqueue(envelope).catch(e => console.error(`[triggerd] Enqueue error:`, e));
    }, intervalMs);
    console.error(`[triggerd] Cron trigger ${trigger.id} scheduled (${intervalMs}ms interval)`);
  }

  console.error(`[triggerd] Trigger daemon ready`);
}
```

---

## Phase 9: Gateway Main Process (`index.ts`)

```typescript
import { serve } from "bun";
import { randomUUID } from "crypto";
import { existsSync, mkdirSync } from "fs";
import { connect } from "net";
import {
  TextPromptSchema,
  ASREventSchema,
  JobEnvelopeSchema,
  WebhookMessageSchema,
  type JobEnvelope,
  type UIPatch,
} from "./schemas";
import { canonicalize } from "./canonicalize";
import { enqueue, ensureQueueDirs } from "./queue";
import { startWorker } from "./worker";
import { initBridge, onWebSocketOpen, onWebSocketMessage, onWebSocketClose, sendUIPatch } from "./bridge";
import { startTriggerd } from "./triggerd";

const NEWOS_ROOT = process.env.NEWOS_ROOT ?? `${process.env.HOME}/newOS`;
const PORT = Number(process.env.GATEWAY_PORT ?? 3210);
const ASR_SOCK = `${process.env.HOME}/.newos/run/asr.sock`;

// Ensure directories
ensureQueueDirs();
for (const dir of [`${process.env.HOME}/.newos/run`, `${process.env.HOME}/.newos/logs`]) {
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
}

console.error(`[gateway] Starting Gateway...`);
console.error(`[gateway] NEWOS_ROOT=${NEWOS_ROOT}`);

// === ASR Socket Client ===
function connectToASR(): void {
  try {
    const socket = connect(ASR_SOCK);
    socket.on("data", (data: Buffer) => {
      const lines = data.toString().trim().split("\n");
      for (const line of lines) {
        try {
          const event = ASREventSchema.parse(JSON.parse(line));
          if (event.type === "partial") {
            // Relay partial transcripts to A2UI
            sendUIPatch({
              type: "UI_PATCH",
              surface_id: "voice-listen-001",
              patch: [
                { op: "replace", path: "/props/transcript", value: event.text },
                { op: "replace", path: "/props/stability", value: event.stability },
              ],
              interactive: false,
            });
          } else if (event.type === "final") {
            // Create JobEnvelope from final transcript
            const spacePath = `${NEWOS_ROOT}/Store/default`;
            const canon = canonicalize(event.text, spacePath);
            const envelope: JobEnvelope = {
              id: randomUUID(),
              source: "OMNILINGUAL_ASR",
              intent: canon.canonical,
              context: { domain: "default", goal: "general", project: "inbox", space: "default" },
              timestamp: Date.now(),
              retry_count: 0,
              raw_input: canon.raw,
            };
            enqueue(envelope).catch(e => console.error(`[gateway] ASR enqueue error:`, e));
            // Update voice-listen surface
            sendUIPatch({
              type: "UI_PATCH",
              surface_id: "voice-listen-001",
              patch: [
                { op: "replace", path: "/props/status", value: "processing" },
                { op: "replace", path: "/props/transcript", value: event.text },
              ],
              interactive: false,
            });
          }
        } catch (err) {
          console.error(`[gateway] Invalid ASR event:`, err);
        }
      }
    });
    socket.on("error", () => setTimeout(connectToASR, 2000));
    socket.on("close", () => setTimeout(connectToASR, 2000));
    console.error(`[gateway] Connected to ASR daemon`);
  } catch {
    setTimeout(connectToASR, 2000);
  }
}

// === Bun HTTP + WebSocket Server ===
const server = serve({
  port: PORT,
  fetch(req, server) {
    const url = new URL(req.url);

    // WebSocket upgrade for A2UI
    if (url.pathname === "/ws" || url.pathname === "/") {
      if (server.upgrade(req)) return undefined;
    }

    // Webhook ingress
    if (url.pathname === "/webhook" && req.method === "POST") {
      return handleWebhook(req);
    }

    // Health check
    if (url.pathname === "/health") {
      return new Response(JSON.stringify({ status: "ok", uptime: process.uptime() }), {
        headers: { "Content-Type": "application/json" },
      });
    }

    // Queue status
    if (url.pathname === "/queue/status") {
      return handleQueueStatus();
    }

    return new Response("newOS Gateway", { status: 200 });
  },
  websocket: {
    open(ws) {
      onWebSocketOpen(ws);
    },
    message(ws, message) {
      const msg = message.toString();
      try {
        const parsed = JSON.parse(msg);

        // Handle TEXT_PROMPT
        if (parsed.type === "TEXT_PROMPT") {
          const prompt = TextPromptSchema.parse(parsed);
          const spacePath = prompt.context
            ? `${NEWOS_ROOT}/Store/${prompt.context.domain}/${prompt.context.goal}/${prompt.context.project}/${prompt.context.space}`
            : undefined;

          const canon = prompt.raw ? { canonical: prompt.text, raw: prompt.text } : canonicalize(prompt.text, spacePath);

          const envelope: JobEnvelope = {
            id: randomUUID(),
            source: "TEXT_PROMPT",
            intent: canon.canonical,
            context: prompt.context ?? { domain: "default", goal: "general", project: "inbox", space: "default" },
            timestamp: Date.now(),
            retry_count: 0,
            raw_input: canon.raw,
          };

          enqueue(envelope)
            .then(() => {
              ws.send(JSON.stringify({ type: "ACK", job_id: envelope.id, canonical_intent: canon.canonical }));
            })
            .catch((err) => {
              ws.send(JSON.stringify({ type: "ERROR", message: "Queue unavailable" }));
            });
          return;
        }

        // Handle UI_EVENT (relay to bridge)
        if (parsed.type === "UI_EVENT") {
          onWebSocketMessage(ws, msg);
          return;
        }

        ws.send(JSON.stringify({ type: "ERROR", message: `Unknown message type: ${parsed.type}` }));
      } catch (err: any) {
        ws.send(JSON.stringify({ type: "ERROR", message: err.message ?? "Invalid JSON" }));
      }
    },
    close(ws) {
      onWebSocketClose(ws);
    },
  },
});

// === Webhook Handler ===
async function handleWebhook(req: Request): Promise<Response> {
  try {
    const body = await req.json();
    const webhook = WebhookMessageSchema.parse(body);

    // TODO: HMAC signature verification

    const envelope: JobEnvelope = {
      id: randomUUID(),
      source: "SERVICE",
      intent: `webhook:${webhook.source}`,
      context: { domain: "system", goal: "automation", project: "webhooks", space: "default" },
      timestamp: Date.now(),
      retry_count: 0,
      raw_input: JSON.stringify(webhook.payload),
    };

    await enqueue(envelope);
    return new Response(JSON.stringify({ status: "accepted", job_id: envelope.id }), {
      status: 202,
      headers: { "Content-Type": "application/json" },
    });
  } catch (err: any) {
    return new Response(JSON.stringify({ error: err.message }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }
}

// === Queue Status Handler ===
async function handleQueueStatus(): Promise<Response> {
  const { listJobs } = await import("./queue");
  const [ready, running, done, dead] = await Promise.all([
    listJobs("ready"),
    listJobs("running"),
    listJobs("done"),
    listJobs("dead"),
  ]);
  return new Response(JSON.stringify({
    ready: ready.length,
    running: running.length,
    done: done.length,
    dead: dead.length,
  }), { headers: { "Content-Type": "application/json" } });
}

// === Start Everything ===
console.error(`[gateway] HTTP server on port ${PORT}`);
console.error(`[gateway] WebSocket on ws://localhost:${PORT}/ws`);

// Initialize bridge
initBridge();

// Connect to ASR daemon
connectToASR();

// Start trigger daemon
startTriggerd().catch(err => console.error(`[gateway] Trigger daemon error:`, err));

// Start queue worker
startWorker().catch(err => console.error(`[gateway] Worker error:`, err));

console.error(`[gateway] Gateway ready.`);
```

---

## Phase 10: Default Synonym Map (`vocab/default-synonyms.yaml`)

```yaml
# Default vocabulary synonyms for canonicalization
# Format: shorthand → canonical form

# Media
pics: photos
pic: photo
vids: videos
vid: video
img: image
imgs: images

# Actions
show: display
find: search
get: retrieve
grab: retrieve
look: search
check: inspect
rm: remove
del: delete
mv: move
cp: copy

# Common shortcuts
docs: documents
doc: document
dir: directory
dirs: directories
info: information
config: configuration
configs: configurations
app: application
apps: applications
repo: repository
repos: repositories
msg: message
msgs: messages

# Time
rn: now
tmrw: tomorrow
yday: yesterday
```

---

## Phase 11: `package.json` and `tsconfig.json`

### `package.json`
```json
{
  "name": "newos-gateway",
  "version": "1.0.0",
  "type": "module",
  "scripts": {
    "start": "bun run index.ts",
    "asrd": "bun run asrd.ts",
    "test": "bun test",
    "setup": "bash setup.sh"
  },
  "dependencies": {
    "yaml": "^2.3.0",
    "zod": "^3.24.0"
  },
  "devDependencies": {
    "bun-types": "latest"
  },
  "optionalDependencies": {
    "@parcel/watcher": "^2.4.0"
  }
}
```

### `tsconfig.json`
```json
{
  "compilerOptions": {
    "target": "ESNext",
    "module": "ESNext",
    "moduleResolution": "bundler",
    "types": ["bun-types"],
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "forceConsistentCasingInFileNames": true,
    "resolveJsonModule": true,
    "declaration": true,
    "outDir": "./dist"
  },
  "include": ["*.ts"],
  "exclude": ["node_modules", "dist"]
}
```

---

## Phase 12: `launchd` Plists

### Gateway: `~/Library/LaunchAgents/com.newos.gateway.plist`
```xml
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN"
  "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>com.newos.gateway</string>
  <key>ProgramArguments</key>
  <array>
    <string>/Users/sofianedelloue/.bun/bin/bun</string>
    <string>run</string>
    <string>/Users/sofianedelloue/newOS/Core/gateway/index.ts</string>
  </array>
  <key>KeepAlive</key>
  <true/>
  <key>RunAtLoad</key>
  <true/>
  <key>StandardOutPath</key>
  <string>/Users/sofianedelloue/.newos/logs/gateway.out.log</string>
  <key>StandardErrorPath</key>
  <string>/Users/sofianedelloue/.newos/logs/gateway.err.log</string>
  <key>EnvironmentVariables</key>
  <dict>
    <key>NEWOS_ROOT</key>
    <string>/Users/sofianedelloue/newOS</string>
    <key>HOME</key>
    <string>/Users/sofianedelloue</string>
  </dict>
</dict>
</plist>
```

### ASR Daemon: `~/Library/LaunchAgents/com.newos.asrd.plist`
```xml
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN"
  "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>com.newos.asrd</string>
  <key>ProgramArguments</key>
  <array>
    <string>/Users/sofianedelloue/.bun/bin/bun</string>
    <string>run</string>
    <string>/Users/sofianedelloue/newOS/Core/gateway/asrd.ts</string>
  </array>
  <key>KeepAlive</key>
  <true/>
  <key>StandardOutPath</key>
  <string>/Users/sofianedelloue/.newos/logs/asrd.out.log</string>
  <key>StandardErrorPath</key>
  <string>/Users/sofianedelloue/.newos/logs/asrd.err.log</string>
  <key>EnvironmentVariables</key>
  <dict>
    <key>HOME</key>
    <string>/Users/sofianedelloue</string>
  </dict>
</dict>
</plist>
```

---

## Phase 13: Bootstrap Script (`setup.sh`)

```bash
#!/bin/bash
set -euo pipefail

echo "=== newOS Gateway Setup ==="

# Queue directories
echo "Creating queue directories..."
mkdir -p ~/.newos/queue/ready
mkdir -p ~/.newos/queue/running
mkdir -p ~/.newos/queue/done
mkdir -p ~/.newos/queue/dead

# Runtime directories
mkdir -p ~/.newos/run
mkdir -p ~/.newos/logs

# Install dependencies
echo "Installing dependencies..."
cd ~/newOS/Core/gateway
bun install

# Copy interface skills to Controls
echo "Copying interface skills..."
SKILLS_DIR=~/newOS/Controls/skills

for skill in queue-worker text-ingest voice-ingest ui-bridge; do
  DEST="$SKILLS_DIR/$skill"
  mkdir -p "$DEST"
  if [ ! -f "$DEST/SKILL.md" ]; then
    echo "  Copying $skill/SKILL.md from drafts..."
    # Skills will be created by the main build process
  fi
done

# Type check
echo "Running type check..."
cd ~/newOS/Core/gateway
bunx tsc --noEmit || echo "Type check warnings (non-blocking)"

# Run tests
echo "Running tests..."
bun test || echo "Some tests may fail on first run"

echo ""
echo "=== Setup Complete ==="
echo "Start gateway:  bun run ~/newOS/Core/gateway/index.ts"
echo "Start asrd:     bun run ~/newOS/Core/gateway/asrd.ts"
echo "Queue status:   curl http://localhost:3210/queue/status"
echo "Health check:   curl http://localhost:3210/health"
```

---

## Phase 14: Validation Tests (`validate.test.ts`)

```typescript
import { describe, test, expect, beforeAll, afterAll } from "bun:test";
import { randomUUID } from "crypto";
import { mkdirSync, existsSync, rmSync, writeFileSync, readFileSync } from "fs";
import {
  JobEnvelopeSchema,
  TextPromptSchema,
  ASREventSchema,
  UIPatchSchema,
  UIEventSchema,
  CanonicalizeResultSchema,
  WebhookMessageSchema,
  TriggerDefSchema,
} from "./schemas";
import { canonicalize } from "./canonicalize";
import { enqueue, claim, complete, fail, reclaimStale, ensureQueueDirs, listJobs } from "./queue";

// === Schema Tests ===
describe("Schemas", () => {
  test("JobEnvelope validates correctly", () => {
    const valid = {
      id: randomUUID(),
      source: "TEXT_PROMPT",
      intent: "show recent photos",
      context: { domain: "media", goal: "browse", project: "photos", space: "default" },
      timestamp: Date.now(),
      retry_count: 0,
    };
    expect(() => JobEnvelopeSchema.parse(valid)).not.toThrow();
  });

  test("JobEnvelope rejects empty intent", () => {
    const invalid = {
      id: randomUUID(),
      source: "TEXT_PROMPT",
      intent: "",
      context: { domain: "x", goal: "x", project: "x", space: "x" },
      timestamp: Date.now(),
    };
    expect(() => JobEnvelopeSchema.parse(invalid)).toThrow();
  });

  test("TextPrompt validates correctly", () => {
    const valid = { type: "TEXT_PROMPT", text: "hello" };
    expect(() => TextPromptSchema.parse(valid)).not.toThrow();
  });

  test("ASR partial event validates", () => {
    const event = { type: "partial", text: "Show me", stability: 0.7 };
    expect(() => ASREventSchema.parse(event)).not.toThrow();
  });

  test("ASR final event validates", () => {
    const event = { type: "final", text: "Show me my photos", language: "en", confidence: 0.95 };
    expect(() => ASREventSchema.parse(event)).not.toThrow();
  });

  test("UIPatch validates correctly", () => {
    const patch = {
      type: "UI_PATCH",
      surface_id: "voice-listen-001",
      patch: [{ op: "replace", path: "/props/transcript", value: "hello" }],
      interactive: false,
    };
    expect(() => UIPatchSchema.parse(patch)).not.toThrow();
  });

  test("UIEvent validates correctly", () => {
    const event = {
      type: "UI_EVENT",
      surface_id: "confirm-001",
      action: "APPROVE_COMMIT",
    };
    expect(() => UIEventSchema.parse(event)).not.toThrow();
  });

  test("TriggerDef validates correctly", () => {
    const trigger = {
      id: "photo-import",
      kind: "trigger",
      name: "Photo Import",
      source: "fswatch",
      match: "~/Pictures/**/*.jpg",
    };
    expect(() => TriggerDefSchema.parse(trigger)).not.toThrow();
  });
});

// === Canonicalize Tests ===
describe("Canonicalize", () => {
  test("normalizes 'show pics' to 'display photos'", () => {
    const result = canonicalize("show pics");
    expect(result.canonical).toContain("display");
    expect(result.canonical).toContain("photos");
    expect(result.raw).toBe("show pics");
  });

  test("normalizes to lowercase", () => {
    const result = canonicalize("SHOW ME Photos");
    expect(result.canonical).toBe(result.canonical.toLowerCase());
  });

  test("preserves raw input", () => {
    const result = canonicalize("  Hello World  ");
    expect(result.raw).toBe("  Hello World  ");
    expect(result.canonical).not.toContain("  ");
  });

  test("handles empty string", () => {
    const result = canonicalize("");
    expect(result.canonical).toBe("");
  });
});

// === Queue Tests ===
describe("Queue State Machine", () => {
  const testQueueRoot = `${process.env.HOME}/.newos/queue`;

  beforeAll(() => {
    ensureQueueDirs();
  });

  test("enqueue creates file in ready/", async () => {
    const envelope = {
      id: randomUUID(),
      source: "TEXT_PROMPT" as const,
      intent: "test job",
      context: { domain: "test", goal: "test", project: "test", space: "test" },
      timestamp: Date.now(),
      retry_count: 0,
    };
    await enqueue(envelope);
    const path = `${testQueueRoot}/ready/${envelope.id}.json`;
    expect(existsSync(path)).toBe(true);
    // Cleanup
    rmSync(path);
  });

  test("claim moves job from ready/ to running/", async () => {
    const envelope = {
      id: randomUUID(),
      source: "TEXT_PROMPT" as const,
      intent: "claim test",
      context: { domain: "test", goal: "test", project: "test", space: "test" },
      timestamp: Date.now(),
      retry_count: 0,
    };
    await enqueue(envelope);

    const claimed = await claim();
    expect(claimed).not.toBeNull();
    expect(claimed!.id).toBe(envelope.id);
    expect(existsSync(`${testQueueRoot}/ready/${envelope.id}.json`)).toBe(false);
    expect(existsSync(`${testQueueRoot}/running/${envelope.id}.json`)).toBe(true);

    // Cleanup
    rmSync(`${testQueueRoot}/running/${envelope.id}.json`);
  });

  test("complete moves job from running/ to done/", async () => {
    const envelope = {
      id: randomUUID(),
      source: "TEXT_PROMPT" as const,
      intent: "complete test",
      context: { domain: "test", goal: "test", project: "test", space: "test" },
      timestamp: Date.now(),
      retry_count: 0,
    };
    await enqueue(envelope);
    await claim();
    await complete(envelope.id);

    expect(existsSync(`${testQueueRoot}/done/${envelope.id}.json`)).toBe(true);
    // Cleanup
    rmSync(`${testQueueRoot}/done/${envelope.id}.json`);
  });

  test("fail retries job (retry_count < 3)", async () => {
    const envelope = {
      id: randomUUID(),
      source: "TEXT_PROMPT" as const,
      intent: "fail test",
      context: { domain: "test", goal: "test", project: "test", space: "test" },
      timestamp: Date.now(),
      retry_count: 0,
    };
    await enqueue(envelope);
    await claim();
    await fail(envelope.id, "test error");

    expect(existsSync(`${testQueueRoot}/ready/${envelope.id}.json`)).toBe(true);
    const retried = JSON.parse(readFileSync(`${testQueueRoot}/ready/${envelope.id}.json`, "utf-8"));
    expect(retried.retry_count).toBe(1);
    // Cleanup
    rmSync(`${testQueueRoot}/ready/${envelope.id}.json`);
  });

  test("fail dead-letters after 3 retries", async () => {
    const envelope = {
      id: randomUUID(),
      source: "TEXT_PROMPT" as const,
      intent: "dead letter test",
      context: { domain: "test", goal: "test", project: "test", space: "test" },
      timestamp: Date.now(),
      retry_count: 3,
    };
    await enqueue(envelope);
    await claim();
    await fail(envelope.id, "final failure");

    expect(existsSync(`${testQueueRoot}/dead/${envelope.id}.json`)).toBe(true);
    // Cleanup
    rmSync(`${testQueueRoot}/dead/${envelope.id}.json`);
  });
});

// === Integration Test ===
describe("End-to-End", () => {
  test("text prompt → canonicalize → enqueue → claim → complete", async () => {
    ensureQueueDirs();
    const raw = "show me my pics";
    const canon = canonicalize(raw);

    const envelope = {
      id: randomUUID(),
      source: "TEXT_PROMPT" as const,
      intent: canon.canonical,
      context: { domain: "media", goal: "browse", project: "gallery", space: "default" },
      timestamp: Date.now(),
      retry_count: 0,
      raw_input: canon.raw,
    };

    await enqueue(envelope);
    const claimed = await claim();
    expect(claimed).not.toBeNull();
    expect(claimed!.intent).toContain("photos"); // "pics" → "photos"
    await complete(claimed!.id);

    const done = await listJobs("done");
    expect(done).toContain(`${envelope.id}.json`);
    // Cleanup
    rmSync(`${process.env.HOME}/.newos/queue/done/${envelope.id}.json`);
  });
});
```

---

## Phase 15: Interface Skills → Controls

Copy these skill SKILL.md files into `~/newOS/Controls/skills/`:

### `~/newOS/Controls/skills/queue-worker/SKILL.md`
Read the content from `_artifacts/skills/queue-worker/SKILL.md` in the workspace at `/Users/sofianedelloue/Desktop/Workspaces/newos-computer/_artifacts/skills/queue-worker/SKILL.md` and copy it verbatim.

### `~/newOS/Controls/skills/text-ingest/SKILL.md`
Read from `/Users/sofianedelloue/Desktop/Workspaces/newos-computer/_artifacts/skills/text-ingest/SKILL.md` and copy verbatim.

### `~/newOS/Controls/skills/voice-ingest/SKILL.md`
Read from `/Users/sofianedelloue/Desktop/Workspaces/newos-computer/_artifacts/skills/voice-ingest/SKILL.md` and copy verbatim.

### `~/newOS/Controls/skills/ui-bridge/SKILL.md`
Read from `/Users/sofianedelloue/Desktop/Workspaces/newos-computer/_artifacts/skills/ui-bridge/SKILL.md` and copy verbatim.

**For each skill**: If a `SKILL.md` already exists in the Controls directory, do NOT overwrite it. Only copy if missing.

---

## Phase 16: Verification

Run these checks **in order** and fix any failures before declaring done:

### 16.1 Install dependencies
```bash
cd ~/newOS/Core/gateway && bun install
```

### 16.2 Type check
```bash
cd ~/newOS/Core/gateway && bunx tsc --noEmit
```
Fix any TypeScript errors.

### 16.3 Run validation tests
```bash
cd ~/newOS/Core/gateway && bun test
```
All tests must pass.

### 16.4 Start gateway (smoke test)
```bash
cd ~/newOS/Core/gateway && timeout 5 bun run index.ts 2>&1 || true
```
Should print startup messages without crashes.

### 16.5 Start asrd (smoke test)
```bash
cd ~/newOS/Core/gateway && timeout 3 bun run asrd.ts 2>&1 || true
```
Should print startup messages and create `asr.sock`.

### 16.6 Queue operations test
```bash
# Verify queue directories exist
ls -la ~/.newos/queue/ready/
ls -la ~/.newos/queue/running/
ls -la ~/.newos/queue/done/
ls -la ~/.newos/queue/dead/
```

### 16.7 Health check (with gateway running)
```bash
curl -s http://localhost:3210/health
# Expected: { "status": "ok", ... }
```

### 16.8 WebSocket test
```bash
# Send a text prompt via WebSocket
echo '{"type":"TEXT_PROMPT","text":"show pics from last week"}' | websocat ws://localhost:3210/ws 2>/dev/null || echo "websocat not available — skip"
```

### 16.9 File count verification
Verify ALL of these files exist:
- `~/newOS/Core/gateway/package.json`
- `~/newOS/Core/gateway/tsconfig.json`
- `~/newOS/Core/gateway/index.ts`
- `~/newOS/Core/gateway/schemas.ts`
- `~/newOS/Core/gateway/canonicalize.ts`
- `~/newOS/Core/gateway/queue.ts`
- `~/newOS/Core/gateway/worker.ts`
- `~/newOS/Core/gateway/bridge.ts`
- `~/newOS/Core/gateway/asrd.ts`
- `~/newOS/Core/gateway/triggerd.ts`
- `~/newOS/Core/gateway/validate.test.ts`
- `~/newOS/Core/gateway/setup.sh`
- `~/newOS/Core/gateway/vocab/default-synonyms.yaml`
- `~/Library/LaunchAgents/com.newos.gateway.plist`
- `~/Library/LaunchAgents/com.newos.asrd.plist`
- `~/newOS/Controls/skills/queue-worker/SKILL.md`
- `~/newOS/Controls/skills/text-ingest/SKILL.md`
- `~/newOS/Controls/skills/voice-ingest/SKILL.md`
- `~/newOS/Controls/skills/ui-bridge/SKILL.md`

### 16.10 jj snapshot
```bash
cd ~/newOS && jj commit -m "Gateway: initial scaffold with queue, canonicalize, bridge, ASR stub, triggerd, tests"
```

---

## CRITICAL RULES

1. **Use Bun, not Node.** Use `Bun.spawn()`, `Bun.file()`, `Bun.write()`, `Bun.listen()`, `Bun.sleep()`, `bun:test`
2. **Zod** for ALL validation — every schema must be validated at module boundaries
3. **All paths in launchd plist** must use expanded `/Users/sofianedelloue/` (no `~`)
4. **Do NOT use `cd` commands** — always use absolute paths or `cwd` parameter
5. **The queue uses atomic `rename(2)`** — never copy+delete
6. **Run `bun install` after creating package.json** — then verify imports work
7. **Run `bun test` after creating all files** — fix ALL failures before stopping
8. **Skills must have YAML frontmatter** with at minimum `name` and `description`
9. **Copy existing draft skills** from workspace `_artifacts/skills/` when available — don't rewrite from scratch
10. **Commit with `jj`** after everything works
11. **No LLM calls in Gateway code** — all processing is deterministic
12. **`yaml` package** for parsing YAML synonym maps and trigger definitions

---

## Definition of Done

All 10 acceptance criteria from the PRD must pass:

1. ✅ **Text ingress**: A WebSocket message creates a `JobEnvelope` in `ready/` within 10ms
2. ✅ **Queue state machine**: Jobs transition `ready/ → running/ → done/` with atomic rename
3. ✅ **Dead letter**: Jobs failing 3× land in `dead/` with error metadata appended
4. ✅ **Reclaim**: `running/` files older than TTL are reclaimed to `ready/` on restart
5. ✅ **Bridge**: A2UI `UI_PATCH` from `ui.sock` arrives at the browser via WebSocket
6. ✅ **ASR integration**: `asrd` emits partial + final transcripts over `asr.sock`
7. ✅ **Canonicalization**: Synonym map normalizes "show pics" → "show recent photos"
8. ✅ **Trigger resolution**: `.trigger.yaml` files in Controls fire correctly
9. ✅ **`launchd` supervision**: Gateway and asrd plists configured with `KeepAlive`
10. ✅ **Inspectability**: `ls ~/.newos/queue/ready/` shows pending jobs
