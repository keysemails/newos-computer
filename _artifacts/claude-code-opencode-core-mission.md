# Claude Code Mission: Build the OpenCode Core Module

## Objective
Build the **entire OpenCode Core module** (the Cognitive Kernel) for newOS. This includes:
1. The directory scaffold (`~/newOS/Core/opencode-kernel/`)
2. The OpenCode configuration (`opencode.json`)
3. The job intake harness (`harness.ts`)
4. The deterministic Committer (`committer.ts`)
5. The `ralph-rlm` plugin (`plugins/ralph-rlm.ts`)
6. All Zod schemas (`schemas.ts`)
7. Agent prompt files (`navigator.agent.md`, `planner.agent.md`, `synthesizer.agent.md`)
8. The `launchd` plist for daemon supervision
9. The bootstrap/setup script
10. Interface skill files for `job-intake`, `session-commit`, `ui-render`, `ui-respond`
11. Verification that everything compiles and passes schema validation

**Do NOT stop until every acceptance criterion passes.**

---

## System Context

- **OS**: macOS
- **Runtime**: Bun (at `~/.bun/bin/bun`)
- **VCS**: Jujutsu (`jj`) at `/opt/homebrew/bin/jj`
- **Workspace**: `~/newOS/` already exists with `.jj` repo init
- **Controls module**: Already exists at `~/newOS/Controls/` with agents, models, skills, a2ui, tools
- **Controls MCP server**: Scaffold exists at `~/newOS/Core/controls-mcp/` (partially built)
- **`~/newOS/Core/opencode-kernel/` does NOT exist yet** — you must create it
- **Interface skills**: Draft SKILL.md files available in the workspace at `_artifacts/skills/` for `job-intake`, `session-commit`, `ui-render`, `ui-respond` — use as reference

---

## Phase 1: Directory Scaffold

### 1.1 Create the opencode-kernel directory tree

```
~/newOS/Core/opencode-kernel/
├── package.json
├── tsconfig.json
├── opencode.json           # OpenCode configuration (agents, perms, MCP)
├── harness.ts              # Job intake: receives JobEnvelope → starts session
├── committer.ts            # Executes EffectDAG, jj commit, trace write
├── schemas.ts              # All Zod schemas
├── plugins/
│   └── ralph-rlm.ts        # Reinforcement Learning from Memory plugin
└── agents/
    ├── navigator.agent.md   # Qwen 1.5B traversal agent
    ├── planner.agent.md     # Frontier model planning agent
    └── synthesizer.agent.md # Output synthesis agent
```

### 1.2 Create supporting directories
```bash
mkdir -p ~/.newos/run
mkdir -p ~/.newos/logs
```

---

## Phase 2: Schemas (`schemas.ts`)

Define ALL Zod schemas. These are the contracts that bind everything together.

