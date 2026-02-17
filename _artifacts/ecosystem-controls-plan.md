# Ecosystem Plugin → Controls Registry Integration

Integrate capabilities from the OpenCode ecosystem analysis into the newOS Controls module as first-class artifacts (agents, tools, skills, triggers, models, a2ui components, workflows, programs). Each plugin's relevant capability is expressed as a Controls artifact file with proper YAML frontmatter, then registered in the corresponding `registry.md`.

---

## Proposed Changes

### Agents — 4 new `.agent.md` files

Source: **Oh-My-OpenCode** Sisyphus architecture + **Opencode Workspace** RBAC profiles.

#### [NEW] [oracle.agent.md](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Controls/agents/oracle.agent.md)
High-reasoning architectural advisor. Mapped to the most capable model (`gemini-2.5-pro` or `claude-sonnet`). Read-only—answers complex design questions without implementation noise.

#### [NEW] [librarian.agent.md](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Controls/agents/librarian.agent.md)
Context retrieval specialist. Reads docs, summarises findings, prevents context saturation. `allowed_tools: [filesystem-read, web-search, ast-analyze]`.

#### [NEW] [reviewer.agent.md](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Controls/agents/reviewer.agent.md)
Read-only QA agent. Scans code for bugs, security issues, style violations. `allowed_tools: [filesystem-read, ast-analyze, git-worktree(list)]`. Cannot write files.

#### [NEW] [explorer.agent.md](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Controls/agents/explorer.agent.md)
Codebase topology mapper. Navigates the filesystem to build mental maps. `allowed_tools: [filesystem-read, ast-analyze, searchfs-query]`.

#### [MODIFY] [registry.md](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Controls/agents/registry.md)
Add 4 rows to the table.

---

### Tools — 6 new `.tool.md` files

Source: **websearch-cited**, **DCP**, **type-inject**, **opencode-pty**, **devcontainers**, **morph-fast-apply**.

#### [NEW] [web-search.tool.md](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Controls/tools/web-search.tool.md)
Cited web search. Returns results with inline citations and bibliography. Provider-agnostic (Google, OpenAI, OpenRouter).

#### [NEW] [context-prune.tool.md](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Controls/tools/context-prune.tool.md)
Distill/summarize tool outputs to replace raw data with concise summaries. Removes obsolete tool outputs and error traces.

#### [NEW] [type-inject.tool.md](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Controls/tools/type-inject.tool.md)
TypeScript/Svelte type lookup+injection. 5-tier priority budget. Barrel file detection.

#### [NEW] [pty-spawn.tool.md](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Controls/tools/pty-spawn.tool.md)
Persistent interactive terminal. Spawn background processes (servers, REPLs), send keystrokes, grep live output. Ring buffer (50k lines).

#### [NEW] [devcontainer-exec.tool.md](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Controls/tools/devcontainer-exec.tool.md)
Execute commands inside a devcontainer. Port management (13000+), shallow clones, ephemeral config overrides.

#### [NEW] [morph-fast-apply.tool.md](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Controls/tools/morph-fast-apply.tool.md)
High-speed lazy code merge via Morph Labs API. 10,500 tokens/sec. Handles `//... existing code...` markers.

#### [MODIFY] [registry.md](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Controls/tools/registry.md)
Add 6 rows.

---

### Skills — 6 new `SKILL.md` folders

Source: **Supermemory**, **Micode**, **Scheduler**, **Worktree**, **Skillful/Agent-Skills**.

#### [NEW] [memory-store/SKILL.md](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Controls/skills/memory-store/SKILL.md)
Cross-session vector memory. Store/recall user preferences, project context. Hooks into context compaction to persist pruned messages.

#### [NEW] [context-compact/SKILL.md](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Controls/skills/context-compact/SKILL.md)
Aggressive context compaction at 50% window usage. Summarizes and replaces old tool outputs with concise placeholders.

#### [NEW] [schedule-task/SKILL.md](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Controls/skills/schedule-task/SKILL.md)
Natural-language task scheduling. Translates "every morning at 8am" into launchd/cron jobs. Fire-and-forget headless execution.

#### [NEW] [worktree-lifecycle/SKILL.md](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Controls/skills/worktree-lifecycle/SKILL.md)
Orchestrates git-worktree create→work→merge/discard lifecycle with postCreate/preDelete hooks.

#### [NEW] [rpi-enforce/SKILL.md](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Controls/skills/rpi-enforce/SKILL.md)
Research-Plan-Implement phase gate. Blocks code generation until research + approved plan exist. Generates ARCHITECTURE.md and CODE_STYLE.md.

#### [NEW] [skill-load/SKILL.md](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Controls/skills/skill-load/SKILL.md)
On-demand skill loading. Scans skill directories by intent, loads matching skills into context. Saves tokens by lazy-loading.

#### [MODIFY] [registry.md](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Controls/skills/registry.md)
Add 6 rows.

---

### Triggers — 4 new `.trigger.md` files

Source: **Scheduler**, **Supermemory**, **Notificator**, gateway patterns.

#### [NEW] [cron-schedule.trigger.md](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Controls/triggers/cron-schedule.trigger.md)
Time-based recurring trigger. Maps to launchd on macOS. Fires headless jobs.

#### [NEW] [fs-watch.trigger.md](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Controls/triggers/fs-watch.trigger.md)
Filesystem change trigger. Watches paths with `@parcel/watcher`. Fires on create/modify/delete.

