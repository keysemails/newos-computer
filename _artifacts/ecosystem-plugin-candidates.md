# OpenCode Ecosystem Plugin Candidates — Meta-Planner Fit Analysis

**Date:** 2026-02-17  
**Goal:** Identify existing plugins that cover our needs so we don't build from scratch.

---

## TL;DR — What We Need vs What Already Exists

| Need | Best Candidate Plugin | Fit | Build or Configure? |
|------|----------------------|-----|---------------------|
| **Parallel execution** | **@openspoon/subtask2** | ✅ Direct | Configure |
| **Sound effects** | **opencode-notificator** | ✅ Direct | Configure |
| **Background/async tasks** | **opencode-background-agents** | ✅ Direct | Configure |
| **Token streaming / instant feedback** | *OpenCode SDK native* | ✅ Direct | Configure (event.subscribe) |
| **Multi-agent orchestration** | **oh-my-opencode** (reference only) | ⚠️ Too opinionated | Extract patterns, don't install |
| **Deterministic DAG annotation** | *No candidate* | ❌ | Build (pure function, ~50 LOC) |

> [!IMPORTANT]
> **3 out of 5 needs can be met by installing existing plugins with zero custom code.**
> Only the deterministic meta-planner `annotateDAG()` function needs to be built — and it's ~50 lines of pure graph logic.

---

## Candidate 1: `@openspoon/subtask2` — Parallel Execution