```typescript
import { z } from "zod";

// === Job Envelope (inbound from Gateway) ===
export const JobEnvelopeSchema = z.object({
  job_id: z.string().uuid(),
  intent: z.string().min(1),
  context: z.object({
    domain: z.string().optional(),
    goal: z.string().optional(),
    project: z.string().optional(),
    space: z.string().optional(),
  }).optional(),
  priority: z.enum(["low", "normal", "high", "urgent"]).default("normal"),
  created_at: z.number(),
  source: z.enum(["voice", "text", "api", "trigger"]).default("text"),
});
export type JobEnvelope = z.infer<typeof JobEnvelopeSchema>;

// === EffectDAG (output of Planner) ===
export const EffectStepSchema = z.object({
  step_id: z.string(),
  action: z.enum(["EXECUTE_TOOL", "WRITE_FILE", "RENDER_UI", "DELEGATE_AGENT"]),
  capability_id: z.string(),
  params: z.record(z.any()).optional(),
  depends_on: z.array(z.string()).default([]),
  requires_approval: z.boolean().default(false),
});
export type EffectStep = z.infer<typeof EffectStepSchema>;

export const EffectDAGSchema = z.object({
  dag_id: z.string().uuid(),
  intent: z.string(),
  steps: z.array(EffectStepSchema).min(1),
  created_at: z.number(),
});
export type EffectDAG = z.infer<typeof EffectDAGSchema>;

// === Navigator Output ===
export const CapabilityScoreSchema = z.object({
  id: z.string(),
  score: z.number().min(0).max(1),
  reason: z.string(),
});

export const NavigatorOutputSchema = z.object({
  shortlist: z.array(CapabilityScoreSchema).max(5),
  search_time_ms: z.number(),
});
export type NavigatorOutput = z.infer<typeof NavigatorOutputSchema>;

// === Session ===
export const SessionSchema = z.object({
  id: z.string().uuid(),
  job: JobEnvelopeSchema,
  spacePath: z.string(),
  startedAt: z.number(),
  status: z.enum(["navigating", "planning", "committing", "completed", "failed"]),
});
export type Session = z.infer<typeof SessionSchema>;

// === Commit Result ===
export const StepResultSchema = z.object({
  step_id: z.string(),
  success: z.boolean(),
  output: z.any().optional(),
  error: z.string().optional(),
  duration_ms: z.number(),
});
export type StepResult = z.infer<typeof StepResultSchema>;

export const CommitResultSchema = z.object({
  session_id: z.string(),
  steps: z.array(StepResultSchema),
  total_duration_ms: z.number(),
  jj_commits: z.array(z.string()),
});
export type CommitResult = z.infer<typeof CommitResultSchema>;

// === Trace Entry ===
export const TraceEntrySchema = z.object({
  timestamp: z.number(),
  session_id: z.string(),
  step_id: z.string(),
  action: z.string(),
  capability_id: z.string(),
  status: z.enum(["completed", "failed", "skipped"]),
  duration_ms: z.number(),
  jj_commit_hash: z.string(),
  error: z.string().nullable(),
});
export type TraceEntry = z.infer<typeof TraceEntrySchema>;

// === UI Patch (outbound to A2UI) ===
export const UIPatchSchema = z.object({
  type: z.literal("UI_PATCH"),
  surface_id: z.string(),
  patch: z.array(z.object({
    op: z.enum(["add", "replace", "remove", "test"]),
    path: z.string(),
    value: z.any().optional(),
  })),
  interactive: z.boolean().default(false),
});
export type UIPatch = z.infer<typeof UIPatchSchema>;

// === UI Event (inbound from A2UI) ===
export const UIEventSchema = z.object({
  type: z.literal("UI_EVENT"),
  surface_id: z.string(),
  action: z.enum(["APPROVE_COMMIT", "REJECT", "FORM_SUBMIT"]),
  payload: z.record(z.any()).optional(),
});
export type UIEvent = z.infer<typeof UIEventSchema>;

// === Permission ===
export type Permission = "allow" | "ask" | "deny";

// === OpenCode Config (subset we care about) ===
export const OpenCodeConfigSchema = z.object({
  default_agent: z.string(),
  agents: z.record(z.object({
    model: z.string(),
    description: z.string(),
    tools: z.array(z.string()),
    max_tokens: z.number().optional(),
    system_prompt_file: z.string(),
  })),
  permission: z.record(z.enum(["allow", "ask", "deny"])),
  tools: z.object({
    mcp: z.record(z.object({
      command: z.string(),
      args: z.array(z.string()),
      description: z.string(),
    })),
  }),
});
export type OpenCodeConfig = z.infer<typeof OpenCodeConfigSchema>;
```

---

## Phase 3: Harness (`harness.ts`)

The harness is the main entry point. It:
1. Binds to `~/.newos/run/gateway.sock` (Unix Domain Socket)
2. Receives `JobEnvelope` messages (JSONL)
3. Creates a session for each job
4. Runs the 3-phase pipeline: Navigate → Plan → Commit
5. Sends UI patches to `~/.newos/run/ui.sock`

