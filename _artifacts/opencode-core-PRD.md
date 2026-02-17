# OpenCode Core Module — Product Requirements Document

**Module:** OpenCode Core (The Cognitive Kernel)
**Author:** Newfoundation AI Research Lab — CTO & Lead Engineer
**Version:** 1.0
**Date:** 2026-02-16
**Build Order:** 2nd (after Controls)

---

## 1. Why OpenCode Core Second

Controls gives the system its capabilities. OpenCode Core gives the system its **brain**. Once Controls exists with artifacts to discover, the next step is configuring and wrapping OpenCode so it can:
1. Receive jobs from the Gateway
2. Navigate Controls via `searchfs`
3. Plan execution via `EffectDAG`
4. Execute via the Committer with atomic `jj` commits
5. Render output via A2UI patches

OpenCode.ai already provides ~80-90% of what's needed natively. This module is **configuration + thin adapter layer**, not a greenfield build.

---

## 2. Module Definition

**OpenCode Core** is the cognitive kernel of newOS. It is a headless OpenCode instance that receives structured job intents, reasons over available capabilities, and produces typed execution plans (`EffectDAG`). It contains three internal roles:

| Role | Model | Purpose |
|---|---|---|
| **Navigator** | Qwen 1.5B + `ralph-rlm` | Fast bounded traversal of Controls via `searchfs` |
| **Planner** | Frontier model (Claude 3.5 Sonnet) | Synthesizes `EffectDAG` from intent + capabilities |
| **Committer** | No LLM (deterministic) | Executes DAG steps, enforces permissions, `jj commit` |

### What OpenCode Core IS
- A configured headless OpenCode server
- An MCP client that calls the `newos-controls` MCP server
- A Committer process that wraps execution with `jj` and permission enforcement
- The only module that invokes LLMs

### What OpenCode Core IS NOT
- A custom LLM framework (it IS OpenCode)
- A monolithic agent loop (it has strict phase boundaries)
- Something that reads or writes files directly (all mutation goes through the Committer)

---

## 3. Leveraging OpenCode's Native Architecture

OpenCode already provides every primitive the kernel needs. The key insight is **not to rebuild** — just configure and extend.

### 3.1 Native Features Used

| OpenCode Feature | How newOS Uses It | Why Native Over Custom |
|---|---|---|
| **Agents** | Configure Navigator, Planner, and domain-specific agents as `.agent.md` files in Controls | OpenCode already handles model routing, context injection, persona switching. Zero custom code. |
| **Skills** | Interface SKILL.md files are OpenCode-native format — discovered automatically | OpenCode walks the skill directory on startup. We just place files. |
| **Tools / MCP** | `newos-controls` MCP server exposes `searchfs`, `controls_promote`, `trigger_resolve`, `trace_index` | OpenCode natively calls MCP tools with sandboxing and permission checks. |
| **Permissions** | `allow/ask/deny` per tool — configured in `opencode.json` | Committer's approval flow maps directly to OpenCode's `"ask"` permission level. |
| **Plugins** | `ralph-rlm` plugin hooks into OpenCode's lifecycle for capability scoring | OpenCode's plugin API provides `onToolCall`, `onResponse`, `onError` hooks. |
| **Sessions** | Each `JobEnvelope` becomes an OpenCode session with its own context window | OpenCode manages session state, message history, context length natively. |
| **Headless Server** | OpenCode exposes an OpenAPI server for programmatic invocation | No need for CLI wrapping — SDK calls directly. |
| **Conversation Compaction** | OpenCode auto-compacts long conversations to stay within context limits | No custom token management needed. |

### 3.2 What We Actually Build (The Thin Adapter)

Only these components are **new code**:

```
~/newOS/Core/opencode-kernel/
├── opencode.json          # OpenCode configuration (agents, perms, MCP)
├── harness.ts             # Job intake: receives JobEnvelope → starts OpenCode session
├── committer.ts           # Executes EffectDAG, jj commit, trace write
├── plugins/
│   └── ralph-rlm.ts       # Reinforcement Learning from Memory plugin
└── agents/
    ├── navigator.agent.md  # Qwen 1.5B traversal agent
    ├── planner.agent.md    # Frontier model planning agent
    └── synthesizer.agent.md # Output synthesis agent
```