**Repository:** [spoons-and-mirrors/subtask2](https://github.com/spoons-and-mirrors/subtask2)  
**What it does:** Replaces OpenCode's `/command` handler with a richer one that supports:
- `parallel:` — run subtasks concurrently
- `loop:` — repeat until a condition is met  
- `return:` — chain prompts and commands sequentially
- `{as:name}` + `$RESULT[name]` — capture and reference subtask outputs

**Why it fits:**

The `parallel:` syntax is exactly what our Committer needs. Instead of building custom `Promise.all()` logic, subtask2 lets us define parallel execution **declaratively** in command frontmatter:

```yaml
subtask: true
parallel:
  - /execute-step s1
  - /execute-step s2
return:
  - /execute-step s3
---
Execute the EffectDAG steps for layer 0.
```

This runs `s1` and `s2` concurrently, then chains `s3` after both complete — which is exactly the layer-based execution model from our meta-planner spec.

**What it covers from the spec:**
- ✅ Parallel layer execution (Section 4 of meta-planner spec)
- ✅ Sequential chaining via `return:` (Section 4.2 sequential strategy)
- ✅ Conditional looping via `loop:` (useful for retry/approval loops)
- ✅ Result passing via `$RESULT[name]` (DAG step output forwarding)

**What it doesn't cover:**
- ❌ Streaming feedback policy (no concept of `feedback_policy`)
- ❌ Deterministic DAG analysis (still need `annotateDAG()` to generate the parallel plan)

**Caveat:** The `parallel` feature requires [OpenCode PR #6478](https://github.com/sst/opencode/pull/6478). Check if this is merged in v1.1.36.

**Install:**
```json
{ "plugins": ["@openspoon/subtask2@latest"] }
```

---

## Candidate 2: `opencode-notificator` — Sound Effects

**Repository:** [panta82/opencode-notificator](https://github.com/panta82/opencode-notificator)  
**What it does:** Desktop notifications + sound effects triggered by OpenCode events:
- Plays a sound on `session.idle` (generation completed)
- Plays a sound on `permission.ask` (agent requests approval)
- Uses `afplay` on macOS (no dependencies needed)
- Supports custom sounds: drop `.mp3/.wav/.ogg/.m4a` into `~/.config/opencode/plugin/notificator-sounds/`
- Auto-assigns unique sounds per project via `fileSeed` hashing

**Why it fits:**

This is **exactly** the sound effects system we described in Section 6.3 of the meta-planner spec, already built and working. We just need to:
1. Install it
2. Drop our custom newOS sounds (prompt accepted, phase transition, success, error) into the sounds directory
3. Optionally extend with additional event hooks

**What it covers from the spec:**
- ✅ Sound on job accepted (map to `session.created` or custom event)
- ✅ Sound on completion (`session.idle`)
- ✅ Sound on error (`session.error` — may need to add this hook)
- ✅ Sound on approval request (`permission.ask`)
- ✅ Custom sound files (our own audio assets)
- ✅ macOS native `afplay` — zero dependencies

**What it doesn't cover:**
- ❌ Per-step sounds (only fires on session-level events, not per tool execution)
- ❌ Web Audio API synthesis (uses file playback, not synthesized tones)

**Gap mitigation:** We can fork/extend to add `tool.execute.after` hooks for per-step sounds, or accept session-level sounds as sufficient for v1.

**Config:**
```jsonc
// ~/.config/opencode/plugin/notificator.jsonc
{
  "enabled": true,
  "showDesktopNotification": { "enabled": true },
  "playSound": { "enabled": true, "file": "newos-ding.mp3" }
}
```

---

## Candidate 3: `opencode-background-agents` — Async Delegation

**Repository:** [kdcokenny/opencode-background-agents](https://github.com/kdcokenny/opencode-background-agents)  
**What it does:** Adds `delegate()`, `delegation_read()`, `delegation_list()` tools that spawn background read-only agents in separate processes. Results persist to disk as markdown.

**Why it fits:**

For `DELEGATE_AGENT` steps in our EffectDAG, this provides the exact "fire-and-forget" pattern we need. The gateway worker can delegate research/planning subtasks without blocking the main session.

**What it covers from the spec:**
- ✅ Async agent delegation (Section 6.2 of meta-planner spec)
- ✅ Result persistence (survives compaction)
- ✅ Non-blocking execution

**What it doesn't cover:**
- ❌ Write access (read-only agents — but this aligns with our "Planner has no disk write access" invariant)
- ❌ Real-time streaming feedback (results are batch, not streamed)

**Install:**
```bash
# Via OCX
ocx registry add https://registry.kdco.dev --name kdco
ocx add kdco/background-agents
```

---

## Candidate 4: `oh-my-opencode` — Multi-Agent Architecture (Reference Only)

**Repository:** [code-yeongyu/oh-my-opencode](https://github.com/code-yeongyu/oh-my-opencode)

> [!WARNING]
> **Do NOT install this directly.** It's a complete takeover of the agent architecture (replaces default agent, overrides prompts, injects 7 opinionated sub-agents). This would **conflict with our Core pipeline** which has its own Navigator/Planner/Synthesizer.

**What to extract instead:**
- **Background task pattern**: It spawns subagents in parallel to map codebase territory — same pattern as our parallel layer execution
- **Todo Continuation Enforcer**: Forces the agent to finish incomplete work — useful for our self-healing DAG execution if a step fails
- **Hook system**: 25+ built-in hooks — study their `PostToolUse` hook for our `tool.execute.after` feedback events
- **Async agents config**: Concurrency limits per provider/model — relevant for our `max_concurrency` setting

**Absorption via Plugin Absorption Rule (Architecture doc §7):**
- Background agent pattern → `Controls/skills/`
- Todo enforcement pattern → `Controls/skills/`  
- Hook patterns → study for our `newos-feedback` plugin design

---

## Candidate 5: `micode` — RPI Workflow (Reference Only)

**Repository:** [vtemian/micode](https://github.com/vtemian/micode)

**Relevant patterns:**
- **Parallel executor**: Uses "fire-and-check" pattern with 10-20 concurrent micro-tasks in git worktrees
- **AST tools** (`ast_grep_search`, `ast_grep_replace`): Syntax-aware code editing — useful as a future Controls tool
- **Ledger system**: `thoughts/ledgers/CONTINUITY_{session}.md` for cross-session context — similar to our Store traces

**Absorption:**
- AST tools → `Controls/tools/ast-grep.tool.md`
- Ledger pattern → reference for Store/Stream improvements
- Fire-and-check parallel → absorbed by subtask2's `parallel:` + `loop:until:` combo

---

## Candidate 6: OpenCode SDK Native Features (Not a plugin)

Already documented in [opencode-native-features-audit.md](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/_artifacts/opencode-native-features-audit.md).

**Key APIs that cover spec needs:**

| SDK Feature | Spec Requirement Covered |
|------------|--------------------------|
| `event.subscribe()` → `message.part.updated` | Token streaming to A2UI |
| `session.idle` / `session.error` events | Session lifecycle feedback |
| `tool.execute.before` / `tool.execute.after` | Step-level execution events |
| `session.prompt()` with agent selection | Replace raw HTTP adapter |
| `prompt_async` (204 No Content) | Non-blocking job dispatch |
| `General` subagent | Built-in parallel execution |

---

## Recommended Configuration Stack

```json
{
  "plugin": [
    "opencode-gemini-auth@latest",
    "opencode-openai-codex-auth@latest",
    "@openspoon/subtask2@latest",
    "opencode-notificator@latest"
  ]
}
```

Plus install `opencode-background-agents` via OCX for async delegation.

### What This Stack Gives Us (Zero Custom Code)

| Spec Section | Covered By |
|-------------|------------|
| §4 Parallel layer execution | subtask2 `parallel:` |
| §4 Sequential chaining | subtask2 `return:` |
| §4 Conditional loops | subtask2 `loop:until:` |
| §6.1 Event streaming to A2UI | OpenCode native `event.subscribe()` |
| §6.2 Parallel subagent execution | background-agents `delegate()` |
| §6.3 Sound effects | notificator (+ custom sounds) |
| §7.1-7.4 Controls artifacts | Still need to create (skill/tool/component files) |

### What We Still Build

1. **`annotateDAG()` pure function** (~50 LOC) — deterministic graph analysis, no LLM
2. **`newos-feedback` plugin** — bridges OpenCode events to our `ws-bridge.ts` → A2UI
3. **Controls artifacts** — `dag-annotate` skill, `feedback-stream` skill, `opencode-session` tool, `execution-progress` A2UI component
4. **Thin SDK adapter** — replace raw HTTP calls in `adapter.ts` with `session.prompt()`

---

## Decision Matrix: Build vs Configure vs Extract

| Item | Decision | Rationale |
|------|----------|-----------|
| Parallel execution | **Configure** (subtask2) | Already built, tested, maintained |
| Sound effects | **Configure** (notificator) | Already built, macOS native |
| Async delegation | **Configure** (background-agents) | Already built, disk-persistent |
| Token streaming | **Configure** (SDK native) | Built into OpenCode core |
| DAG annotation | **Build** (~50 LOC) | Unique to our architecture, trivial to implement |
| Event bridge plugin | **Build** (~100 LOC) | Specific to our IPC (ws-bridge → A2UI) |
| Multi-agent orchestration | **Extract** (oh-my-opencode patterns) | Too opinionated to install directly |
| AST-aware editing | **Extract** (micode tools) | Future Controls tool, not urgent |