```typescript
import { JobEnvelopeSchema, SessionSchema, type Session, type JobEnvelope } from "./schemas";
import { commitDAG } from "./committer";
import { randomUUID } from "crypto";
import { existsSync, mkdirSync } from "fs";

const NEWOS_ROOT = process.env.NEWOS_ROOT ?? `${process.env.HOME}/newOS`;
const GATEWAY_SOCK = `${process.env.HOME}/.newos/run/gateway.sock`;
const UI_SOCK = `${process.env.HOME}/.newos/run/ui.sock`;

// Ensure runtime directories exist
for (const dir of [`${process.env.HOME}/.newos/run`, `${process.env.HOME}/.newos/logs`]) {
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
}

// Remove stale socket if exists
try { require("fs").unlinkSync(GATEWAY_SOCK); } catch {}

console.error(`[opencode-kernel] Starting harness...`);
console.error(`[opencode-kernel] NEWOS_ROOT=${NEWOS_ROOT}`);
console.error(`[opencode-kernel] Listening on ${GATEWAY_SOCK}`);

// Active sessions map
const sessions = new Map<string, Session>();

// Gateway socket server — receives JobEnvelopes
const server = Bun.listen({
  unix: GATEWAY_SOCK,
  socket: {
    async data(socket, data) {
      const raw = data.toString().trim();
      if (!raw) return;

      // Parse each line as a separate JobEnvelope (JSONL)
      for (const line of raw.split("\n")) {
        try {
          const parsed = JSON.parse(line);
          const job = JobEnvelopeSchema.parse(parsed);
          console.error(`[opencode-kernel] Received job: ${job.job_id} intent="${job.intent}"`);
          await handleJob(job);
        } catch (err) {
          console.error(`[opencode-kernel] Invalid job envelope:`, err);
        }
      }
    },
    open(socket) {
      console.error(`[opencode-kernel] Gateway connection established`);
    },
    close(socket) {
      console.error(`[opencode-kernel] Gateway connection closed`);
    },
    error(socket, error) {
      console.error(`[opencode-kernel] Socket error:`, error);
    },
  },
});

async function handleJob(job: JobEnvelope): Promise<void> {
  const sessionId = randomUUID();
  const spacePath = job.context?.space
    ? `${NEWOS_ROOT}/Store/${job.context.space}`
    : `${NEWOS_ROOT}/Store/default`;

  // Ensure space dir and traces subdir exist
  const tracesDir = `${spacePath}/traces`;
  if (!existsSync(tracesDir)) mkdirSync(tracesDir, { recursive: true });

  const session: Session = {
    id: sessionId,
    job,
    spacePath,
    startedAt: Date.now(),
    status: "navigating",
  };
  sessions.set(sessionId, session);

  try {
    // Phase 1: NAVIGATE
    console.error(`[opencode-kernel] [${sessionId}] Phase 1: NAVIGATE`);
    session.status = "navigating";
    const navigatorOutput = await navigate(session);

    // Phase 2: PLAN
    console.error(`[opencode-kernel] [${sessionId}] Phase 2: PLAN`);
    session.status = "planning";
    const dag = await plan(session, navigatorOutput);

    // Phase 3: COMMIT
    console.error(`[opencode-kernel] [${sessionId}] Phase 3: COMMIT`);
    session.status = "committing";
    const result = await commitDAG(dag, session);

    session.status = "completed";
    console.error(`[opencode-kernel] [${sessionId}] Completed: ${result.steps.length} steps, ${result.total_duration_ms}ms`);
  } catch (err) {
    session.status = "failed";
    console.error(`[opencode-kernel] [${sessionId}] Failed:`, err);
  } finally {
    sessions.delete(sessionId);
  }
}

// Phase 1: Navigate
// In production, this calls OpenCode with the navigator agent.
// For now, this is a stub that calls searchfs directly via MCP.
async function navigate(session: Session) {
  const start = Date.now();
  // TODO: Replace with OpenCode SDK call using navigator agent
  // For now, return a mock shortlist
  console.error(`[opencode-kernel] [${session.id}] Navigator: searching for "${session.job.intent}"`);

  return {
    shortlist: [],
    search_time_ms: Date.now() - start,
  };
}

// Phase 2: Plan
// In production, this calls OpenCode with the planner agent.
// For now, this is a stub.
async function plan(session: Session, navigatorOutput: any) {
  // TODO: Replace with OpenCode SDK call using planner agent
  console.error(`[opencode-kernel] [${session.id}] Planner: building EffectDAG for "${session.job.intent}"`);

  return {
    dag_id: randomUUID(),
    intent: session.job.intent,
    steps: [],
    created_at: Date.now(),
  };
}

console.error(`[opencode-kernel] Harness ready. Waiting for jobs...`);
```

**IMPORTANT**: The Navigator and Planner functions above are stubs. In the full system, they call OpenCode SDK to run the navigator and planner agents respectively. The stubs allow the harness to start, bind to the socket, and process job envelopes end-to-end without requiring LLM API keys.

---

## Phase 4: Committer (`committer.ts`)

The deterministic execution engine. No LLM — pure TypeScript logic.

