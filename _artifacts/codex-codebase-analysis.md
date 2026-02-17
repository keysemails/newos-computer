# newOS Comprehensive Codebase Analysis

## 1. Executive Summary
newOS is a local-first, macOS-native agentic operating environment that aims to run a strict unidirectional pipeline over filesystem state, Unix sockets, and launchd supervision rather than cloud orchestration or persistent databases (`_artifacts/blueprint-extracted.txt:11`, `_artifacts/blueprint-extracted.txt:21`, `_artifacts/blueprint-extracted.txt:64`). The repository contains a substantial working prototype of that idea: Gateway ingestion, queueing, kernel planning/execution, UI event streaming, controls indexing, and store persistence are all present and can run end-to-end in text mode. However, the system is not fully production-ready: there is schema drift across modules, duplicated/stale MCP code paths, incomplete/stubbed UI/store interactions, missing daemon supervision artifacts, type-check failures, and high-severity security gaps (hardcoded OAuth secrets and permissive defaults) (`newOS/Core/schemas/job-envelope.ts:10`, `newOS/Core/opencode-kernel/schemas.ts:45`, `newOS/Core/controls-mcp/tools/controls-promote.ts:108`, `newOS/Core/a2ui/src/App.tsx:362`, `newOS/Core/gateway/index.ts:72`, `newOS/Core/opencode-kernel/adapter.ts:298`).

## 2. Architecture Overview

### 2.1 Intended modular architecture (Core / Controls / Store)
The blueprint defines:
- **Core** as runtime substrate and orchestration (Gateway, kernel, UI/ASR sockets) (`_artifacts/blueprint-extracted.txt:32`, `_artifacts/blueprint-extracted.txt:34`, `_artifacts/blueprint-extracted.txt:37`).
- **Controls** as capability graph (agents, skills, models, tools, workflows, triggers, UI cards) (`_artifacts/blueprint-extracted.txt:39`, `_artifacts/blueprint-extracted.txt:45`, `_artifacts/blueprint-extracted.txt:51`).
- **Store** as canonical execution memory and traces (`_artifacts/blueprint-extracted.txt:52`, `_artifacts/blueprint-extracted.txt:55`).

### 2.2 Current implemented architecture
- **Gateway** receives browser WS prompts and webhooks, canonicalizes, enqueues jobs, runs a queue worker, and relays UI socket events to browsers (`newOS/Core/gateway/index.ts:65`, `newOS/Core/gateway/index.ts:104`, `newOS/Core/gateway/index.ts:123`, `newOS/Core/gateway/worker.ts:27`, `newOS/Core/gateway/ws-bridge.ts:16`).
- **opencode-kernel** listens on `gateway.sock`, runs navigator/planner/meta-planner/committer/synthesizer, writes traces, and emits `PIPELINE_EVENT` to `ui.sock` (`newOS/Core/opencode-kernel/harness.ts:12`, `newOS/Core/opencode-kernel/harness.ts:35`, `newOS/Core/opencode-kernel/harness.ts:107`, `newOS/Core/opencode-kernel/harness.ts:114`, `newOS/Core/opencode-kernel/harness.ts:128`).
- **controls-mcp** indexes `Controls/` into in-memory SQLite and exposes MCP tools (`newOS/Core/controls-mcp/indexer.ts:57`, `newOS/Core/controls-mcp/indexer.ts:64`, `newOS/Core/controls-mcp/server.ts:28`, `newOS/Core/controls-mcp/server.ts:54`, `newOS/Core/controls-mcp/server.ts:99`).
- **a2ui** connects to Gateway `/ws`, handles `PIPELINE_EVENT` and `UI_PATCH`, renders response surfaces, and drives voice capture via browser audio + ASR websocket (`newOS/Core/a2ui/src/App.tsx:267`, `newOS/Core/a2ui/src/App.tsx:274`, `newOS/Core/a2ui/src/App.tsx:280`, `newOS/Core/a2ui/src/App.tsx:82`, `newOS/Core/a2ui/src/App.tsx:229`).
- **Store runtime** persists stream spaces, session traces, and metadata (`newOS/Core/store/session-path.ts:15`, `newOS/Core/store/session-path.ts:84`, `newOS/Core/store/session-writer.ts:15`, `newOS/Core/store/trace-writer.ts:30`).
- **Gardener** scans Store traces, updates RLM scores, identifies candidates, and has staging/promote primitives (`newOS/Core/gardener/scanner.ts:33`, `newOS/Core/gardener/rlm.ts:22`, `newOS/Core/gardener/candidates.ts:9`, `newOS/Core/gardener/staging.ts:16`, `newOS/Core/gardener/promote.ts:8`).