**Total new code: ~4 files of logic.** Everything else is configuration.

---

## 4. Internal Architecture (3-Phase Pipeline)

```
JobEnvelope arrives
  │
  ▼
┌─────────────────────────────────────┐
│ Phase 1: NAVIGATE                   │
│ Agent:  navigator (Qwen 1.5B)      │
│ Tools:  searchfs (MCP)             │
│ Output: Ranked capability shortlist │
│ Budget: 1 inference, ≤500 tokens   │
└──────────────┬──────────────────────┘
               │
               ▼
┌─────────────────────────────────────┐
│ Phase 2: PLAN                       │
│ Agent:  planner (Claude Sonnet)     │
│ Input:  Intent + shortlisted caps   │
│ Output: EffectDAG (typed JSON)      │
│ Budget: 1 inference                 │
└──────────────┬──────────────────────┘
               │
               ▼
┌─────────────────────────────────────┐
│ Phase 3: COMMIT                     │
│ No LLM — deterministic execution   │
│ For each step in EffectDAG:         │
│   1. Check permission (allow/ask/deny) │
│   2. If "ask" → UI_PATCH to uird   │
│   3. Execute tool / write file      │
│   4. jj commit                      │
│   5. Update Controls LSP (trace-index) │
│   6. Append to trace.jsonl          │
└─────────────────────────────────────┘
```

### 4.1 Phase 1: Navigate (Bounded Agentic Traversal)

The Navigator is a **small, fast model** (Qwen 1.5B) whose only job is to call `searchfs` and narrow down the capability space. It follows a strict bounded protocol:

1. **Enumerate**: `searchfs(intent, kind=null)` → get all candidate types
2. **Card pass**: Score frontmatter descriptions against intent (no full reads)
3. **Deep pass**: Open at most **K=5** full artifact files from top results
4. **Commit**: Select an existing plan or output a capability shortlist for the Planner
5. **Validate**: Deterministic preflight — tools present? Paths allowed? Inputs exist?

The `ralph-rlm` plugin feeds MCTS (Monte Carlo Tree Search) heuristics into the scoring:
```
Path A: Use bash tool → High Risk, Low Match
Path B: Use react_component SKILL.md → Low Risk, High Match ← preferred
```

**Key constraint**: The Navigator has **no write access**. It can only read Controls via `searchfs` and produce a ranked shortlist.

### 4.2 Phase 2: Plan (Single Frontier Inference)

The Planner receives:
- The original `JobEnvelope.intent`
- The Navigator's ranked capability shortlist
- The user's workspace context (`domain/goal/project/space`)

It outputs a single `EffectDAG` — a typed JSON graph of proposed actions. There is **exactly one inference** by the frontier model to produce this plan.

The Planner is **explicitly forbidden** from:
- Executing tools directly
- Writing files
- Making network calls
- Spawning processes

It is a **pure function**: `(intent, capabilities, context) → EffectDAG`.

### 4.3 Phase 3: Commit (Deterministic Execution)

The Committer is **not an LLM**. It's a deterministic TypeScript function that walks the `EffectDAG` and executes each step:

```typescript
async function commitDAG(dag: EffectDAG, session: Session): Promise<CommitResult> {
  for (const step of topologicalSort(dag.steps)) {
    // 1. Wait for dependencies
    await waitForDeps(step.depends_on, completedSteps);

    // 2. Permission check
    const permission = resolvePermission(step.action, step.capability_id);
    if (permission === "deny") throw new PermissionDeniedError(step);
    if (permission === "ask") {
      await requestApproval(step); // sends UI_PATCH, waits for UI_EVENT
    }

    // 3. Execute
    const result = await executeStep(step);

    // 4. Atomic commit
    await jjCommit(`session-${session.id}: ${step.action} ${step.capability_id}`);

    // 5. Update LSP
    await traceIndex(session, step, result);

    // 6. Append trace
    await appendTrace(session, step, result);
  }
}
```