```typescript
import {
  type EffectDAG,
  type EffectStep,
  type Session,
  type StepResult,
  type CommitResult,
  type Permission,
  type UIPatch,
  type UIEvent,
  UIEventSchema,
  EffectDAGSchema,
  TraceEntrySchema,
} from "./schemas";
import { existsSync, mkdirSync } from "fs";

const NEWOS_ROOT = process.env.NEWOS_ROOT ?? `${process.env.HOME}/newOS`;
const UI_SOCK = `${process.env.HOME}/.newos/run/ui.sock`;

// === Permission Resolution ===
export function resolvePermission(
  action: EffectStep["action"],
  capabilityId: string,
  config?: any
): Permission {
  // 1. Check capability-specific override from config
  if (config?.permission) {
    const toolPerm = config.permission[`newos_${capabilityId}`];
    if (toolPerm) return toolPerm;
  }

  // 2. Check action-level default
  const actionMap: Record<string, Permission> = {
    "EXECUTE_TOOL": "ask",
    "WRITE_FILE": "ask",
    "RENDER_UI": "allow",
    "DELEGATE_AGENT": "ask",
  };
  return actionMap[action] ?? "deny";
}

// === Topological Sort ===
function topologicalSort(steps: EffectStep[]): EffectStep[] {
  const sorted: EffectStep[] = [];
  const visited = new Set<string>();
  const stepMap = new Map(steps.map(s => [s.step_id, s]));

  function visit(step: EffectStep) {
    if (visited.has(step.step_id)) return;
    visited.add(step.step_id);
    for (const depId of step.depends_on) {
      const dep = stepMap.get(depId);
      if (dep) visit(dep);
    }
    sorted.push(step);
  }

  for (const step of steps) visit(step);
  return sorted;
}

// === Jujutsu Integration ===
export async function jjCommit(message: string): Promise<string> {
  const cwd = NEWOS_ROOT;

  const proc = Bun.spawn(["jj", "commit", "-m", message], {
    cwd,
    stdout: "pipe",
    stderr: "pipe",
  });

  const exitCode = await proc.exited;
  if (exitCode !== 0) {
    const stderr = await new Response(proc.stderr).text();
    throw new Error(`jj commit failed: ${stderr}`);
  }

  // Get the commit hash for the trace
  const hashProc = Bun.spawn(
    ["jj", "log", "-r", "@-", "--no-graph", "-T", "commit_id"],
    { cwd, stdout: "pipe", stderr: "pipe" }
  );
  const hash = await new Response(hashProc.stdout).text();
  return hash.trim();
}

// === Trace Append ===
export async function appendTrace(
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
    error: result.error ?? null,
  };

  const tracesDir = `${session.spacePath}/traces`;
  if (!existsSync(tracesDir)) mkdirSync(tracesDir, { recursive: true });

  const tracePath = `${tracesDir}/trace.jsonl`;
  const existing = existsSync(tracePath)
    ? await Bun.file(tracePath).text()
    : "";
  await Bun.write(tracePath, existing + JSON.stringify(traceEntry) + "\n");
}

// === UI Patch Sending ===
async function sendUIPatch(patch: UIPatch): Promise<void> {
  try {
    const socket = await Bun.connect({
      unix: UI_SOCK,
      socket: {
        data() {},
        open(socket) {
          socket.write(JSON.stringify(patch) + "\n");
          socket.end();
        },
        close() {},
        error(_, err) {
          console.error(`[committer] UI socket error:`, err);
        },
      },
    });
  } catch (err) {
    console.error(`[committer] Could not connect to ui.sock — UI not available:`, err);
  }
}

// === Approval Request ===
async function requestApproval(step: EffectStep): Promise<boolean> {
  // Send UI_PATCH with approval surface
  const patch: UIPatch = {
    type: "UI_PATCH",
    surface_id: `approval-${step.step_id}`,
    patch: [{
      op: "add",
      path: "/components/-",
      value: {
        component: "confirm-dialog",
        props: {
          title: `Approve: ${step.action}`,
          description: `Capability: ${step.capability_id}`,
          actions: [
            { label: "Approve", action: "approve", variant: "primary" },
            { label: "Reject", action: "reject", variant: "danger" },
          ],
          details: step.params ?? {},
        },
      },
    }],
    interactive: true,
  };

  await sendUIPatch(patch);

  // TODO: In production, wait for UI_EVENT response on ui.sock
  // For now, auto-approve (stub)
  console.error(`[committer] [${step.step_id}] Auto-approving (stub mode)`);
  return true;
}

// === Step Execution ===
async function executeStep(step: EffectStep): Promise<StepResult> {
  const start = Date.now();
  try {
    // TODO: In production, dispatch to the appropriate tool via MCP
    // For now, log and succeed
    console.error(`[committer] Executing step ${step.step_id}: ${step.action} → ${step.capability_id}`);

    return {
      step_id: step.step_id,
      success: true,
      output: { message: `Executed ${step.action} on ${step.capability_id}` },
      duration_ms: Date.now() - start,
    };
  } catch (err: any) {
    return {
      step_id: step.step_id,
      success: false,
      error: err.message,
      duration_ms: Date.now() - start,
    };
  }
}

// === Main Commit Function ===
export async function commitDAG(dag: EffectDAG, session: Session): Promise<CommitResult> {
  // Validate DAG
  EffectDAGSchema.parse(dag);

  const results: StepResult[] = [];
  const jjCommits: string[] = [];
  const completedSteps = new Set<string>();
  const overallStart = Date.now();

  const sorted = topologicalSort(dag.steps);

  for (const step of sorted) {
    // 1. Wait for dependencies
    for (const depId of step.depends_on) {
      if (!completedSteps.has(depId)) {
        throw new Error(`Dependency ${depId} not completed for step ${step.step_id}`);
      }
    }

    // 2. Permission check
    const permission = resolvePermission(step.action, step.capability_id);
    if (permission === "deny") {
      console.error(`[committer] DENIED: ${step.action} on ${step.capability_id}`);
      results.push({
        step_id: step.step_id,
        success: false,
        error: "Permission denied",
        duration_ms: 0,
      });
      continue;
    }

    if (permission === "ask") {
      const approved = await requestApproval(step);
      if (!approved) {
        console.error(`[committer] REJECTED: ${step.action} on ${step.capability_id}`);
        results.push({
          step_id: step.step_id,
          success: false,
          error: "User rejected",
          duration_ms: 0,
        });
        continue;
      }
    }

    // 3. Execute
    const result = await executeStep(step);
    results.push(result);

    if (result.success) {
      // 4. Atomic commit
      try {
        const hash = await jjCommit(
          `session-${session.id}: ${step.action} ${step.capability_id}`
        );
        jjCommits.push(hash);

        // 5. Append trace
        await appendTrace(session, step, result, hash);
      } catch (err) {
        console.error(`[committer] jj commit failed for step ${step.step_id}:`, err);
        // Continue even if jj fails — trace the error
        await appendTrace(session, step, result, "no-commit");
      }

      completedSteps.add(step.step_id);
    }
  }

  return {
    session_id: session.id,
    steps: results,
    total_duration_ms: Date.now() - overallStart,
    jj_commits: jjCommits,
  };
}
```