#### [NEW] [webhook-inbound.trigger.md](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Controls/triggers/webhook-inbound.trigger.md)
HTTP webhook trigger. Listens on gateway routes, fires jobs on POST payload match.

#### [NEW] [session-complete.trigger.md](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Controls/triggers/session-complete.trigger.md)
Post-session trigger. Fires gardener scan + memory persistence when a session commits.

#### [MODIFY] [registry.md](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Controls/triggers/registry.md)
Add 4 rows.

---

### Models — 3 new `.model.md` files

Source: **opencode-openai-codex-auth**, **opencode-gemini-auth**, **oh-my-opencode**.

#### [NEW] [gemini-2.5-pro.model.md](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Controls/models/gemini-2.5-pro.model.md)
Google Gemini 2.5 Pro. 1M context, thinking budgets (8k-32k). Accessible via Gemini Auth or Antigravity Auth.

#### [NEW] [gpt-5.2-codex.model.md](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Controls/models/gpt-5.2-codex.model.md)
OpenAI GPT-5.2 Codex. Reasoning effort variants (low→xhigh). Requires Plus/Pro subscription via Codex Auth.

#### [NEW] [o1-preview.model.md](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Controls/models/o1-preview.model.md)
OpenAI o1 deep-reasoning model. Best for Oracle-class architectural analysis.

#### [MODIFY] [registry.md](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Controls/models/registry.md)
Add 3 rows.

---

### A2UI Components — 4 new `.component.json` files

Source: **Plannotator**, **opencode-pty**, **DCP**, **Octto**.

#### [NEW] [plan-annotator.component.json](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Controls/a2ui/plan-annotator.component.json)
Visual plan annotation surface. Renders plans with markup tools, exports to notes apps.

#### [NEW] [terminal-monitor.component.json](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Controls/a2ui/terminal-monitor.component.json)
Live PTY output viewer. WebSocket-streamed terminal with 50k-line ring buffer.

#### [NEW] [context-usage.component.json](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Controls/a2ui/context-usage.component.json)
Token usage and pruning visualizer. Shows context window fill, pruned items, protected tools.

#### [NEW] [brainstorm-form.component.json](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Controls/a2ui/brainstorm-form.component.json)
Interactive brainstorming GUI. Radio buttons, checkboxes, sliders for structured Q&A.

#### [MODIFY] [registry.md](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Controls/a2ui/registry.md)
Add 4 rows.

---

### Workflows — 2 new `.workflow.md` files

Source: **Micode** RPI, **Oh-My-OpenCode** review loop.

#### [NEW] [rpi-lifecycle.workflow.md](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Controls/workflows/rpi-lifecycle.workflow.md)
Full Research→Plan→Implement cycle with phase gates and artifact persistence.

#### [NEW] [code-review.workflow.md](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Controls/workflows/code-review.workflow.md)
Branch→Review→Merge pipeline. Worktree isolation, reviewer agent scan, approval card, merge or discard.

#### [MODIFY] [registry.md](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Controls/workflows/registry.md)
Add 2 rows.

---

### Programs — 2 new program artifacts

Source: **Micode** AST tools.

#### [NEW] [ast-grep-search/](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Controls/programs/ast-grep-search/)
AST-aware pattern search script. Uses tree-sitter to match syntactic patterns.

#### [NEW] [ast-grep-replace/](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Controls/programs/ast-grep-replace/)
AST-aware pattern replace script. Structure-aware refactoring without regex breakage.

#### [MODIFY] [registry.md](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Controls/programs/registry.md)
Add 2 rows.

---

## Verification Plan

### Structural Validation (automated)

```bash
# 1. Verify every artifact file has valid YAML frontmatter
for f in $(find newOS/Controls/{agents,tools,triggers,models,workflows,programs} -name '*.md' ! -name 'registry.md'); do
  head -1 "$f" | grep -q '^---' || echo "MISSING FRONTMATTER: $f"
done

# 2. Verify every skill folder has a SKILL.md
for d in newOS/Controls/skills/*/; do
  [ -f "$d/SKILL.md" ] || echo "MISSING SKILL.md: $d"
done

# 3. Verify every a2ui component is valid JSON
for f in newOS/Controls/a2ui/*.component.json; do
  python3 -c "import json; json.load(open('$f'))" 2>&1 || echo "INVALID JSON: $f"
done

# 4. Count artifacts per registry and compare to table rows
echo "=== Artifact Counts ==="
echo "Agents:    $(ls newOS/Controls/agents/*.agent.md 2>/dev/null | wc -l)"
echo "Tools:     $(ls newOS/Controls/tools/*.tool.md 2>/dev/null | wc -l)"
echo "Skills:    $(ls -d newOS/Controls/skills/*/SKILL.md 2>/dev/null | wc -l)"
echo "Triggers:  $(ls newOS/Controls/triggers/*.trigger.md 2>/dev/null | wc -l)"
echo "Models:    $(ls newOS/Controls/models/*.model.md 2>/dev/null | wc -l)"
echo "A2UI:      $(ls newOS/Controls/a2ui/*.component.json 2>/dev/null | wc -l)"
echo "Workflows: $(ls newOS/Controls/workflows/*.workflow.md 2>/dev/null | wc -l)"
echo "Programs:  $(ls -d newOS/Controls/programs/*/README.md 2>/dev/null | wc -l)"
```

### Manual Verification
- Open any registry.md and confirm the table rows match the actual artifact files on disk
- Spot-check 2-3 artifact frontmatter fields for correctness
