# OpenCode Native Features Audit — What We Already Have

**Date:** 2026-02-17  
**OpenCode Version:** 1.1.36  
**Conclusion:** We are rebuilding ~80% of what OpenCode already provides natively.

---

## The Big Finding

The current harness (`harness.ts` + `adapter.ts`) manually calls LLM APIs (Ollama, Gemini, Codex) via raw HTTP and implements its own pipeline orchestration. **It does not use OpenCode's SDK, server, agents, events, or plugin system at all.** The `kernel-adapter.ts` is a stub that returns `{}`.

OpenCode natively provides everything we identified as missing:

| Need | OpenCode Native Feature | Currently Used? |
|------|------------------------|-----------------|
| **Token streaming** | `event.subscribe()` → `message.part.updated` events via SSE | ❌ No |
| **Instant feedback** | `session.status`, `session.created`, `message.updated` events | ❌ No |
| **Parallel execution** | Built-in `General` subagent: "run multiple units of work in parallel" | ❌ No |
| **Tool execution events** | `tool.execute.before` / `tool.execute.after` plugin hooks | ❌ No |
| **Session lifecycle** | `session.idle`, `session.error`, `session.status` events | ❌ No |
| **Sound effects** | Plugin system with `event` hook + `osascript` example | ❌ No |
| **Structured output** | `session.prompt()` with `outputFormat` for JSON schema responses | ❌ No |
| **Agent management** | Config-driven agents with model/tools/permissions per agent | ⚠️ Partially (agent .md files exist, not used via SDK) |

---

## What OpenCode Provides Natively

### 1. SDK (`@opencode-ai/sdk`)

```typescript
import { createOpencode, createOpencodeClient } from "@opencode-ai/sdk"

// Start server + client
const { client, server } = await createOpencode({ port: 4096 })

// Or connect to existing server
const client = createOpencodeClient({ baseUrl: "http://localhost:4096" })
```

### 2. Server API (OpenAPI 3.1 spec at `/doc`)

| Endpoint | Method | Purpose |
|----------|--------|---------|
| `/session` | POST | Create session |
| `/session/:id/message` | POST | Send message (with `model`, `agent`, `parts`) |
| `/session/:id/prompt_async` | POST | Fire-and-forget async prompt (204 No Content) |
| `/session/:id/abort` | POST | Cancel running session |
| `/session/status` | GET | Status of all sessions |
| `/event` | GET | **SSE event stream** — all events in real-time |
| `/agent` | GET | List available agents |
| `/mcp` | GET/POST | Manage MCP servers |

### 3. Real-Time SSE Events (`event.subscribe()`)

```typescript
const events = await client.event.subscribe()
for await (const event of events.stream) {
  console.log("Event:", event.type, event.properties)
}
```

**Available event types:**

| Category | Events |
|----------|--------|
| **Message** | `message.updated`, `message.part.updated`, `message.removed`, `message.part.removed` |
| **Session** | `session.created`, `session.updated`, `session.deleted`, `session.idle`, `session.error`, `session.status`, `session.diff`, `session.compacted` |
| **Tool** | `tool.execute.before`, `tool.execute.after` |
| **Permission** | `permission.asked`, `permission.replied` |
| **File** | `file.edited`, `file.watcher.updated` |
| **Command** | `command.executed` |
| **LSP** | `lsp.client.diagnostics`, `lsp.updated` |
| **Server** | `server.connected` |

> **`message.part.updated` is the token-streaming event we need.** It fires as each part of the assistant's response is generated.

### 4. Agent System

```json
{
  "agents": {
    "navigator": {
      "model": "google/gemini-3-flash-preview",
      "tools": ["newos_searchfs"],
      "max_tokens": 500,
      "system_prompt_file": "agents/navigator.agent.md"
    }
  }
}
```