---

## Phase 5: `ralph-rlm` Plugin (`plugins/ralph-rlm.ts`)

```typescript
/**
 * ralph-rlm — Reinforcement Learning from Memory
 *
 * OpenCode plugin that hooks into the Navigator's tool calls
 * to inject learned heuristic scores from the Cognitive LSP.
 *
 * Hook Points:
 * - onToolCall("searchfs"): Multiply relevance by cumulative_score
 * - onResponse: Log Navigator choices for future scoring
 * - onError: Feed negative signal back via trace-index
 */

// MCTS Scoring function
export function mctsScore(
  relevanceScore: number,
  cumulativeScore: number,
  daysSinceLastUse: number,
  lambda: number = 0.1
): number {
  const recencyDecay = Math.exp(-lambda * daysSinceLastUse);
  return relevanceScore * (1 + cumulativeScore) * recencyDecay;
}

// Plugin hooks interface (OpenCode plugin API)
export interface RalphRLMPlugin {
  name: string;
  version: string;

  onToolCall(toolName: string, args: any, result: any): Promise<any>;
  onResponse(agentId: string, response: any): Promise<void>;
  onError(agentId: string, error: Error): Promise<void>;
}

export function createRalphRLMPlugin(): RalphRLMPlugin {
  return {
    name: "ralph-rlm",
    version: "1.0.0",

    async onToolCall(toolName: string, args: any, result: any) {
      if (toolName !== "searchfs") return result;

      // After searchfs returns, re-score results using MCTS
      if (result?.results && Array.isArray(result.results)) {
        const rescored = result.results.map((r: any) => {
          const cumulative = r.cumulative_score ?? 0;
          const lastUsedAt = r.last_used_at ?? Date.now();
          const daysSince = (Date.now() - lastUsedAt) / (1000 * 60 * 60 * 24);

          return {
            ...r,
            original_score: r.relevance_score,
            relevance_score: mctsScore(
              r.relevance_score ?? 0.5,
              cumulative,
              daysSince
            ),
          };
        });

        // Re-sort by adjusted score
        rescored.sort((a: any, b: any) => b.relevance_score - a.relevance_score);

        return { ...result, results: rescored };
      }

      return result;
    },

    async onResponse(agentId: string, response: any) {
      if (agentId !== "navigator") return;

      // Log which capabilities the Navigator chose
      // This data feeds back into trace-index for future scoring
      console.error(`[ralph-rlm] Navigator selected:`, JSON.stringify(response));
    },

    async onError(agentId: string, error: Error) {
      // When a capability fails, we want to feed negative signal
      console.error(`[ralph-rlm] Error from ${agentId}:`, error.message);
      // TODO: Call trace-index MCP tool to update capability scores
    },
  };
}
```