### 2.3 Module interaction diagram
```mermaid
flowchart LR
  A[Voice/Text Input<br/>A2UI Browser] -->|TEXT_PROMPT / VOICE_PROMPT WS| B[Gateway]
  A -->|PCM audio WS :8765| ASR[asr_server.py]
  ASR -->|partial/final events| A
  B -->|enqueue JobEnvelope JSON| Q[~/.newos/queue/ready]
  Q -->|claim+dispatch| W[Gateway Worker]
  W -->|JSONL over gateway.sock| K[opencode-kernel harness]
  K -->|searchfs/tools over MCP| M[controls-mcp]
  M -->|indexes| C[Controls tree]
  K -->|append trace/session| S[Store]
  K -->|UI_PATCH + PIPELINE_EVENT ui.sock| U[Gateway UI Bridge]
  U -->|WS relay| A
  G[Gardener daemon] -->|scan traces + update scores| S
  G -->|promote artifacts| C
```

### 2.4 How key components interact
- **Gateway ↔ opencode-kernel**: Worker writes each claimed queue job as JSONL to `~/.newos/run/gateway.sock`; harness processes each line (`newOS/Core/gateway/worker.ts:18`, `newOS/Core/opencode-kernel/harness.ts:254`, `newOS/Core/opencode-kernel/harness.ts:264`).
- **opencode-kernel ↔ controls-mcp**: Model adapters call capability search and planning logic based on Controls index and MCP config (`newOS/Core/opencode-kernel/harness.ts:83`, `newOS/Core/opencode-kernel/opencode.json:65`, `newOS/Core/controls-mcp/server.ts:28`).
- **opencode-kernel ↔ a2ui**: Kernel emits `PIPELINE_EVENT`; Committer emits `UI_PATCH`; Gateway bridge relays to browser (`newOS/Core/opencode-kernel/harness.ts:35`, `newOS/Core/opencode-kernel/committer.ts:72`, `newOS/Core/gateway/ws-bridge.ts:32`, `newOS/Core/a2ui/src/App.tsx:280`).
- **opencode-kernel ↔ store**: Harness appends trace events per job and commits steps via jj through committer (`newOS/Core/opencode-kernel/harness.ts:53`, `newOS/Core/opencode-kernel/committer.ts:172`, `newOS/Core/opencode-kernel/committer.ts:181`).
- **Gardener ↔ Controls/Store**: Reads traces from Store and writes score/meta or promoted artifacts to Controls (`newOS/Core/gardener/scanner.ts:34`, `newOS/Core/gardener/rlm.ts:6`, `newOS/Core/gardener/promote.ts:14`).

## 3. Module-by-Module Audit

### 3.1 `newOS/Core/a2ui`
- **Purpose and responsibility**: Browser UI runtime, voice capture UX, event rendering, A2UI surface patch application (`newOS/Core/a2ui/src/App.tsx:164`, `newOS/Core/a2ui/src/surface-manager.ts:4`, `newOS/Core/a2ui/src/SurfaceRenderer.tsx:10`).
- **Implementation status**: **Partial**.
- **Key files and roles**:
  - `newOS/Core/a2ui/src/App.tsx`: UI state machine + WS integration + ASR client (`newOS/Core/a2ui/src/App.tsx:166`, `newOS/Core/a2ui/src/App.tsx:265`, `newOS/Core/a2ui/src/App.tsx:82`).
  - `newOS/Core/a2ui/src/ws-client.ts`: reconnecting WS transport (`newOS/Core/a2ui/src/ws-client.ts:7`).
  - `newOS/Core/a2ui/src/surface-manager.ts`: in-memory patchable surface store (`newOS/Core/a2ui/src/surface-manager.ts:8`).
  - `newOS/Core/a2ui/src/patch-engine.ts`: RFC6902 patch application (`newOS/Core/a2ui/src/patch-engine.ts:4`).
- **Dependencies**:
  - Internal: Gateway WebSocket and `UI_PATCH`/`PIPELINE_EVENT` contracts.
  - External: React/Vite/fast-json-patch/speech synthesis (`newOS/Core/a2ui/package.json:13`, `newOS/Core/a2ui/package.json:14`).
- **What works**:
  - Receives and renders pipeline phases (`newOS/Core/a2ui/src/App.tsx:287`, `newOS/Core/a2ui/src/App.tsx:315`).
  - Handles dynamic surfaces and UI event callbacks (`newOS/Core/a2ui/src/SurfaceRenderer.tsx:31`).
  - Voice capture and ASR websocket integration from browser (`newOS/Core/a2ui/src/App.tsx:83`, `newOS/Core/a2ui/src/App.tsx:114`).
- **Missing/broken**:
  - Space creation is TODO (no backend call) (`newOS/Core/a2ui/src/App.tsx:362`).
  - Time Machine uses demo data, not Store (`newOS/Core/a2ui/src/App.tsx:372`).

### 3.2 `newOS/Core/bin`
- **Purpose and responsibility**: Local CLI for listing, validation, store stats/search, gardener convenience commands (`newOS/Core/bin/newos:25`, `newOS/Core/bin/newos:39`, `newOS/Core/bin/newos:94`).
- **Implementation status**: **Partial**.
- **Key files and roles**:
  - `newOS/Core/bin/newos`: command dispatcher and filesystem walkers (`newOS/Core/bin/newos:215`).
  - `newOS/Core/bin/package.json`: minimal dependency surface (`newOS/Core/bin/package.json:5`).