**Jujutsu (`jj`) is essential here** — every step is an atomic commit. If step 3 of 5 fails, the user can `jj undo` back to step 2. This is **cryptographic time-travel** — not just undo, but full state restoration with proof.

---

## 5. Interfaces with Other Modules

OpenCode Core has exactly **4 cross-module interfaces**:

| Interface | Direction | Channel | Skill |
|---|---|---|---|
| **Job Intake** | Gateway → Core | `~/.newos/run/gateway.sock` | `job-intake` |
| **UI Render** | Core → A2UI | `~/.newos/run/ui.sock` | `ui-render` |
| **UI Respond** | A2UI → Core | `~/.newos/run/ui.sock` | `ui-respond` |
| **Session Commit** | Core → Store | Filesystem write + `jj` | `session-commit` |

Plus the already-defined interface with Controls:
- Core → Controls: via `searchfs-query` skill (defined in Controls PRD)

---

## 6. Native Technology Leverage

| Technology | Specific Use in This Module | Why This Choice |
|---|---|---|
| **OpenCode SDK** | `import { OpenCode } from "@opencode/sdk"` — starts headless session, sends messages, receives structured tool calls | This IS the cognitive engine. No wrapper framework needed. |
| **OpenCode Agents** | Navigator and Planner configured as agent files — OpenCode handles model routing, persona injection, tool binding | Native agent switching eliminates custom orchestration code. |
| **OpenCode Permissions** | `allow/ask/deny` per action — maps directly to Committer's approval flow | Permission enforcement is built-in. The Committer just reads the config. |
| **OpenCode MCP** | Calls `newos-controls` MCP server for `searchfs` | Native MCP client with sandboxing, timeout, and retry. Zero custom transport. |
| **Jujutsu (`jj`)** | `Bun.spawn(["jj", "commit", "-m", ...])` after every mutation | Functional VCS: atomic commits, instant undo, no staging area. `jj` operations are ~10× faster than `git` for small commits. |
| **Bun runtime** | Executes harness.ts and committer.ts | Native TypeScript. Sub-millisecond startup. Built-in test runner for validation. |
| **Unix Domain Sockets** | Receives `JobEnvelope` from Gateway, sends `UI_PATCH` to A2UI | Zero network stack. Bun's native `Bun.listen()` supports UDS directly. |
| **Zod** | Validates all inbound/outbound contracts at boundaries | `EffectDAGSchema.parse()` guarantees the Planner's output is well-typed before the Committer touches it. |
| **`launchd`** | Supervises the harness process | `KeepAlive`, auto-restart, log routing — no custom process management. |

---

## 7. OpenCode Configuration Detail

### `opencode.json`

```json
{
  "default_agent": "planner",
  "agents": {
    "navigator": {
      "model": "qwen-1.5b",
      "description": "Fast bounded traversal of Controls. Card-pass scoring.",
      "tools": ["newos_searchfs"],
      "max_tokens": 500,
      "system_prompt_file": "agents/navigator.agent.md"
    },
    "planner": {
      "model": "anthropic:claude-sonnet-4-20250514",
      "description": "Synthesizes EffectDAG from intent + capabilities.",
      "tools": ["newos_searchfs"],
      "system_prompt_file": "agents/planner.agent.md"
    },
    "synthesizer": {
      "model": "anthropic:claude-sonnet-4-20250514",
      "description": "Final output synthesis after execution.",
      "tools": [],
      "system_prompt_file": "agents/synthesizer.agent.md"
    }
  },
  "permission": {
    "edit": "deny",
    "bash": "ask",
    "webfetch": "allow",
    "newos_searchfs": "allow",
    "newos_controls_promote": "ask",
    "newos_trigger_resolve": "allow",
    "newos_trace_index": "allow"
  },
  "tools": {
    "mcp": {
      "newos-controls": {
        "command": "bun",
        "args": ["run", "~/newOS/Core/controls-mcp/server.ts"],
        "description": "newOS Controls capability index"
      }
    }
  }
}
```