---

## Phase 6: Agent Prompts

### `agents/navigator.agent.md`
```markdown
---
id: navigator
kind: agent
name: Navigator
model_ref: qwen-1.5b
allowed_tools: [newos_searchfs]
allowed_paths: ["~/newOS/Controls/"]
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
  { "id": "...", "score": 0.95, "reason": "..." }
]
```
```

### `agents/planner.agent.md`
```markdown
---
id: planner
kind: agent
name: Planner
model_ref: claude-sonnet
allowed_tools: [newos_searchfs]
allowed_paths: ["~/newOS/Controls/"]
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
Return a valid EffectDAG JSON object:
```json
{
  "dag_id": "uuid",
  "intent": "user's intent",
  "steps": [
    {
      "step_id": "step-1",
      "action": "EXECUTE_TOOL",
      "capability_id": "searchfs-query",
      "params": {},
      "depends_on": [],
      "requires_approval": false
    }
  ],
  "created_at": 1234567890
}
```
```

### `agents/synthesizer.agent.md`
```markdown
---
id: synthesizer
kind: agent
name: Synthesizer
model_ref: claude-sonnet
allowed_tools: []
allowed_paths: ["~/newOS/Controls/", "~/newOS/Store/"]
---

You are the Synthesizer. After the Committer has executed all steps
in the EffectDAG, you receive the execution results and produce
a final user-facing summary.

## Rules
1. Summarize what was accomplished in clear, natural language
2. Reference specific capabilities that were used
3. Mention any steps that were skipped or failed
4. If UI surfaces were rendered, describe what the user should see
5. Keep summaries concise — 2-3 sentences for simple tasks
6. You have NO write access — you are a pure synthesis function

## Output Format
Return a markdown string with the summary.
```

---

## Phase 7: OpenCode Configuration (`opencode.json`)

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
        "command": "/Users/sofianedelloue/.bun/bin/bun",
        "args": ["run", "/Users/sofianedelloue/newOS/Core/controls-mcp/server.ts"],
        "description": "newOS Controls capability index"
      }
    }
  }
}
```

---

## Phase 8: Interface Skills

Copy the 4 interface skill SKILL.md files into `~/newOS/Controls/skills/`:

### `~/newOS/Controls/skills/job-intake/SKILL.md`
Use the content from the `_artifacts/skills/job-intake/SKILL.md` draft. It should describe:
- **Name**: job-intake
- **Description**: Receives JobEnvelope from Gateway over `~/.newos/run/gateway.sock`
- **Transport**: Unix Domain Socket (JSONL)
- **Direction**: Gateway → Core (inbound)
- **Validation**: Zod `JobEnvelopeSchema.parse()`
- **Trace Events**: `job_received`, `job_validated`, `session_created`

### `~/newOS/Controls/skills/session-commit/SKILL.md`
Use the content from `_artifacts/skills/session-commit/SKILL.md`. It should describe:
- Committing session results: markdown summary, trace.jsonl, jj commit
- Direction: Core → Store

### `~/newOS/Controls/skills/ui-render/SKILL.md`
Use the content from `_artifacts/skills/ui-render/SKILL.md`. It should describe:
- Sending UI_PATCH via RFC 6902 JSON Patch over `ui.sock`
- Direction: Core → A2UI
- Interactive mode for blocking approval flows

### `~/newOS/Controls/skills/ui-respond/SKILL.md`
Use the content from `_artifacts/skills/ui-respond/SKILL.md`. It should describe:
- Receiving UI_EVENT from A2UI
- Direction: A2UI → Core
- Actions: APPROVE_COMMIT, REJECT, FORM_SUBMIT

**For each skill**: If a draft already exists in `_artifacts/skills/<name>/SKILL.md`, read it and copy it verbatim into the Controls directory. If no draft exists, write a complete SKILL.md from scratch following the same format.

---

## Phase 9: `package.json` and `tsconfig.json`

### `package.json`
```json
{
  "name": "newos-opencode-kernel",
  "version": "1.0.0",
  "type": "module",
  "scripts": {
    "start": "bun run harness.ts",
    "test": "bun test",
    "validate": "bun run validate.ts"
  },
  "dependencies": {
    "zod": "^3.24.0"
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
  "include": ["*.ts", "plugins/*.ts"],
  "exclude": ["node_modules", "dist"]
}
```

---

## Phase 10: `launchd` Plist