- **Dependencies**:
  - Internal: `~/newOS/Controls`, `~/newOS/Store` layout assumptions (`newOS/Core/bin/newos:10`, `newOS/Core/bin/newos:11`, `newOS/Core/bin/newos:12`).
  - External: `gray-matter` for frontmatter validation (`newOS/Core/bin/newos:5`).
- **What works**:
  - `list`, `validate`, `trace`, `stats`, `timeline`, `search`, `storage`, `retention`, `gardener` commands exist (`newOS/Core/bin/newos:217`).
- **Missing/broken**:
  - Hard dependency on absolute `~/newOS` layout reduces portability (`newOS/Core/bin/newos:10`).
  - `validate` references `~/newOS/bin` which is outside this repo structure (`newOS/Core/bin/newos:50`).

### 3.3 `newOS/Core/controls-mcp`
- **Purpose and responsibility**: Index Controls artifacts into in-memory SQLite and expose search/management tools through MCP (`newOS/Core/controls-mcp/indexer.ts:57`, `newOS/Core/controls-mcp/server.ts:23`).
- **Implementation status**: **Partial with split code paths**.
- **Key files and roles**:
  - `newOS/Core/controls-mcp/indexer.ts`: watcher + SQLite FTS indexer (`newOS/Core/controls-mcp/indexer.ts:2`, `newOS/Core/controls-mcp/indexer.ts:76`).
  - `newOS/Core/controls-mcp/server.ts`: active MCP server tool registration (`newOS/Core/controls-mcp/server.ts:28`, `newOS/Core/controls-mcp/server.ts:54`, `newOS/Core/controls-mcp/server.ts:99`).
  - `newOS/Core/controls-mcp/tools/*.ts`: alternate handlers (currently stale/inconsistent with active server path).
- **Dependencies**:
  - Internal: `@newos/schemas`, Controls filesystem.
  - External: MCP SDK, `@parcel/watcher`, `bun:sqlite`, `gray-matter` (`newOS/Core/controls-mcp/package.json:10`, `newOS/Core/controls-mcp/package.json:11`).
- **What works**:
  - In-memory indexing of markdown/json cards and search ranking (`newOS/Core/controls-mcp/indexer.ts:210`, `newOS/Core/controls-mcp/indexer.ts:276`).
  - MCP stdio server with `searchfs`, `controls_promote`, `trigger_resolve`, `trace_index` registrations (`newOS/Core/controls-mcp/server.ts:28`, `newOS/Core/controls-mcp/server.ts:99`).
- **Missing/broken**:
  - `tools/controls-promote.ts` calls missing `indexer.indexFile` (`newOS/Core/controls-mcp/tools/controls-promote.ts:108`).
  - `tools/*.ts` import non-exported `Indexer` type (`newOS/Core/controls-mcp/tools/searchfs.ts:1`).
  - `query.ts` joins `capability_scores` table not created by bootstrap (`newOS/Core/controls-mcp/query.ts:103`, `newOS/Core/controls-mcp/indexer.ts:64`).
  - Active server path does not use `tools/*`, indicating dead/stale code branch.

### 3.4 `newOS/Core/gardener`
- **Purpose and responsibility**: Background learning loop: scan traces, update RLM, identify candidates, stage/promote artifacts (`newOS/Core/gardener/daemon.ts:17`, `newOS/Core/gardener/rlm.ts:22`, `newOS/Core/gardener/candidates.ts:9`).
- **Implementation status**: **Partial**.
- **Key files and roles**:
  - `newOS/Core/gardener/daemon.ts`: periodic loop (`newOS/Core/gardener/daemon.ts:31`, `newOS/Core/gardener/daemon.ts:33`).
  - `newOS/Core/gardener/scanner.ts`: trace parsing and valence extraction (`newOS/Core/gardener/scanner.ts:25`, `newOS/Core/gardener/scanner.ts:41`).
  - `newOS/Core/gardener/classifier.ts`: domain/goal/project classifier and index updates (`newOS/Core/gardener/classifier.ts:31`, `newOS/Core/gardener/classifier.ts:117`).
  - `newOS/Core/gardener/promote.ts`: move staged artifacts + jj commit/tag (`newOS/Core/gardener/promote.ts:16`, `newOS/Core/gardener/promote.ts:18`).
- **Dependencies**:
  - Internal: Store traces/schemas and Controls meta/staging.
  - External: filesystem + jj command.
- **What works**:
  - Scans traces and computes per-capability signals (`newOS/Core/gardener/scanner.ts:45`, `newOS/Core/gardener/scanner.ts:50`).
  - Maintains RLM scores with EMA (`newOS/Core/gardener/rlm.ts:18`, `newOS/Core/gardener/rlm.ts:27`).
- **Missing/broken**:
  - `classifier.ts` assumes top-level `Store/<space>/space.yaml`; active data is mostly `Store/Stream/<uuid>/space.yaml` so many spaces are skipped (`newOS/Core/gardener/classifier.ts:39`, `newOS/Store/Stream/760e0123-f9f2-4831-bd08-1b35e2f58700/space.yaml:1`).
  - Infinite `while (true)` daemon loop with no shutdown handling/backoff strategy (`newOS/Core/gardener/daemon.ts:33`).