### Navigator Agent Prompt (`navigator.agent.md`)

```markdown
---
id: navigator
kind: agent
name: Navigator
model_ref: qwen-1.5b
allowed_tools: [newos_searchfs]
allowed_paths: [~/newOS/Controls/]
---

You are the Navigator. Your job is to find the right capabilities for a task.

## Rules
1. Call `searchfs` with the user's intent to get candidate capabilities
2. Score candidates by relevance — prefer Skills over raw Tools
3. Prefer low-risk paths (SKILL.md) over high-risk paths (bash)
4. Return at most 5 top capabilities with brief justification
5. You MUST NOT execute any tools or write any files
6. If no capabilities match, say so — do not hallucinate

## Output Format
Return a JSON array of capability IDs with scores:
```json
[
  { "id": "...", "score": 0.95, "reason": "..." },
  ...
]
```
```

### Planner Agent Prompt (`planner.agent.md`)

```markdown
---
id: planner
kind: agent
name: Planner
model_ref: claude-sonnet
allowed_tools: [newos_searchfs]
allowed_paths: [~/newOS/Controls/]
---

You are the Planner. You receive a user intent and a shortlist of
capabilities from the Navigator. Your job is to produce an EffectDAG.

## Rules
1. Each step references a capability by its ID
2. Set `requires_approval: true` for any destructive action
3. Use `depends_on` to express ordering constraints
4. For UI output, use action `RENDER_UI` with an A2UI component ID
5. You MUST NOT execute tools directly — only declare them in the DAG
6. Keep plans minimal — prefer fewer steps
7. If the intent is ambiguous, include a `RENDER_UI` step with
   `ui-clarify-form` to ask the user for missing parameters

## Output Format
Return a valid EffectDAG JSON object.
```

---

## 8. Committer Implementation Spec

### 8.1 Permission Resolution

```typescript
type Permission = "allow" | "ask" | "deny";

function resolvePermission(
  action: EffectDAG["steps"][0]["action"],
  capabilityId: string,
  config: OpenCodeConfig
): Permission {
  // 1. Check capability-specific override
  const toolPerm = config.permission[`newos_${capabilityId}`];
  if (toolPerm) return toolPerm;

  // 2. Check action-level default
  const actionMap: Record<string, Permission> = {
    "EXECUTE_TOOL": "ask",
    "WRITE_FILE": "ask",
    "RENDER_UI": "allow",
    "DELEGATE_AGENT": "ask"
  };
  return actionMap[action] ?? "deny";
}
```

### 8.2 Approval Flow (via A2UI)

When permission is `"ask"`:
1. Committer pauses execution
2. Sends `UI_PATCH` to `ui.sock` with an approval surface showing:
   - What action is proposed
   - What tool/file is involved
   - What the payload contains
   - Approve / Reject buttons
3. Waits for `UI_EVENT` response
4. If `APPROVE_COMMIT` → continue execution
5. If `REJECT` → skip step, log rejection, continue with remaining steps

### 8.3 Jujutsu Integration

```typescript
async function jjCommit(message: string): Promise<string> {
  const proc = Bun.spawn(["jj", "commit", "-m", message], {
    cwd: process.env.NEWOS_ROOT ?? `${process.env.HOME}/newOS`,
    stdout: "pipe",
    stderr: "pipe"
  });

  const exitCode = await proc.exited;
  if (exitCode !== 0) {
    const stderr = await new Response(proc.stderr).text();
    throw new JJCommitError(message, stderr);
  }

  // Get the commit hash for the trace
  const hashProc = Bun.spawn(["jj", "log", "-r", "@-", "--no-graph", "-T", "commit_id"], {
    cwd: process.env.NEWOS_ROOT ?? `${process.env.HOME}/newOS`
  });
  const hash = await new Response(hashProc.stdout).text();
  return hash.trim();
}
```

### 8.4 Trace Append