Create `~/Library/LaunchAgents/com.newos.opencode-kernel.plist`:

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
    <string>/Users/sofianedelloue/.bun/bin/bun</string>
    <string>run</string>
    <string>/Users/sofianedelloue/newOS/Core/opencode-kernel/harness.ts</string>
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
      <string>/Users/sofianedelloue/.newos/run/gateway.sock</string>
      <key>SockPathMode</key>
      <integer>384</integer>
    </dict>
  </dict>
  <key>StandardOutPath</key>
  <string>/Users/sofianedelloue/.newos/logs/opencode-kernel.out.log</string>
  <key>StandardErrorPath</key>
  <string>/Users/sofianedelloue/.newos/logs/opencode-kernel.err.log</string>
  <key>EnvironmentVariables</key>
  <dict>
    <key>NEWOS_ROOT</key>
    <string>/Users/sofianedelloue/newOS</string>
    <key>OPENCODE_CONFIG</key>
    <string>/Users/sofianedelloue/newOS/Core/opencode-kernel/opencode.json</string>
  </dict>
</dict>
</plist>
```

> **IMPORTANT**: All paths use the expanded home dir `/Users/sofianedelloue/` because launchd does NOT expand `~`.

---

## Phase 11: Validation Script (`validate.ts`)

Write a validation test that verifies schemas and basic functionality:

```typescript
import { describe, test, expect } from "bun:test";
import {
  JobEnvelopeSchema,
  EffectDAGSchema,
  NavigatorOutputSchema,
  UIPatchSchema,
  UIEventSchema,
  TraceEntrySchema,
  OpenCodeConfigSchema,
} from "./schemas";
import { resolvePermission, mctsScore } from "./committer";
import { mctsScore as pluginMctsScore } from "./plugins/ralph-rlm";
import { randomUUID } from "crypto";

describe("Schemas", () => {
  test("JobEnvelope validates correctly", () => {
    const valid = {
      job_id: randomUUID(),
      intent: "show me my photos from last week",
      context: { domain: "media", space: "personal" },
      priority: "normal",
      created_at: Date.now(),
      source: "voice",
    };
    expect(() => JobEnvelopeSchema.parse(valid)).not.toThrow();
  });

  test("JobEnvelope rejects empty intent", () => {
    const invalid = {
      job_id: randomUUID(),
      intent: "",
      created_at: Date.now(),
    };
    expect(() => JobEnvelopeSchema.parse(invalid)).toThrow();
  });

  test("EffectDAG validates correctly", () => {
    const dag = {
      dag_id: randomUUID(),
      intent: "test intent",
      steps: [{
        step_id: "step-1",
        action: "EXECUTE_TOOL",
        capability_id: "searchfs-query",
        depends_on: [],
        requires_approval: false,
      }],
      created_at: Date.now(),
    };
    expect(() => EffectDAGSchema.parse(dag)).not.toThrow();
  });

  test("EffectDAG rejects empty steps", () => {
    const invalid = {
      dag_id: randomUUID(),
      intent: "test",
      steps: [],
      created_at: Date.now(),
    };
    expect(() => EffectDAGSchema.parse(invalid)).toThrow();
  });

  test("UIPatch validates correctly", () => {
    const patch = {
      type: "UI_PATCH",
      surface_id: "main-output",
      patch: [{ op: "add", path: "/components/-", value: {} }],
      interactive: false,
    };
    expect(() => UIPatchSchema.parse(patch)).not.toThrow();
  });

  test("UIEvent validates correctly", () => {
    const event = {
      type: "UI_EVENT",
      surface_id: "approval-step-1",
      action: "APPROVE_COMMIT",
    };
    expect(() => UIEventSchema.parse(event)).not.toThrow();
  });

  test("TraceEntry validates correctly", () => {
    const entry = {
      timestamp: Date.now(),
      session_id: randomUUID(),
      step_id: "step-1",
      action: "EXECUTE_TOOL",
      capability_id: "searchfs-query",
      status: "completed",
      duration_ms: 42,
      jj_commit_hash: "abc123",
      error: null,
    };
    expect(() => TraceEntrySchema.parse(entry)).not.toThrow();
  });

  test("OpenCodeConfig validates correctly", () => {
    const config = {
      default_agent: "planner",
      agents: {
        navigator: {
          model: "qwen-1.5b",
          description: "test",
          tools: ["newos_searchfs"],
          max_tokens: 500,
          system_prompt_file: "agents/navigator.agent.md",
        },
      },
      permission: { edit: "deny", bash: "ask" },
      tools: {
        mcp: {
          "newos-controls": {
            command: "bun",
            args: ["run", "server.ts"],
            description: "test",
          },
        },
      },
    };
    expect(() => OpenCodeConfigSchema.parse(config)).not.toThrow();
  });
});