### 3.5 `newOS/Core/gateway`
- **Purpose and responsibility**: ingress API/server, prompt canonicalization, queue orchestration, kernel process bootstrap, UI socket bridge (`newOS/Core/gateway/index.ts:60`, `newOS/Core/gateway/index.ts:104`, `newOS/Core/gateway/queue.ts:22`).
- **Implementation status**: **Partial**.
- **Key files and roles**:
  - `newOS/Core/gateway/index.ts`: primary Bun server and WebSocket path (`newOS/Core/gateway/index.ts:61`, `newOS/Core/gateway/index.ts:95`).
  - `newOS/Core/gateway/queue.ts` + `worker.ts`: queue state machine and dispatch (`newOS/Core/gateway/queue.ts:30`, `newOS/Core/gateway/worker.ts:27`).
  - `newOS/Core/gateway/ws-bridge.ts`: `ui.sock` to browser fan-out (`newOS/Core/gateway/ws-bridge.ts:24`, `newOS/Core/gateway/ws-bridge.ts:32`).
  - `newOS/Core/gateway/webhook.ts`: signed webhook ingestion (`newOS/Core/gateway/webhook.ts:5`).
  - `newOS/Core/gateway/asr_server.py`: real ASR websocket server.
  - `newOS/Core/gateway/asrd.ts` and `asrd-stub.ts`: stub daemons.
- **Dependencies**:
  - Internal: schemas package, kernel harness socket.
  - External: Bun server/runtime, js-yaml, @parcel/watcher, Python ASR stack (`newOS/Core/gateway/package.json:11`, `newOS/Core/gateway/requirements.txt:1`).
- **What works**:
  - Browser text/voice prompt enqueue path is real (`newOS/Core/gateway/index.ts:108`, `newOS/Core/gateway/index.ts:123`).
  - Queue and dispatch to kernel socket are real (`newOS/Core/gateway/worker.ts:32`).
  - Webhook signature verification exists (`newOS/Core/gateway/webhook.ts:8`, `newOS/Core/gateway/webhook.ts:10`).
- **Missing/broken**:
  - Default webhook secret fallback is insecure (`newOS/Core/gateway/index.ts:72`).
  - No auth/rate limit on `/ws` path (`newOS/Core/gateway/index.ts:65`, `newOS/Core/gateway/index.ts:104`).
  - ASR integration split: real `asr_server.py` writes to `asr.sock`, but Gateway does not have active ingest loop from `asr.sock`; voice path is browser final transcript -> Gateway WS directly (`newOS/Core/gateway/asr_server.py:180`, `newOS/Core/a2ui/src/App.tsx:225`, `newOS/Core/gateway/index.ts:108`).
  - Type-check fails (missing `ServerWebSocket` typing and `@types/js-yaml`) (`newOS/Core/gateway/index.ts:21`, `newOS/Core/gateway/canonicalizer.ts:3`).

### 3.6 `newOS/Core/opencode-kernel`
- **Purpose and responsibility**: core reasoning/execution runtime (navigate, plan, meta-plan, commit, synthesize) and pipeline tracing (`newOS/Core/opencode-kernel/harness.ts:72`, `newOS/Core/opencode-kernel/harness.ts:114`, `newOS/Core/opencode-kernel/harness.ts:148`).
- **Implementation status**: **Partial**.
- **Key files and roles**:
  - `newOS/Core/opencode-kernel/harness.ts`: end-to-end pipeline orchestration and socket server (`newOS/Core/opencode-kernel/harness.ts:246`).
  - `newOS/Core/opencode-kernel/adapter.ts`: provider adapters (Ollama/Gemini/Codex/Mock) and model routing (`newOS/Core/opencode-kernel/adapter.ts:35`, `newOS/Core/opencode-kernel/adapter.ts:979`).
  - `newOS/Core/opencode-kernel/meta-planner.ts`: execution layering and parallelism annotations (`newOS/Core/opencode-kernel/meta-planner.ts:55`).
  - `newOS/Core/opencode-kernel/committer.ts`: permission checks, optional approval flow, step execution, jj commits (`newOS/Core/opencode-kernel/committer.ts:161`, `newOS/Core/opencode-kernel/committer.ts:200`).
  - `newOS/Core/opencode-kernel/kernel-adapter.ts`: separate stub abstraction (currently not driving runtime).
- **Dependencies**:
  - Internal: `@newos/schemas`, controls-mcp, Store trace directory.
  - External: provider APIs (Ollama/Google/OpenAI), Bun network/process APIs.
- **What works**:
  - Receives queued jobs and emits pipeline UI events (`newOS/Core/opencode-kernel/harness.ts:62`, `newOS/Core/opencode-kernel/harness.ts:35`).
  - Meta-planner annotations are used by committer for layered execution (`newOS/Core/opencode-kernel/harness.ts:114`, `newOS/Core/opencode-kernel/committer.ts:204`).