```typescript
async function appendTrace(
  session: Session,
  step: EffectStep,
  result: StepResult,
  jjHash: string
): Promise<void> {
  const traceEntry = {
    timestamp: Date.now(),
    session_id: session.id,
    step_id: step.step_id,
    action: step.action,
    capability_id: step.capability_id,
    status: result.success ? "completed" : "failed",
    duration_ms: result.duration_ms,
    jj_commit_hash: jjHash,
    error: result.error ?? null
  };

  const tracePath = `${session.spacePath}/traces/trace.jsonl`;
  await Bun.write(
    tracePath,
    (await Bun.file(tracePath).text()) + JSON.stringify(traceEntry) + "\n"
  );
}
```

---

## 9. `ralph-rlm` Plugin (Reinforcement Learning from Memory)

This OpenCode plugin hooks into the Navigator's tool calls to inject learned heuristic scores.

### Hook Points
- **`onToolCall("searchfs")`**: After `searchfs` returns results, multiply each result's `relevance_score` by the `capability_scores.cumulative_score` from the Cognitive LSP
- **`onResponse`**: When the Navigator produces its shortlist, log the choices for future scoring
- **`onError`**: When a capability fails during Commit phase, feed negative signal back via `trace-index`

### MCTS Scoring
```
score(capability) = relevance_score × (1 + cumulative_score) × recency_decay
```

Where:
- `relevance_score` = SQLite FTS5 text match (from `searchfs`)
- `cumulative_score` = historical success/failure from `trace-index`
- `recency_decay` = `exp(-λ × days_since_last_use)` where `λ = 0.1`

---

## 10. `launchd` Configuration

```xml
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN"
  "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>com.newos.opencode-kernel</string>
  <key>ProgramArguments</key>
  <array>
    <string>/usr/local/bin/bun</string>
    <string>run</string>
    <string>~/newOS/Core/opencode-kernel/harness.ts</string>
  </array>
  <key>KeepAlive</key>
  <true/>
  <key>RunAtLoad</key>
  <true/>
  <key>Sockets</key>
  <dict>
    <key>Gateway</key>
    <dict>
      <key>SockPathName</key>
      <string>~/.newos/run/gateway.sock</string>
      <key>SockPathMode</key>
      <integer>384</integer>
    </dict>
  </dict>
  <key>StandardOutPath</key>
  <string>~/.newos/logs/opencode-kernel.out.log</string>
  <key>StandardErrorPath</key>
  <string>~/.newos/logs/opencode-kernel.err.log</string>
  <key>EnvironmentVariables</key>
  <dict>
    <key>NEWOS_ROOT</key>
    <string>~/newOS</string>
    <key>OPENCODE_CONFIG</key>
    <string>~/newOS/Core/opencode-kernel/opencode.json</string>
  </dict>
</dict>
</plist>
```

**`launchd` leverage**: Uses `Sockets` dictionary for socket activation — `launchd` owns the socket and passes the file descriptor to the process. This means the socket exists even before the harness starts, and connections queue during restart. Zero dropped messages.

---

## 11. Acceptance Criteria

1. **Headless start**: `bun run harness.ts` starts OpenCode in headless mode, binds to `gateway.sock`, and waits for `JobEnvelope` messages
2. **Navigator traversal**: Sending an intent produces a ranked capability shortlist via `searchfs` within 200ms
3. **Planner output**: The Planner produces a valid `EffectDAG` (passes `EffectDAGSchema.parse()`) for test intents
4. **Permission enforcement**: Steps with `requires_approval: true` trigger a UI_PATCH to `ui.sock` and block until response
5. **Atomic commits**: Every mutation produces a `jj` commit with traceable hash
6. **Trace completeness**: Every session produces a `trace.jsonl` containing all trace event types
7. **Crash recovery**: `launchd` restarts the harness within milliseconds; pending jobs in `running/` are re-queued to `ready/`
8. **Pure reducer**: The Planner agent cannot write files or execute tools — verified by OpenCode permission config

---

## 12. Addendum: Performance Budget