describe("Permission Resolution", () => {
  test("RENDER_UI is always allowed", () => {
    expect(resolvePermission("RENDER_UI", "any")).toBe("allow");
  });

  test("EXECUTE_TOOL defaults to ask", () => {
    expect(resolvePermission("EXECUTE_TOOL", "unknown")).toBe("ask");
  });

  test("Unknown action defaults to deny", () => {
    expect(resolvePermission("UNKNOWN" as any, "any")).toBe("deny");
  });
});

describe("MCTS Scoring", () => {
  test("Higher cumulative score increases final score", () => {
    const low = pluginMctsScore(0.8, 0.0, 0);
    const high = pluginMctsScore(0.8, 1.0, 0);
    expect(high).toBeGreaterThan(low);
  });

  test("Recency decay reduces score for old capabilities", () => {
    const recent = pluginMctsScore(0.8, 0.5, 0);
    const old = pluginMctsScore(0.8, 0.5, 30);
    expect(recent).toBeGreaterThan(old);
  });
});
```

---

## Phase 12: Verification

Run these checks **in order** and fix any failures before declaring done:

### 12.1 Install dependencies
```bash
cd ~/newOS/Core/opencode-kernel && bun install
```

### 12.2 Type check
```bash
cd ~/newOS/Core/opencode-kernel && bunx tsc --noEmit
```
Fix any TypeScript errors.

### 12.3 Run validation tests
```bash
cd ~/newOS/Core/opencode-kernel && bun test
```
All tests must pass.

### 12.4 Start harness (smoke test)
```bash
cd ~/newOS/Core/opencode-kernel && timeout 5 bun run harness.ts 2>&1 || true
```
Should print startup messages and bind to `gateway.sock` without errors.

### 12.5 File count verification
Verify ALL of these files exist:
- `opencode.json`
- `package.json`
- `tsconfig.json`
- `harness.ts`
- `committer.ts`
- `schemas.ts`
- `validate.ts` (test file)
- `plugins/ralph-rlm.ts`
- `agents/navigator.agent.md`
- `agents/planner.agent.md`
- `agents/synthesizer.agent.md`
- `~/Library/LaunchAgents/com.newos.opencode-kernel.plist`
- `~/newOS/Controls/skills/job-intake/SKILL.md`
- `~/newOS/Controls/skills/session-commit/SKILL.md`
- `~/newOS/Controls/skills/ui-render/SKILL.md`
- `~/newOS/Controls/skills/ui-respond/SKILL.md`

### 12.6 jj snapshot
```bash
cd ~/newOS && jj commit -m "OpenCode Core: initial kernel scaffold with harness, committer, schemas, agents, plugins"
```

---

## CRITICAL RULES

1. **Use Bun, not Node.** Use `Bun.spawn()`, `Bun.file()`, `Bun.write()`, `Bun.listen()`, `bun:test`
2. **Zod** for ALL validation — every schema must be validated at module boundaries
3. **All paths in launchd plist** must use expanded `/Users/sofianedelloue/` (no `~`)
4. **Do NOT use `cd` commands** — always use absolute paths or `cwd` parameter
5. **The harness uses Unix Domain Sockets** (`Bun.listen({ unix: ... })`) — NOT TCP
6. **Run `bun install` after creating package.json** — then verify the import works
7. **Run `bun test` after creating all files** — fix ALL failures before stopping
8. **Skills must have YAML frontmatter** with at minimum `name` and `description`
9. **Copy existing draft skills** from `_artifacts/skills/` when available — don't rewrite from scratch
10. **Commit with `jj`** after everything works

---

## Definition of Done

All 8 acceptance criteria from the PRD must pass:

1. ✅ **Headless start**: `bun run harness.ts` starts, binds to `gateway.sock`, waits for jobs
2. ✅ **Navigator traversal**: Sending an intent produces a ranked capability shortlist (stub mode OK)
3. ✅ **Planner output**: The Planner produces a valid `EffectDAG` (passes `EffectDAGSchema.parse()`)
4. ✅ **Permission enforcement**: Steps with `requires_approval: true` trigger approval flow
5. ✅ **Atomic commits**: Every mutation produces a `jj` commit with traceable hash
6. ✅ **Trace completeness**: Every session produces a `trace.jsonl`
7. ✅ **Crash recovery**: `launchd` plist configured with `KeepAlive` for auto-restart
8. ✅ **Pure reducer**: The Planner agent has no write/execute tools in its config