- **Missing/broken**:
  - Hardcoded OAuth client secret(s) and client IDs in source (`newOS/Core/opencode-kernel/adapter.ts:297`, `newOS/Core/opencode-kernel/adapter.ts:298`, `newOS/Core/opencode-kernel/adapter.ts:642`).
  - Schema universe split (`@newos/schemas` vs local legacy `schemas.ts`) causes drift (`newOS/Core/opencode-kernel/harness.ts:4`, `newOS/Core/opencode-kernel/schemas.ts:45`).
  - `kernel-adapter.ts` is a stub returning `{}` from `runAgent` and is decoupled from harness (`newOS/Core/opencode-kernel/kernel-adapter.ts:30`, `newOS/Core/opencode-kernel/harness.ts:5`).
  - `committer.askApproval` defaults to approve on timeout/error (`newOS/Core/opencode-kernel/committer.ts:106`, `newOS/Core/opencode-kernel/committer.ts:129`).

### 3.7 `newOS/Core/schemas`
- **Purpose and responsibility**: canonical shared Zod contracts for gateway/kernel/controls/store exchange.
- **Implementation status**: **Partial (contracts are strong, tests drift)**.
- **Key files and roles**:
  - `newOS/Core/schemas/job-envelope.ts`, `effect-dag.ts`, `annotated-dag.ts`, `trace-event.ts`, `ui-patch.ts`, `ui-event.ts`.
- **Dependencies**: Zod only (`newOS/Core/schemas/package.json:9`).
- **What works**:
  - Shared contracts align with active gateway/harness flow (`newOS/Core/schemas/job-envelope.ts:5`, `newOS/Core/schemas/effect-dag.ts:18`).
- **Missing/broken**:
  - `schemas.test.ts` still validates legacy `context.domain/goal/project/space` shape (`newOS/Core/schemas/schemas.test.ts:19`) while schema now defines `space_id` and `tags` (`newOS/Core/schemas/job-envelope.ts:12`, `newOS/Core/schemas/job-envelope.ts:13`).

### 3.8 `newOS/Core/store`
- **Purpose and responsibility**: Stream-space lifecycle, session/trace writing, retention and sanitation.
- **Implementation status**: **Partial**.
- **Key files and roles**:
  - `newOS/Core/store/session-path.ts`: active pointer + `startSpace/pullSpace/endSession` (`newOS/Core/store/session-path.ts:55`, `newOS/Core/store/session-path.ts:103`).
  - `newOS/Core/store/session-writer.ts`: append trace and render/write summaries (`newOS/Core/store/session-writer.ts:10`, `newOS/Core/store/session-writer.ts:39`).
  - `newOS/Core/store/trace-appender.ts` / `trace-writer.ts`: JSONL append + sanitization.
  - `newOS/Core/store/retention.ts`: warm/cold retention.
- **Dependencies**:
  - Internal: shared schemas.
  - External: yaml parsing and Bun gzip APIs.
- **What works**:
  - Space/session lifecycle in `Stream/<uuid>` with active pointer (`newOS/Core/store/session-path.ts:18`, `newOS/Core/store/session-path.ts:90`).
  - Trace append/read including `.gz` support (`newOS/Core/store/trace-appender.ts:61`, `newOS/Core/store/trace-appender.ts:73`).
- **Missing/broken**:
  - `validate.test.ts` imports non-existent APIs (`createSpace`, `writeSession`, `writeSessionMarkdown`) (`newOS/Core/store/validate.test.ts:5`, `newOS/Core/store/validate.test.ts:9`).
  - Warm retention writes gzip bytes with `.zst` extension (`newOS/Core/store/retention.ts:40`, `newOS/Core/store/retention.ts:41`).
  - Only one launchd plist exists and is hardcoded to one machine path (`newOS/Core/store/com.newos.store-retention.plist:10`, `newOS/Core/store/com.newos.store-retention.plist:12`).

### 3.9 `newOS/Controls` (top-level module)
- **Purpose and responsibility**: Declarative capability registry (skills, agents, models, tools, workflows, triggers, A2UI component cards).
- **Implementation status**: **Partial (rich docs, limited executable coupling)**.
- **Key files and roles**:
  - Registry files describe expected contracts (`newOS/Controls/skills/registry.md:20`, `newOS/Controls/tools/registry.md:21`, `newOS/Controls/a2ui/registry.md:20`).
  - Skill specs describe intended runtime behavior (`newOS/Controls/skills/job-intake/SKILL.md:29`, `newOS/Controls/skills/session-commit/SKILL.md:34`).
- **Dependencies**:
  - Internal: consumed by controls-mcp indexer and kernel planning.
  - External: mostly markdown/json data; no build/runtime package in this directory.
- **What works**:
  - Capability cards are indexable by `controls-mcp` via frontmatter/json (`newOS/Core/controls-mcp/indexer.ts:149`, `newOS/Core/controls-mcp/indexer.ts:169`).
  - Registry and component metadata are present and structured (`newOS/Controls/a2ui/approval-card.component.json:2`).
