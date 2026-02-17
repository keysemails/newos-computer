# Gateway & Queueing Module — Product Requirements Document

**Module:** Gateway & Queueing (The Single Entry Point)
**Author:** Newfoundation AI Research Lab — CTO & Lead Engineer
**Version:** 1.0
**Date:** 2026-02-16
**Build Order:** 3rd (after Controls + OpenCode Core)

---

## 1. Why Gateway Third

Controls provides artifacts to discover. OpenCode Core provides the reasoning engine. Gateway wires the **outside world** to that engine — it translates raw human inputs (voice, text, triggers, webhooks) into typed `JobEnvelope` objects and routes them through a filesystem queue.

Without the Gateway, there's no way to feed work into the system. But building it before Controls/Core would mean building a pipe with nothing on the other end.

---

## 2. Module Definition

The Gateway is the **single entry point** for all external input into newOS. It is **strictly non-agentic**: it does not reason, plan, or make decisions about intent beyond deterministic vocabulary normalization.

### Invariants
- **No LLM calls.** All processing is deterministic (regex, dictionary lookup, state machine).
- **No file writes** outside the queue spool and logs.
- **No interpretation** of intent beyond canonicalization.
- **All paths converge** to a single `JobEnvelope` → filesystem queue → OpenCode Core.

### What Gateway IS
- An ingress layer that normalizes inputs from 4 sources
- A filesystem queue state machine (`ready/` → `running/` → `done/` → `dead/`)
- A WebSocket ↔ Unix Socket bridge for the A2UI renderer
- A canonicalizer for vocabulary normalization

