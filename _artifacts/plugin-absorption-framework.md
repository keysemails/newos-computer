# Plugin Absorption Framework

External plugins are not installed as plugins. They are **decomposed** into capabilities the system already understands.

## The Absorption Rule

Every external contribution must fit one of these slots:

| Slot | Format | Location | Discoverable via |
|------|--------|----------|-----------------|
| **Tool** | `.tool.md` / `.json` | `Controls/tools/` or `Store/Artifacts/tools/` | `searchfs(kind: "tool")` |
| **Skill** | `.skill.md` | `Controls/skills/` or `Store/Artifacts/Skills/` | `searchfs(kind: "skill")` |
| **Agent** | `.agent.md` | `Controls/agents/` or `Store/Artifacts/Agents/` | `searchfs(kind: "agent")` |
| **Flow** | `.flow.md` | `Store/Artifacts/Flows/` | `searchfs(kind: "plan")` |
| **UI Component** | `.json` | `Controls/a2ui/` | `searchfs(kind: "a2ui-component")` |

If a plugin tries to replace the Harness, Gateway, or Pipeline — **reject it**. Those are Core.

## Plugin Decomposition

### Oh-My-OpenCode → 2 useful extractions

| Feature | Absorb as | Why |
|---------|-----------|-----|
| Parallel step execution | **Skill**: `parallel-executor.skill.md` | Committer can invoke this skill when DAG steps have no dependencies |
| Multi-model routing | **Skill**: `model-router.skill.md` | Navigator selects model per-step based on task complexity |
| ~~Sisyphus orchestrator~~ | **Reject** | Competes with Harness |
| ~~Session management~~ | **Reject** | We have Store/Stream |

### Opencode Workspace → 1 useful extraction

| Feature | Absorb as | Why |
|---------|-----------|-----|
| Git worktree isolation | **Tool**: `git-worktree.tool.md` | Committer uses this tool for safe file writes in branches |
| ~~16-component orchestration~~ | **Reject** | Competes with pipeline |

### Micode → 1 useful extraction

| Feature | Absorb as | Why |
|---------|-----------|-----|
| AST-aware code analysis | **Tool**: `ast-analyze.tool.md` | Navigator uses for precise code understanding |
| ~~Brainstorm-Plan-Implement~~ | **Reject** | We already have Navigator→Planner→Committer |

### Subtask2 → 2 useful extractions

| Feature | Absorb as | Why |
|---------|-----------|-----|
| Inter-agent message bus | **Skill**: `agent-broadcast.skill.md` | Gardener ↔ Harness async communication |
| Task claiming/approval | **UI Component**: `approval-card.json` | A2UI component for human-in-the-loop |
| ~~Orchestration system~~ | **Reject** | Competes with pipeline |

## Decision Flowchart

```
Does this feature exist in Core?
├─ Yes → Reject (don't touch Core)
├─ No → Does it replace orchestration?
│       ├─ Yes → Reject (competes with Harness)
│       └─ No → Is it an atomic operation?
│               ├─ Yes → Tool
│               └─ No → Is it a composed workflow?
│                       ├─ Yes → Skill or Flow  
│                       └─ No → Is it a persistent role?
│                               ├─ Yes → Agent
│                               └─ No → Is it a UI element?
│                                       ├─ Yes → A2UI Component
│                                       └─ No → Reject
```

## Where Absorbed Features Live

- **Universal** (always available) → `Controls/` — you curate these manually
- **Cultivated** (grown from experience) → `Store/Artifacts/` — Gardener manages these

The indexer sees both. The Navigator discovers both. The Planner uses both. No code changes needed.