- **Missing/broken**:
  - Many skill contracts still describe legacy domain-path context, not current `space_id`/`tags` envelope (`newOS/Controls/skills/job-intake/SKILL.md:14`, `newOS/Controls/skills/text-ingest/SKILL.md:21`, `newOS/Controls/skills/session-write/SKILL.md:19`).
  - Skills registry lists `parallel-executor` but no folder exists (`newOS/Controls/skills/registry.md:52`).
  - Several skills describe behavior not wired in current runtime (e.g., direct `voice-ingest` socket pipeline assumptions) (`newOS/Controls/skills/voice-ingest/SKILL.md:12`, `newOS/Core/gateway/index.ts:108`).

### 3.10 `newOS/Store` (top-level module)
- **Purpose and responsibility**: Runtime memory and execution traces.
- **Implementation status**: **Partial with mixed historical layouts**.
- **Key files and roles**:
  - Stream spaces and metadata (`newOS/Store/Stream/760e0123-f9f2-4831-bd08-1b35e2f58700/space.yaml:1`).
  - Legacy domain tree traces (`newOS/Store/17_meta/goals/default/projects/default/spaces/default/sessions/4e1c7315-37f6-4fc2-9fb0-440524c9a3a9/trace.jsonl:1`).
  - Community pointer placeholders (`newOS/Store/Community/family/pointer.json:1`, `newOS/Store/Community/team/pointer.json:1`).
- **Dependencies**: consumed by Store/Gardener/kernel components.
- **What works**:
  - Real traces exist with both successful and failed runs.
  - Space metadata is being written in stream spaces.
- **Missing/broken**:
  - Layout consistency is unresolved (legacy domain path + Stream path coexist).
  - Snapshot health is unstable: 57 stream spaces, 48 stream trace files, 28 `run_failed` vs 20 `run_completed` (filesystem scan 2026-02-17).
  - Frequent quota/auth failures recorded in traces (`newOS/Store/Stream/b3bc65b6-73e6-4581-bceb-21114bcd00f2/trace.jsonl:5`, `newOS/Store/Stream/820b0665-0a3d-4db7-910a-ea61d45f844a/trace.jsonl:3`).

## 4. Integration and Wiring Analysis

### 4.1 End-to-end pipeline (voice input → gateway → meta-planner → opencode → a2ui)
**Current real path:**
1. A2UI captures mic audio and sends PCM to ASR websocket (`newOS/Core/a2ui/src/App.tsx:82`, `newOS/Core/a2ui/src/App.tsx:114`).
2. ASR server emits final text; A2UI sends `VOICE_PROMPT` over Gateway WS (`newOS/Core/a2ui/src/App.tsx:225`, `newOS/Core/a2ui/src/App.tsx:216`).
3. Gateway canonicalizes and enqueues job (`newOS/Core/gateway/index.ts:109`, `newOS/Core/gateway/index.ts:123`).
4. Queue worker dispatches to kernel over `gateway.sock` (`newOS/Core/gateway/worker.ts:18`, `newOS/Core/gateway/worker.ts:32`).
5. Kernel runs navigator → planner → `annotateDAG` (meta-planner) → committer → synthesizer (`newOS/Core/opencode-kernel/harness.ts:83`, `newOS/Core/opencode-kernel/harness.ts:108`, `newOS/Core/opencode-kernel/harness.ts:114`, `newOS/Core/opencode-kernel/harness.ts:128`, `newOS/Core/opencode-kernel/harness.ts:151`).
6. Kernel emits `PIPELINE_EVENT` to `ui.sock`; Gateway bridge forwards to browser; A2UI renders (`newOS/Core/opencode-kernel/harness.ts:35`, `newOS/Core/gateway/ws-bridge.ts:32`, `newOS/Core/a2ui/src/App.tsx:280`).

### 4.2 Real vs stubbed connections
- **Real**:
  - Gateway WS text/voice ingest and queueing.
  - Queue worker dispatch to kernel socket.
  - Kernel pipeline orchestration and trace append.
  - UI socket relay to browser.
  - Controls indexer + MCP server.
- **Stubbed/partial**:
  - `kernel-adapter.ts` remains a stub abstraction and is not runtime-backed (`newOS/Core/opencode-kernel/kernel-adapter.ts:30`).
  - A2UI space creation and Time Machine fetch are TODO/demo (`newOS/Core/a2ui/src/App.tsx:362`, `newOS/Core/a2ui/src/App.tsx:372`).
  - Gateway ASR path still has stub files and split ingestion model (`newOS/Core/gateway/asrd.ts:2`, `newOS/Core/gateway/asrd-stub.ts:1`).

### 4.3 WebSocket/SSE event flow
- Browser ↔ Gateway: `/ws` for prompts + updates (`newOS/Core/gateway/index.ts:65`, `newOS/Core/gateway/index.ts:95`).
- Gateway UI Bridge: UDS `ui.sock` receives JSONL and broadcasts to all clients (`newOS/Core/gateway/ws-bridge.ts:24`, `newOS/Core/gateway/ws-bridge.ts:30`).
- Kernel to UI: `PIPELINE_EVENT` emitted through `ui.sock` (`newOS/Core/opencode-kernel/harness.ts:35`).
- Feedback-stream skill docs mention OpenCode SSE mapping, but runtime currently uses explicit event callbacks from adapter/harness rather than a dedicated SSE bridge (`newOS/Controls/skills/feedback-stream/SKILL.md:5`, `newOS/Core/opencode-kernel/harness.ts:69`).