### What Gateway IS NOT
- An orchestrator or router (that's the Navigator inside Core)
- A database (the queue is a directory of JSON files)
- Something that "thinks" — it's a deterministic pipe

---

## 3. Architecture

```
                    ┌─────────────┐
                    │   User      │
                    │ Voice/Text  │
                    └──────┬──────┘
                           │
         ┌─────────────────┼─────────────────┐
         │                 │                 │
    ┌────▼────┐      ┌────▼────┐      ┌────▼────┐
    │  asrd   │      │ Text WS │      │triggerd │
    │ (ASR)   │      │ Ingress │      │(triggers│
    │         │      │         │      │+ hooks) │
    └────┬────┘      └────┬────┘      └────┬────┘
         │                │                 │
         └────────┬───────┘                 │
                  │                         │
           ┌──────▼───────┐                 │
           │ Canonicalizer │           ┌────▼────┐
           │ (deterministic│           │ trigger │
           │  pure fn)     │           │ resolve │
           └──────┬───────┘           └────┬────┘
                  │                         │
                  └────────┬───────────────┘
                           │
                    ┌──────▼──────┐
                    │  Filesystem │
                    │  Queue      │
                    │ ready/ →    │
                    │ running/ →  │
                    │ done/dead/  │
                    └──────┬──────┘
                           │
                    ┌──────▼──────┐
                    │  Worker     │
                    │ claims job  │
                    │ → OpenCode  │
                    │   Core      │
                    └──────┬──────┘
                           │
              ┌────────────┼────────────┐
              │            │            │
       ┌──────▼──┐  ┌─────▼──────┐  ┌──▼─────┐
       │ ui.sock │  │ Store      │  │ trace  │
       │ → A2UI  │  │ session-md │  │ .jsonl │
       └─────────┘  └────────────┘  └────────┘
```

---

## 4. Subcomponents

### 4.1 Omnilingual ASR Daemon (`asrd`)

**Technology:** `mlx-whisper` (Whisper large-v3 on Apple Silicon via MLX)

**Native Capability Leverage:**
- Whisper large-v3 achieves ~10× real-time on M2 Pro via MLX quantization — 10s of audio transcribes in ~1s
- Built-in VAD via `no_speech_prob` threshold. Add **Silero VAD** (~1MB model) as a gating layer to avoid wasting compute on silence
- Streaming partial transcripts emitted over `asr.sock` as JSONL
- Language detection from first ~2s of audio (no language selection UI needed)

**CTO Recommendation:** Start with `mlx-whisper` for the demo — battle-tested and fast. SeamlessM4T adds multilingual translation but is overkill for English-only MVP. Migrate when multilingual becomes a priority.

**Interface:**
- **Output:** JSONL events over `~/.newos/run/asr.sock`
  ```jsonl
  { "type": "partial", "text": "Show me my...", "stability": 0.7 }
  { "type": "final", "text": "Show me my recent photos and videos", "language": "en", "confidence": 0.95 }
  ```
- **Consumers:** Gateway main process (for `JobEnvelope`), A2UI via Gateway relay (for live transcript)

### 4.2 Text Prompt Ingress

**Technology:** WebSocket endpoint on Gateway's Bun HTTP server

Bun's built-in WebSocket server is zero-dependency and handles backpressure natively. Connection is persistent per browser tab; messages are plain JSON.

**Interface:**
- **Input:** `{ "type": "TEXT_PROMPT", "text": "...", "context": {...} }`
- **Output:** Creates `JobEnvelope` after canonicalization

**CTO Recommendation:** Canonicalization should still run on text prompts — users type shorthand ("show pics" → "show recent photos"). Make skippable via `raw: true` flag for programmatic clients.

### 4.3 Trigger Daemon (`triggerd`)

**Technology:** `@parcel/watcher` (C++ FSEvents) + `launchd` Calendar intervals

**Native Capability Leverage:**
- `@parcel/watcher` uses macOS FSEvents directly — kernel-level coalescing, rename detection, recursive watching, zero CPU when idle
- `launchd` Calendar intervals are strictly superior to `node-cron`:
  - Fires at correct time even if daemon was down (catch-up execution)
  - Survives daemon restarts automatically
  - Schedules in `.plist` are visible, diffable, trackable by `jj`

**Interface:**
- **Input:** `.trigger.md` / `.trigger.yaml` files in `~/newOS/Controls/triggers/`
- **Output:** `JobEnvelope` with `source: "TRIGGER"` enqueued to `ready/`

Uses the `trigger-resolve` skill (already defined in Controls module) to resolve trigger definitions.

### 4.4 Service Webhook Ingress

**Technology:** Bun HTTP server (same process as Text Prompt)

- Bun handles ~100K req/s on a single thread — more than sufficient
- HMAC signature verification before enqueuing (synchronous)
- Each webhook source configured via `~/newOS/Controls/triggers/` with `source: webhook`

**Interface:**
- **Input:** HTTP POST with JSON body + signature header
- **Output:** `JobEnvelope` with `source: "SERVICE"`

### 4.5 Canonicalizer

**Technology:** Pure deterministic function (no daemon, no LLM)

A ~1ms vocabulary normalization step using Space-local `vocab/` files:

- **Synonym map:** Flat YAML dictionaries — `pics → photos`, `vids → videos`, `show → display`
- **Location:** `~/newOS/Store/<domain>/<goal>/<project>/<space>/vocab/` for project-specific terms
- **Fuzzy matching:** Levenshtein distance ≤2 edits (v1.1, not MVP)

```typescript
interface CanonicalizeResult {
  canonical: string;         // Normalized intent text
  candidates?: string[];     // If ambiguous, alternative interpretations
  raw: string;              // Original input
}

function canonicalize(
  raw: string,
  spacePath: string
): CanonicalizeResult {
  const vocabPath = `${spacePath}/vocab/`;
  const synonyms = loadSynonyms(vocabPath);  // YAML flat map
  
  let text = raw.toLowerCase().trim();
  for (const [from, to] of Object.entries(synonyms)) {
    text = text.replaceAll(from, to);
  }
  
  return { canonical: text, raw };
}
```

**CTO Recommendation:** Keep it simple for v1 — a flat YAML synonym map with exact + lowercased matching. No embeddings, no LLM. The whole point is determinism and speed (~1ms).

### 4.6 Queue State Machine

**Technology:** Filesystem spool with atomic `rename(2)`

The queue is a set of directories within `~/.newos/queue/`. Job transitions use `rename(2)` which is **atomic on macOS APFS** — a file is either in `ready/` or `running/`, never in both.

```
~/.newos/queue/
├── ready/          # Jobs waiting to be claimed
│   └── <job_id>.json
├── running/        # Jobs currently being processed by Core
│   └── <job_id>.json
├── done/           # Successfully completed jobs
│   └── <job_id>.json
└── dead/           # Jobs that failed 3× (dead-letter)
    └── <job_id>.json
```

**Key properties:**
- **Inspectable:** `ls ~/.newos/queue/ready/` shows pending jobs. No database query needed.
- **Diffable:** `jj` tracks queue state over time.
- **Recoverable:** If worker crashes, `running/` files older than TTL (60s) are reclaimed to `ready/` on restart.
- **No external dependency:** No Redis, no RabbitMQ, no SQLite. Just a filesystem.

**State transitions:**

```
          enqueue
  ┌─────────────────────┐
  │                     ▼
  │              ┌─────────┐
  │              │  ready/  │
  │              └────┬────┘
  │                   │ atomic rename
  │              ┌────▼────┐
  │    timeout   │ running/ │
  │    reclaim ──┤         │
  │              └────┬────┘
  │              ┌────┴────┐
  │         ┌────▼────┐ ┌──▼───┐
  │         │  done/  │ │ fail │
  │         └─────────┘ └──┬───┘
  │                   retry < 3?
  │              ┌────┴────┐
  └──────────────┤  yes    │
                 └─────────┘
                 retry ≥ 3 → dead/
```

**CTO Recommendation:** The filesystem queue is one of newOS's best architectural decisions. **Never upgrade to Redis or SQLite.** The inspectability of `ls ready/` is a debugging superpower. If throughput becomes an issue (unlikely for single-user), batch multiple jobs per file rather than adding a database.

---

## 5. WebSocket ↔ Unix Socket Bridge (A2UI)

The browser cannot connect to Unix Domain Sockets directly. The Gateway bridges the gap:

```typescript
import { serve } from "bun";
import { connect } from "net";

const uiSocket = connect("~/.newos/run/ui.sock");

serve({
  port: 3210,
  fetch(req, server) {
    if (server.upgrade(req)) return;
    // Serve static React app (A2UI)
    return new Response(Bun.file("./dist/index.html"));
  },
  websocket: {
    message(ws, message) {
      // Browser → Unix Socket (UI_EVENT)
      uiSocket.write(message + "\n");
    },
    open(ws) {
      // Unix Socket → Browser (UI_PATCH)
      uiSocket.on("data", (data) => {
        ws.send(data);
      });
    }
  }
});
```

**Performance:**
- Bun WebSocket: ~1M messages/sec throughput
- Unix socket latency: ~0.05ms per message (vs ~0.5ms for localhost TCP)
- Total bridge latency: ~0.1ms (imperceptible)

### WebSocket Reconnection

- Browser disconnects on tab close, sleep, network change
- On reconnect, replay current surface state (don't require session restart)
- Gateway holds UI_PATCH queue during disconnect — flush on reconnect
- Approval requests held by Gateway and re-sent on reconnect (never dropped)

---

## 6. A2UI Renderer (Gateway Sub-Concern)

The A2UI renderer is architecturally part of the Gateway — it receives `UI_PATCH` messages from the Committer via the WebSocket bridge and renders React surfaces. It is a **dumb terminal**.

### 6.1 Surface Model

Each surface is an independent UI region identified by `surface_id`:

```typescript
interface SurfaceState {
  surface_id: string;
  component_type: string;       // e.g., "media-gallery", "voice-listen"
  props: Record<string, any>;
  interactive: boolean;         // If true, Committer blocks until UI_EVENT
  created_at: number;
  updated_at: number;
}
```

### 6.2 React Component Registry

```typescript
const ComponentRegistry: Record<string, React.LazyComponent> = {
  'voice-listen': lazy(() => import('./components/VoiceListen')),
  'media-gallery': lazy(() => import('./components/MediaGallery')),
  'ui-confirm': lazy(() => import('./components/UIConfirm')),
  'ui-clarify-form': lazy(() => import('./components/UIClarifyForm')),
  'diff-viewer': lazy(() => import('./components/DiffViewer')),
  'timeline': lazy(() => import('./components/Timeline')),
};

function SurfaceRenderer({ surface }: { surface: SurfaceState }) {
  const Component = ComponentRegistry[surface.component_type];
  if (!Component) return <UnknownComponent type={surface.component_type} />;
  return (
    <Suspense fallback={<SurfaceLoading />}>
      <Component {...surface.props} surfaceId={surface.surface_id} />
    </Suspense>
  );
}
```

### 6.3 Rendering Pipeline

1. Receive `UI_PATCH` via WebSocket (bridged from `ui.sock`)
2. Validate patch against RFC 6902 schema
3. Apply patch using `fast-json-patch` (3KB gzipped, zero dependencies)
4. React re-render triggered by state change
5. Component resolution: `component_type` → React component from catalogue

### 6.4 `test` Operation for Race Safety

Use RFC 6902 `test` operations to prevent out-of-order patch conflicts:

```json
[
  { "op": "test", "path": "/surfaces/voice-listen/props/status", "value": "listening" },
  { "op": "replace", "path": "/surfaces/voice-listen/props/status", "value": "processing" }
]
```

If `test` fails → reject patch, notify Gateway to re-send with current state.

### 6.5 Surface Lifecycle

- Max **20 active surfaces** — LRU eviction with `destroy` op for oldest
- Gateway sends `remove` patch when surface is no longer relevant
- On browser refresh, all surfaces re-created from server-held state

### 6.6 Accessibility (Non-Negotiable)

A2UI components **must** be keyboard-navigable and screen-reader compatible:
- Semantic HTML (`<button>`, `<form>`, `<dialog>`) — not `<div onClick>`
- Proper ARIA labels on all interactive elements
- Focus management for approval dialogs

> [!IMPORTANT]
> Accessibility is non-negotiable for a system that accepts voice input. The voice-first UX and keyboard accessibility are complementary, not separate concerns.

---

## 7. Voice Interface Integration

### 7.1 Listening Indicator

When user activates voice input:
1. Gateway sends `UI_PATCH` to create/update `voice-listen` surface with `status: "listening"`
2. CSS pulsing glow animation — no JS computation
3. ASR partials arrive as rapid `replace` ops on transcript field

**Latency budget:** Listening indicator must appear **within 100ms** of hotkey press. Requires:
- `uird` already running (no cold start)
- `UI_PATCH` for "listening" is pre-composed (no computation)
- WebSocket already connected (persistent connection)

### 7.2 Live Transcript

ASR partials stream at ~10-20 updates/s during speech:

```json
{
  "type": "UI_PATCH",
  "surface_id": "voice-listen-001",
  "patch": [
    { "op": "replace", "path": "/props/transcript", "value": "Show me my recent..." },
    { "op": "replace", "path": "/props/stability", "value": 0.7 }
  ],
  "interactive": false
}
```

`voice-listen` component renders transcript with stability-based opacity (low stability = dimmer text).

### 7.3 Confirmation Chips (Ambiguous Intent)

After canonicalization, if candidates > 1:

```json
{
  "type": "UI_PATCH",
  "surface_id": "voice-listen-001",
  "patch": [
    { "op": "replace", "path": "/props/status", "value": "confirming" },
    { "op": "add", "path": "/props/candidates", "value": [
      { "text": "Show recent photos and videos", "confidence": 0.95 },
      { "text": "Show recent photos only", "confidence": 0.72 }
    ]}
  ],
  "interactive": true
}
```

User clicks chip → `UI_EVENT` → Gateway creates `JobEnvelope` with selected intent.

### 7.4 TTS Playback (Phase 2)

- Committer includes `tts_text` in final `UI_PATCH`
- `voice-listen` component receives pre-synthesized audio URL + Web Audio API playback
- TTS is non-blocking — visual response renders immediately
- **Not in MVP demo** — display text responses only

---

## 8. Native Technology Leverage

| Technology | Specific Use | Why This Choice |
|---|---|---|
| **Bun runtime** | Gateway process, HTTP server, WebSocket server, queue worker | Zero-dep WebSocket + HTTP in a single process. ~100K req/s. Sub-ms startup. |
| **Bun WebSocket** | Text prompt ingress, A2UI bridge | Built-in backpressure via `drain` event. 16MB default buffer. |
| **`@parcel/watcher`** | Trigger daemon (watch `Controls/triggers/`), queue reclaim | Kernel-level C++ FSEvents. No polling. Rename detection. |
| **`launchd`** | Supervise `asrd`, gateway process, `triggerd` | PID 1 on macOS. ~50ms restart. Calendar intervals. Socket activation. |
| **`launchd` Socket Activation** | `asr.sock`, `ui.sock` | Socket exists before daemon starts. `launchd` buffers connections during restart. Zero dropped messages. |
| **`rename(2)`** | Queue state transitions (`ready/` → `running/`) | Atomic on APFS. File is in exactly one state at all times. |
| **`mlx-whisper`** | ASR inference | Apple Silicon MLX backend. ~10× real-time. Battle-tested. |
| **Silero VAD** | Gate ASR to avoid wasting compute on silence | ~1MB model. CPU-only. <10ms inference per 30ms audio chunk. |
| **Zod** | Validate `JobEnvelope` at ingress boundary | Type-safe guarantee before anything enters the queue. |
| **`jj`** | Track queue state history | `jj log --path .newos/queue/` shows complete job history. |

---

## 9. `launchd` Configuration

### 9.1 Gateway Main Process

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
    <string>/opt/homebrew/bin/bun</string>
    <string>run</string>
    <string>~/newOS/Core/gateway/index.ts</string>
  </array>
  <key>KeepAlive</key>
  <true/>
  <key>RunAtLoad</key>
  <true/>
  <key>Sockets</key>
  <dict>
    <key>GatewaySocket</key>
    <dict>
      <key>SockPathName</key>
      <string>~/.newos/run/gateway.sock</string>
    </dict>
    <key>UISocket</key>
    <dict>
      <key>SockPathName</key>
      <string>~/.newos/run/ui.sock</string>
    </dict>
  </dict>
  <key>StandardOutPath</key>
  <string>~/.newos/logs/gateway.out.log</string>
  <key>StandardErrorPath</key>
  <string>~/.newos/logs/gateway.err.log</string>
  <key>EnvironmentVariables</key>
  <dict>
    <key>NEWOS_HOME</key>
    <string>~/newOS</string>
  </dict>
</dict>
</plist>
```

### 9.2 ASR Daemon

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
    <string>/opt/homebrew/bin/bun</string>
    <string>run</string>
    <string>~/newOS/Core/gateway/asrd.ts</string>
  </array>
  <key>KeepAlive</key>
  <true/>
  <key>Sockets</key>
  <dict>
    <key>ASRSocket</key>
    <dict>
      <key>SockPathName</key>
      <string>~/.newos/run/asr.sock</string>
    </dict>
  </dict>
  <key>StandardOutPath</key>
  <string>~/.newos/logs/asrd.out.log</string>
  <key>StandardErrorPath</key>
  <string>~/.newos/logs/asrd.err.log</string>
</dict>
</plist>
```

**Socket activation detail:** `launchd` creates `asr.sock` and `ui.sock` before the daemons start. The daemon inherits the file descriptor via `launch_activate_socket()` or the `LAUNCH_DAEMON_SOCKET_NAME` environment variable. This means:
1. Clients connect immediately — no "waiting for daemon" race
2. `launchd` buffers connections during daemon restart
3. Socket survives crashes — zero dropped messages

---

## 10. Interfaces with Other Modules

| Interface | Direction | Channel | Mechanism |
|---|---|---|---|
| **Gateway → Core** | Outbound | `~/.newos/run/gateway.sock` | JSONL `JobEnvelope` + `CapabilityCard[]` |
| **Core → Gateway → A2UI** | Relay | `ui.sock` → WebSocket bridge → browser | JSONL `UI_PATCH` |
| **A2UI → Gateway → Core** | Relay | Browser → WebSocket → `ui.sock` | JSONL `UI_EVENT` |
| **Gateway → Controls** | Read | `trigger-resolve` skill (MCP) | Resolves trigger definitions |
| **ASR → Gateway** | Inbound | `~/.newos/run/asr.sock` | JSONL partial/final transcripts |
| **Gateway → Store** | Write | Filesystem append | Queue state changes logged to trace |

---

## 11. `JobEnvelope` Contract

```typescript
import { z } from "zod";

export const JobEnvelopeSchema = z.object({
  id: z.string().uuid(),
  source: z.enum(["OMNILINGUAL_ASR", "TEXT_PROMPT", "TRIGGER", "SERVICE"]),
  intent: z.string().describe("The canonicalized request"),
  context: z.object({
    domain: z.string(),       // e.g., '04_engineering'
    goal: z.string(),
    project: z.string(),
    space: z.string(),        // pwd context
  }),
  timestamp: z.number(),
  retry_count: z.number().default(0),
  raw_input: z.string().optional().describe("Pre-canonicalization text"),
});

export type JobEnvelope = z.infer<typeof JobEnvelopeSchema>;
```

---

## 12. Initial A2UI Components (Demo Target)

| Component | Type Key | Props | Interactive |
|-----------|----------|-------|-------------|
| Voice Listen | `voice-listen` | `status`, `transcript`, `stability`, `candidates` | Yes (confirmation) |
| UI Confirm | `ui-confirm` | `title`, `description`, `steps`, `approve_label`, `reject_label` | Yes (approve/reject) |
| Clarify Form | `ui-clarify-form` | `fields[]` (label, type, required, options) | Yes (form submit) |
| Media Gallery | `media-gallery` | `items[]` (path, type, thumbnail, metadata), `layout` | No (display only) |
| Diff Viewer | `diff-viewer` | `before`, `after`, `language`, `filepath` | No |
| Timeline | `timeline` | `events[]` (timestamp, type, description) | No |

### A2UI Performance Budget

| Operation | Target |
|-----------|--------|
| Hotkey → listening indicator | ≤100ms |
| ASR partial → display | ≤50ms |
| Gallery render (20 items) | ≤200ms |
| Approval surface display | ≤150ms |
| User click → Gateway receipt | ≤50ms |

---

## 13. Risk Register

| Risk | Likelihood | Impact | Mitigation |
|------|------------|--------|------------|
| ASR model too large for target hardware | Medium | High | Start with Whisper-medium (769M); upgrade to large-v3 after benchmarking |
| Socket buffer overflow under load | Low | Medium | Bun WebSocket 16MB buffer; add backpressure via `drain` event |
| Queue file accumulation (no cleanup) | Medium | Low | Cron trigger moves `done/` older than 7 days to `archive/` |
| `launchd` plist misconfiguration | High (first time) | Medium | Validate with `plutil -lint` in CI; provide `newos doctor` command |
| WebSocket disconnect during approval | Low | High | Gateway holds approval request; re-sends `UI_PATCH` on reconnect |
| JSON patch race conditions | Medium | Medium | Use `test` operations; sequence numbers on patches |
| Browser memory leak (surface accumulation) | Medium | Low | Max 20 surfaces; LRU eviction |
| Slow React re-renders (large galleries) | Medium | Medium | Virtualize with `react-window`; cap thumbnails at 50 |

---

## 14. Testing Strategy

- **Unit:** Canonicalizer (pure function — property-based testing with `fast-check`)
- **Integration:** Enqueue a `JobEnvelope`, verify it appears in `ready/`, claim it, verify in `running/`
- **E2E:** WebSocket text prompt → verify `UI_PATCH` arrives on `ui.sock`
- **Load:** 100 concurrent `JobEnvelopes` → zero lost jobs, zero duplicate claims
- **Voice:** Record test audio → feed to `asrd` → verify `final` transcript → verify `JobEnvelope` created

---

## 15. Acceptance Criteria

1. **Text ingress:** A WebSocket message creates a `JobEnvelope` in `ready/` within 10ms
2. **Queue state machine:** Jobs transition `ready/ → running/ → done/` with atomic rename
3. **Dead letter:** Jobs failing 3× land in `dead/` with error metadata appended
4. **Reclaim:** `running/` files older than TTL are reclaimed to `ready/` on restart
5. **Bridge:** A2UI `UI_PATCH` from `ui.sock` arrives at the browser via WebSocket within 1ms
6. **ASR integration:** `asrd` emits partial + final transcripts over `asr.sock`
7. **Canonicalization:** Synonym map normalizes "show pics" → "show recent photos"
8. **Trigger resolution:** `.trigger.yaml` files in Controls fire correctly via `launchd` Calendar intervals
9. **`launchd` supervision:** All daemons restart within 50ms of crash
10. **Inspectability:** `ls ~/.newos/queue/ready/` shows pending jobs; `jj log` shows history