**Built-in agents:**
- **Build** — primary, full tool access
- **Plan** — primary, restricted (ask for edits/bash)
- **General** — subagent, "run multiple units of work in parallel"
- **Explore** — subagent, read-only codebase exploration

### 5. Plugin System

```typescript
export const NewOSPlugin = async ({ project, client, $ }) => {
  return {
    // React to events
    event: async ({ event }) => {
      if (event.type === "session.idle") {
        // Play sound, update UI, etc.
      }
    },
    // Intercept tool calls
    "tool.execute.before": async (input, output) => {
      // Log, modify, or block tool execution
    },
    // Custom tools
    tool: {
      newos_render_ui: tool({ /* ... */ }),
    },
  }
}
```

### 6. CLI Streaming (`run --format json`)

```bash
opencode run --format json --agent planner "Open Safari and go to google.com"
```

Streams raw JSON events to stdout — each event is a line of JSON with type, properties, etc.

---

## What This Means for Our Architecture

### Current Architecture (bypasses OpenCode)

```
Voice → Gateway → worker.ts → harness.ts → raw HTTP to LLMs
                                          → custom pipeline events
                                          → manual tool execution
                                          → sequential DAG execution
```

### Proposed Architecture (uses OpenCode natively)

```
Voice → Gateway → OpenCode SDK → session.prompt()
                               → event.subscribe() for SSE streaming
                               → built-in agent routing (navigator/planner/etc)
                               → parallel subagent execution
                               → plugin hooks for UI events + sounds
```

### Specifically, What Changes

| Current File | What It Does | Replace With |
|-------------|-------------|-------------|
| `adapter.ts` (800 lines) | Raw HTTP calls to Ollama/Gemini/Codex | `@opencode-ai/sdk` `session.prompt()` |
| `harness.ts` pipeline | Manual Navigate→Plan→Commit→Synthesize orchestration | OpenCode agent routing + `General` subagent for parallel work |
| `committer.ts` sequential for-loop | Serial DAG step execution | Plugin `tool.execute.before/after` hooks + General subagent parallelism |
| `worker.ts` polling | 300ms poll interval | Can keep, but dispatch to OpenCode `prompt_async` for instant handoff |
| Pipeline events in `ws-bridge.ts` | Custom PIPELINE_EVENT broadcast | `event.subscribe()` SSE stream forwarded to A2UI |

### What We Keep

- **Gateway** (`index.ts`, `queue.ts`, `worker.ts`) — job ingestion and queuing still valuable
- **A2UI** (`App.tsx`) — just needs to consume OpenCode SSE events instead of custom PIPELINE_EVENTs
- **MCP tools** — already configured in `opencode.json`, just need to ensure they work
- **Agent .md files** — already created, just need proper config in `opencode.json`

---

## Recommended Next Steps

### Option A: Thin Gateway Adapter (Recommended)
Replace `adapter.ts` with a thin wrapper that uses `@opencode-ai/sdk`:
1. Install `@opencode-ai/sdk`
2. Start `opencode serve` on a fixed port (e.g., 4096)
3. Gateway creates sessions + sends prompts via SDK
4. Subscribe to SSE events and forward them to A2UI
5. Write a plugin for custom newOS hooks (sound effects, UI patches)

**Effort:** ~2 hours. **Risk:** Low — keeps existing Gateway/A2UI, just changes the backend.

### Option B: Full SDK Integration
Same as Option A but also:
1. Replace the custom pipeline orchestration entirely
2. Let OpenCode handle agent routing, tool execution, parallelism
3. Use structured output for EffectDAG generation
4. Use the `General` subagent for parallel execution

**Effort:** ~4-6 hours. **Risk:** Medium — larger refactor but removes ~1000 lines of custom code.

### Option C: Direct CLI Integration (Quickest demo)
Use `opencode run --format json --agent planner "intent"` and parse the streaming JSON output.
Simple subprocess management, no SDK dependency.

**Effort:** ~30 min. **Risk:** Low — but less control than SDK approach.