### 4.4 MCP server integration status
- Configured MCP endpoint in both `newOS/Core/opencode.json` and kernel config (`newOS/Core/opencode.json:40`, `newOS/Core/opencode-kernel/opencode.json:65`).
- Active server exposes 4 tools inline (`newOS/Core/controls-mcp/server.ts:28`, `newOS/Core/controls-mcp/server.ts:54`, `newOS/Core/controls-mcp/server.ts:76`, `newOS/Core/controls-mcp/server.ts:99`).
- Tool implementation package is inconsistent with live server (duplicate stale code path), reducing confidence in future maintenance.

## 5. Configuration and Environment

### 5.1 Environment variables and secrets currently used
- `HOME` required in nearly all modules (`newOS/Core/gateway/index.ts:11`, `newOS/Core/opencode-kernel/harness.ts:9`, `newOS/Core/store/session-path.ts:7`).
- Gateway:
  - `NEWOS_WEBHOOK_SECRET` (`newOS/Core/gateway/index.ts:72`).
  - `GEMINI_MODEL`, `OLLAMA_MODEL` (`newOS/Core/gateway/index.ts:80`).
- Kernel adapter:
  - `OLLAMA_BASE_URL`, `OLLAMA_MODEL` (`newOS/Core/opencode-kernel/adapter.ts:35`, `newOS/Core/opencode-kernel/adapter.ts:36`).
  - `OPENCODE_GEMINI_PROJECT_ID`, `GOOGLE_CLOUD_PROJECT` (`newOS/Core/opencode-kernel/adapter.ts:338`, `newOS/Core/opencode-kernel/adapter.ts:339`).
  - `NEWOS_MOCK_LLM` (`newOS/Core/opencode-kernel/adapter.ts:981`).
- ASR server:
  - `ASR_PORT`, `ASR_MODEL` (`newOS/Core/gateway/asr_server.py:38`, `newOS/Core/gateway/asr_server.py:39`).

### 5.2 launchd plists and daemon supervision status
- Only committed launchd plist is `newOS/Core/store/com.newos.store-retention.plist` (`newOS/Core/store/com.newos.store-retention.plist:7`).
- That plist is user-machine-specific (`newOS/Core/store/com.newos.store-retention.plist:10`, `newOS/Core/store/com.newos.store-retention.plist:12`).
- No committed plists for gateway/kernel/controls-mcp/gardener/asr in code tree (only docs/specs in `_artifacts`).

### 5.3 npm/bun dependency health
- Module package manifests exist for Core modules (`newOS/Core/gateway/package.json:1`, `newOS/Core/opencode-kernel/package.json:1`, `newOS/Core/store/package.json:1`).
- Runtime tests are mostly green except Store validate suite drift (compile/runtime mismatch in tests).
- Type-check status is currently red in critical modules:
  - Gateway TS errors (`newOS/Core/gateway/index.ts:21`, `newOS/Core/gateway/canonicalizer.ts:3`).
  - Kernel TS errors (adapter card shape + HOME narrowings) (`newOS/Core/opencode-kernel/adapter.ts:839`, `newOS/Core/opencode-kernel/harness.ts:49`).
  - Store TS errors (`newOS/Core/store/validate.test.ts:5`, `newOS/Core/store/validate.test.ts:9`).

### 5.4 Missing or incomplete config files
- No `.env.example`/environment contract file in repo.
- No unified root workspace config for consistent build/test across Core modules.
- Hardcoded absolute paths in OpenCode MCP config (`newOS/Core/opencode.json:44`, `newOS/Core/opencode-kernel/opencode.json:71`).

## 6. What Is Missing for Full Operation

### P0 Critical
- **Security secret hygiene**: remove hardcoded OAuth secret/client IDs from source; load from secure secret store (`newOS/Core/opencode-kernel/adapter.ts:297`, `newOS/Core/opencode-kernel/adapter.ts:298`).
- **Secure defaults for ingress**: remove fallback webhook secret and enforce auth/rate-limits on `/ws` (`newOS/Core/gateway/index.ts:72`, `newOS/Core/gateway/index.ts:65`).
- **Schema unification**: eliminate dual JobEnvelope/EffectDAG contracts and align all modules/tests to one canonical package (`newOS/Core/schemas/job-envelope.ts:5`, `newOS/Core/opencode-kernel/schemas.ts:45`, `newOS/Core/schemas/schemas.test.ts:19`).
- **Controls MCP cleanup**: remove or fix dead `tools/*` path and align SQL schema (`newOS/Core/controls-mcp/tools/controls-promote.ts:108`, `newOS/Core/controls-mcp/query.ts:103`, `newOS/Core/controls-mcp/indexer.ts:64`).
- **Store test contract fix**: update `validate.test.ts` to real exports so CI can pass (`newOS/Core/store/validate.test.ts:5`, `newOS/Core/store/session-path.ts:55`).