| Operation | Target | Fallback |
|-----------|--------|----------|
| Navigator traversal (FTS5 keyword) | ≤50ms | ≤500ms (with tag filtering) |
| Navigator traversal (LLM re-rank) | ≤500ms | ≤2s |
| Planner inference (plan) | ≤4s | ≤8s (complex multi-step) |
| Per-step Committer execution | ≤1s | ≤5s (heavy tool calls) |
| Planner inference (synthesis) | ≤2s | ≤4s |
| `jj commit` | ≤100ms | ≤500ms (large changesets) |
| **Total end-to-end** | **≤8s** | **≤20s** |

> [!IMPORTANT]
> The "exactly two inferences" rule is the single most important performance constraint. If the Planner needs more than one planning inference, the Controls are insufficiently structured — fix the Controls, don't add inferences.

---

## 13. Addendum: Structured Output Enforcement

The Planner must produce valid `EffectDAG` JSON. Enforce with retry logic:

```typescript
async function planWithRetry(session: Session, capabilities: CapabilityCard[]): Promise<EffectDAG> {
  const raw = await session.runAgent("planner", { intent, capabilities });

  // Attempt 1: parse
  const result1 = EffectDAGSchema.safeParse(JSON.parse(raw));
  if (result1.success) return result1.data;

  // Attempt 2: retry with error appended
  const retryRaw = await session.runAgent("planner", {
    intent,
    capabilities,
    error: `Previous output failed validation: ${result1.error.message}. Fix and retry.`
  });

  const result2 = EffectDAGSchema.safeParse(JSON.parse(retryRaw));
  if (result2.success) return result2.data;

  // Fail permanently
  throw new PlannerSchemaViolation(result2.error);
}
```

### Preflight Validation

Before the Committer executes any step, validate the full `EffectDAG`:

1. All `capability_id` values exist in the Navigator index
2. All `depends_on` references point to valid `step_id` values
3. No circular dependencies in the DAG
4. All referenced tools/skills have valid MCP registrations

If preflight fails, emit `run_failed` with `reason: "preflight_validation_error"` — do not execute partial plans.

---

## 14. Addendum: `KernelAdapter` Abstraction

Abstract behind a `KernelAdapter` interface to protect against OpenCode SDK API changes:

```typescript
interface KernelAdapter {
  createSession(config: SessionConfig): Promise<Session>;
  runAgent(session: Session, agent: string, input: unknown): Promise<string>;
  destroySession(session: Session): Promise<void>;
}

// Implementation pins to specific SDK version
class OpenCodeKernelAdapter implements KernelAdapter {
  constructor(private sdk: typeof import("@opencode/sdk")) {}
  // ... wraps SDK calls
}
```

> [!TIP]
> Pin to a specific `@opencode/sdk` version in `package.json`. If the SDK API changes, only `OpenCodeKernelAdapter` needs updating — the harness and committer remain stable.

---

## 15. Addendum: Comprehensive Trace Events

| Event | Trigger | Payload |
|-------|---------|---------|
| `kernel_invoked` | Kernel receives input | `{ job_id, capability_count }` |
| `navigator_started` | Traversal begins | `{ intent, candidate_count }` |
| `navigator_completed` | Ranked cards returned | `{ selected_count, top_card_id }` |
| `planner_started` | Frontier inference starts | `{ model, token_budget }` |
| `planner_completed` | EffectDAG produced | `{ plan_id, step_count }` |
| `preflight_ok` | All DAG references valid | `{ checks: string[] }` |
| `preflight_fail` | Validation error | `{ error, failed_check }` |
| `step_started` | Committer begins a step | `{ step_id, action, capability_id }` |
| `step_completed` | Step finishes | `{ step_id, duration_ms, success }` |
| `approval_requested` | `requires_approval` step | `{ step_id, surface_id }` |
| `approval_received` | User responds | `{ step_id, decision }` |
| `jj_committed` | State snapshot taken | `{ commit_hash, files_changed }` |
| `run_completed` | All steps done | `{ plan_id, total_duration_ms, valence }` |
| `run_failed` | Fatal error | `{ plan_id, error, failed_step_id }` |