### P1 Important
- **Finish A2UI space lifecycle**: implement create-space API call and real Time Machine data fetch (`newOS/Core/a2ui/src/App.tsx:362`, `newOS/Core/a2ui/src/App.tsx:372`).
- **ASR pipeline normalization**: choose one ingest path and wire it end-to-end (socket vs browser WS final transcript) (`newOS/Core/gateway/asr_server.py:180`, `newOS/Core/gateway/index.ts:108`).
- **Gardener Store path compatibility**: make classifier aware of `Store/Stream/<uuid>` structure (`newOS/Core/gardener/classifier.ts:39`, `newOS/Store/Stream/760e0123-f9f2-4831-bd08-1b35e2f58700/space.yaml:1`).
- **Type-check remediation** for Gateway/kernel/store to restore build confidence.
- **Launchd completeness**: add committed plists/scripts for gateway, kernel, controls-mcp, gardener, ASR.

### P2 Nice-to-have
- **Controls doc/runtime sync pass**: update SKILL contracts to current envelope and paths (`newOS/Controls/skills/job-intake/SKILL.md:14`, `newOS/Controls/skills/session-commit/SKILL.md:13`).
- **Retention format correctness**: either write true Zstd or rename extension to `.gz` (`newOS/Core/store/retention.ts:41`).
- **Observability improvements**: event schema normalization and rotation for `.newos/logs` JSONL files.
- **Consolidate or explicitly separate** the standalone Next.js design prototype (`Graphic Design/Agent Creation UI/package.json:13`, `Graphic Design/Agent Creation UI/src/app/(main)/add-node/model/page.tsx:8`).

## 7. Security and Production Readiness

### 7.1 Authentication/authorization gaps
- Browser WS endpoint has no identity/auth enforcement (`newOS/Core/gateway/index.ts:65`).
- Committer approval defaults to allow on timeout/socket error, weakening safety boundary (`newOS/Core/opencode-kernel/committer.ts:106`, `newOS/Core/opencode-kernel/committer.ts:129`).
- Permission model exists but is not consistently enforced for all ingress paths and failure states (`newOS/Core/opencode-kernel/committer.ts:161`).

### 7.2 Secret management
- Hardcoded secrets/IDs in committed TypeScript (`newOS/Core/opencode-kernel/adapter.ts:297`, `newOS/Core/opencode-kernel/adapter.ts:642`).
- OAuth token cache stored at predictable path under user home without hardened controls (`newOS/Core/opencode-kernel/adapter.ts:300`).

### 7.3 Input validation
- Strong Zod contracts exist in schemas and some runtime paths (`newOS/Core/schemas/job-envelope.ts:3`, `newOS/Core/gateway/queue.ts:24`).
- Gateway WS handler parses untyped JSON and only checks loose fields before enqueue (`newOS/Core/gateway/index.ts:107`).

### 7.4 Rate limiting and abuse control
- No visible request-level rate limiting at Gateway ingress.
- Queue has retry and dead-letter behavior, but not anti-flood control (`newOS/Core/gateway/queue.ts:70`, `newOS/Core/gateway/queue.ts:78`).

### 7.5 Logging and observability
- Extensive JSONL logging exists in each module (`newOS/Core/gateway/index.ts:16`, `newOS/Core/opencode-kernel/harness.ts:48`, `newOS/Core/controls-mcp/server.ts:14`).
- No centralized correlation IDs/trace propagation standard across all modules.
- No committed log rotation or retention for module logs.

## 8. Recommendations
1. **Unify contracts and delete legacy schema branch** (Effort: **M**). Make `@newos/schemas` the only source of truth; migrate kernel/store/tests; remove `newOS/Core/opencode-kernel/schemas.ts` consumers and stale field assumptions.
2. **Fix P0 security defaults immediately** (Effort: **S**). Remove hardcoded secrets, require explicit webhook secret, and make approval timeout default to reject.
3. **Refactor controls-mcp to one code path** (Effort: **M**). Keep either inline-server handlers or `tools/*`, not both; add missing SQL table or remove references; restore type safety.
4. **Stabilize Gateway/Kernel/Store builds** (Effort: **M**). Resolve current TypeScript errors and test drift; add CI gates for `bun test` + `bunx tsc --noEmit` per module.
5. **Complete space lifecycle UX** (Effort: **M**). Implement A2UI create-space and time-machine endpoints backed by `Core/store` APIs.
6. **Normalize ASR ingestion architecture** (Effort: **M**). Choose one canonical voice ingest route and remove duplicate stubs.
7. **Make deployment portable** (Effort: **S**). Replace absolute paths with `$HOME`/`NEWOS_ROOT` in configs/plists.
8. **Harden launchd supervision** (Effort: **M**). Commit plists for gateway/kernel/controls-mcp/gardener/asr and add bootstrap scripts with health checks.
9. **Align Controls docs with runtime** (Effort: **S**). Update SKILL contracts to current Store/JobEnvelope shape and prune non-existent entries.
10. **Operationalize observability and SLOs** (Effort: **L**). Standardize trace schema, add correlation IDs, log rotation, and dashboard-ready metrics.

