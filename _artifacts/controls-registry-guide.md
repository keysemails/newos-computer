# Controls Registry Guide

How to add capabilities to newOS. For humans and Gardener agents.

---

## Glossary

| Term | Definition |
|------|-----------|
| **Capability** | Any discoverable artifact in Controls/ — a tool, skill, agent, model, program, workflow, trigger, or UI component |
| **CapabilityCard** | The indexed representation of a capability — parsed from frontmatter into the FTS5 search index |
| **Controls/** | The single library where ALL capabilities live (`~/newOS/Controls/`) |
| **Frontmatter** | YAML metadata block at the top of `.md` files, delimited by `---` |
| **Gardener** | Background daemon that extracts patterns from session traces and promotes new capabilities to Controls/ |
| **Promote** | The act of adding a new capability file to Controls/ — either by hand or via the Gardener |
| **Registry** | A `registry.md` file in each category folder that defines the contract for that capability type |
| **searchfs** | MCP tool that full-text searches the Controls/ index — the Navigator's primary discovery mechanism |
| **Kind** | The type classification of a capability: `agent`, `skill`, `tool`, `model`, `function`, `plan`, `trigger`, `a2ui-component` |

---

## Naming Conventions

### File Names

| Category | Pattern | Example |
|----------|---------|---------|
| Agents | `<slug>.agent.md` | `code-reviewer.agent.md` |
| Skills | `<slug>/SKILL.md` (folder) | `session-commit/SKILL.md` |
| Tools | `<slug>.tool.md` | `filesystem-read.tool.md` |
| Models | `<slug>.model.md` | `claude-sonnet.model.md` |
| Programs | `<slug>/` or `<slug>.ts` | `csv-parser/` |
| Workflows | `<slug>.flow.md` | `morning-briefing.flow.md` |
| Triggers | `<slug>.trigger.md` | `daily-sync.trigger.md` |
| A2UI | `<slug>.component.json` | `media-gallery.component.json` |

### Slug Rules

- **Lowercase** with hyphens: `my-capability` ✅ not `My_Capability` ❌
- **Descriptive verb-noun**: `filesystem-read`, `voice-ingest`, `session-commit`
- **No prefixes**: don't repeat the category — `read.tool.md` not `tool-read.tool.md`
- **Max 3 words**: `ast-code-analyze` ✅ not `advanced-recursive-ast-code-analyzer` ❌

### ID Rules

The `id` field in frontmatter must:
- Match the filename slug exactly: file `code-reviewer.agent.md` → `id: code-reviewer`
- Be globally unique across ALL categories
- Use only `[a-z0-9-]`

### Tag Conventions

Tags are free-form but prefer these namespaces:

| Prefix | Meaning | Example |
|--------|---------|---------|
| `domain:` | Life/work domain | `domain:engineering` |
| `interface:` | Which module this interfaces with | `interface:store` |
| `module:` | Which Core module uses this | `module:opencode-core` |
| (none) | General descriptor | `filesystem`, `voice`, `planning` |

---

## Category Specifications

---

### Agents (`Controls/agents/`)

**What:** Specialized sub-agents the Planner can delegate to via `DELEGATE_AGENT` actions.

> [!NOTE]
> Pipeline agents (Navigator, Planner, Synthesizer) live in **Core**, not here.
> This category is for specialized sub-agents that handle specific domains or tasks.

**Format:** `.agent.md` with YAML frontmatter

**Required fields:**

```yaml
---
id: code-reviewer          # unique slug
kind: agent                # always "agent"
name: Code Reviewer        # human-readable
description: >             # indexed for search
  Reviews code changes for quality, security, and style.
tags: [engineering, code-quality]
model_ref: claude-sonnet   # references a model in Controls/models/
allowed_tools: [newos_searchfs, filesystem-read]
allowed_paths: [/Users/sofianedelloue/newOS]
default_skills: [searchfs-query]
---
```

**Body:** System prompt for the LLM. This is what the model sees as its instructions.

**Real example:** [default-plan.agent.md](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Controls/agents/default-plan.agent.md)

```yaml
---
id: planner
kind: agent
name: Planner
description: Conservative planning agent that builds EffectDAGs from intents.
version: 1.0.0
tags: [planning, effect-dag]
model_ref: claude-sonnet
allowed_tools: [newos_searchfs]
allowed_paths: [/Users/sofianedelloue/newOS/Controls]
default_skills: [searchfs-query]
---
You are the Planner. Build minimal, safe EffectDAG plans from user intent
and ranked capabilities. Prefer existing skills over raw shell operations.
```

---

### Skills (`Controls/skills/`)

**What:** Composed workflows — the primary unit of intelligence growth. Skills combine multiple tools into higher-level actions.

**Format:** Folder containing `SKILL.md`

**Required fields:**

```yaml
---
name: image-resize         # human-readable (also used as ID)
description: >             # indexed for search
  Resizes images to specified dimensions using ImageMagick.
tags: [media, image, transform]
inputs:                    # expected input parameters
  source_path: string
  width: number
  height: number
outputs:                   # what it returns
  output_path: string
  original_size: string
  new_size: string
---
```

**Body:** Full documentation — purpose, when to use, what it does, trace events emitted.

**Real example:** [session-commit/SKILL.md](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Controls/skills/session-commit/SKILL.md) (155 lines)

**Minimal example for Gardener promotion:**

```markdown
---
name: screenshot-annotate
description: Takes a screenshot of a window and annotates it with arrows and text.
tags: [media, screenshot, annotation]
inputs:
  window_name: string
  annotations: array
outputs:
  filepath: string
---

# screenshot-annotate

## Purpose
Captures a window screenshot and overlays annotations.

## Steps
1. Use `screencapture -l <window_id>` to capture the window
2. Use ImageMagick to overlay arrow/text annotations
3. Save to `~/Desktop/annotated-<timestamp>.png`

## Trace Events Emitted
- `screenshot_captured` — window_name, filepath
- `annotation_applied` — annotation_count
```

---

### Tools (`Controls/tools/`)

**What:** Atomic operations. A tool does ONE thing with defined inputs and outputs.

**Format:** `.tool.md` with YAML frontmatter

**Required fields:**

```yaml
---
id: git-worktree           # unique slug
kind: tool                 # always "tool"
name: Git Worktree         # human-readable
description: >             # indexed for search
  Creates and manages git worktrees for isolated branch work.
tags: [git, isolation]
inputs:
  branch: string
  path: string
outputs:
  worktree_path: string
type: local                # local | remote | mcp
side_effects: [filesystem-write, git]
auth_required: false
safe_mode: Creates isolated directory only.
command: git worktree add
---
```

**Body:** Brief usage notes.

**Real example:** [filesystem-read.tool.md](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Controls/tools/filesystem-read.tool.md)

```yaml
---
id: filesystem-read
kind: tool
name: Filesystem Read
description: Read-only file and directory access tool.
version: 1.0.0
tags: [filesystem, read]
inputs:
  path: string
outputs:
  content: string
  entries: array
type: local
side_effects: [read]
auth_required: false
safe_mode: Read-only operation.
command: cat/ls
---
Use this tool for non-destructive file inspection.
```

---

### Models (`Controls/models/`)

**What:** LLM configuration cards. Define which models are available, their strengths, and routing hints.

**Format:** `.model.md` with YAML frontmatter

**Required fields:**

```yaml
---
id: claude-sonnet          # unique slug
kind: model                # always "model"
name: Claude Sonnet        # human-readable
description: >             # indexed for search
  Frontier planning model for EffectDAG synthesis.
tags: [frontier, planning]
provider: anthropic        # anthropic | ollama | openai | local
latency_tier: medium       # fast | medium | slow
cost_tier: expensive       # free | cheap | moderate | expensive
strengths: [reasoning, tool-planning, long-context]
constraints: [cost]
when_to_use: Use for initial planning and final synthesis.
---
```

**Body:** Brief model notes.

**Real example:** [claude-sonnet.model.md](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Controls/models/claude-sonnet.model.md)

> [!IMPORTANT]
> Only humans should promote model configs — the Gardener should not add models autonomously.

---

### Programs (`Controls/programs/`)

**What:** Reusable code snippets, functions, and scripts.

**Format:** Folder or single file with YAML frontmatter

**Required fields:**

```yaml
---
name: csv-to-json          # human-readable
description: >
  Converts CSV files to JSON arrays with header inference.
tags: [data, transform, csv]
language: typescript        # typescript | python | shell
inputs:
  filepath: string
outputs:
  json_array: array
---
```

**Body:** The executable code.

**Example (single file):**

```markdown
---
name: csv-to-json
description: Converts CSV files to JSON arrays with header inference.
tags: [data, transform, csv]
language: typescript
---

```typescript
import { readFileSync } from "node:fs";

export function csvToJson(filepath: string): Record<string, string>[] {
  const lines = readFileSync(filepath, "utf8").split("\n").filter(Boolean);
  const headers = lines[0].split(",").map(h => h.trim());
  return lines.slice(1).map(line => {
    const values = line.split(",");
    return Object.fromEntries(headers.map((h, i) => [h, values[i]?.trim()]));
  });
}
```​
```

---

### Workflows (`Controls/workflows/`)

**What:** Reusable multi-step execution plans — template EffectDAGs.

**Format:** `.flow.md` with YAML frontmatter

**Required fields:**

```yaml
---
name: deploy-project       # human-readable
description: >
  Standard deployment flow: test → build → stage → verify → promote.
tags: [deployment, ci-cd]
steps:
  - id: s1
    capability_id: run-tests
    action: EXECUTE_TOOL
    depends_on: []
  - id: s2
    capability_id: build-project
    action: EXECUTE_TOOL
    depends_on: [s1]
  - id: s3
    capability_id: deploy-staging
    action: EXECUTE_TOOL
    depends_on: [s2]
    requires_approval: true
---
```

**Body:** Documentation of when and how to use this flow.

---

### Triggers (`Controls/triggers/`)

**What:** Event-driven automation rules. When a condition is met, the system creates a job automatically.

**Format:** `.trigger.md` with YAML frontmatter

**Required fields:**

```yaml
---
name: morning-briefing
description: Generates a daily morning briefing at 7am.
tags: [automation, daily]
event: cron
schedule: "0 7 * * *"     # cron expression
action:
  agent_id: planner
  intent: "Generate my morning briefing"
policy:
  dedupe_key: morning-briefing
  max_concurrent: 1
---
```

> [!IMPORTANT]
> Only humans should create triggers — the Gardener should not create autonomous automation without approval.

---

### A2UI Components (`Controls/a2ui/`)

**What:** UI element definitions. JSON schemas that agents can render via `RENDER_UI` actions.

**Format:** `.component.json`

**Required fields:**

```json
{
  "id": "approval-card",
  "kind": "a2ui-component",
  "name": "Approval Card",
  "description": "Yes/No approval surface for human-in-the-loop decisions.",
  "tags": ["approval", "interactive"],
  "props": {
    "title": { "type": "string" },
    "description": { "type": "string" },
    "actions": { "type": "array", "items": { "type": "string" } }
  },
  "events": ["approve", "reject"]
}
```

**Real example:** [media-gallery.component.json](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Controls/a2ui/media-gallery.component.json)

```json
{
  "id": "media-gallery",
  "kind": "a2ui-component",
  "name": "Media Gallery",
  "description": "Responsive gallery for photos, videos, and audio items.",
  "tags": ["media", "gallery"],
  "props": {
    "items": { "type": "array" },
    "layout": { "type": "string", "enum": ["grid", "list", "masonry"], "default": "grid" }
  },
  "events": ["item-click"]
}
```

---

## How to Add Capabilities

### Human Promotion (Manual)

1. **Choose the category** — use the decision flowchart below
2. **Create the file** following that category's format
3. **Name it** using the [slug rules](#slug-rules), e.g. `my-new-skill`
4. **Write frontmatter** with all required fields from the category spec
5. **Drop it** in the right `Controls/<category>/` folder
6. **Wait ~1 second** — the indexer picks it up via `@parcel/watcher`
7. **Verify** — `searchfs(intent: "your description")` should return it

```bash
# Example: adding a new tool
cat > ~/newOS/Controls/tools/http-fetch.tool.md << 'EOF'
---
id: http-fetch
kind: tool
name: HTTP Fetch
description: Fetches a URL and returns the response body as text or JSON.
tags: [http, network, fetch]
inputs:
  url: string
  method: string
outputs:
  body: string
  status: number
type: local
side_effects: [network]
auth_required: false
safe_mode: Read-only HTTP GET by default.
command: curl
---
Use this tool to fetch web content.
EOF
```

### Gardener Promotion (Automatic)

The Gardener promotes capabilities by calling the `controls_promote` MCP tool:

```typescript
// Gardener detects a pattern: "users frequently resize images then upload"
// It creates a new skill:

await mcp.call("controls_promote", {
  relative_path: "skills/resize-and-upload/SKILL.md",
  artifact_content: `---
name: resize-and-upload
description: Resizes an image and uploads it to the specified destination.
tags: [media, image, upload]
inputs:
  source_path: string
  max_width: number
  destination: string
outputs:
  upload_url: string
---

# resize-and-upload

Combines image resizing with upload. Extracted from sessions
where users repeatedly resized then uploaded images.

## Steps
1. Invoke \`image-resize\` tool
2. Invoke \`http-upload\` tool with resized output
`
});
```

After promotion, the indexer auto-rescans and the new skill becomes immediately discoverable.

### Decision Flowchart

```
What are you adding?
│
├─ A single atomic operation with defined I/O?
│  └─ → Controls/tools/<slug>.tool.md
│
├─ A multi-step composed workflow?
│  ├─ Reusable as-is (template plan)? → Controls/workflows/<slug>.flow.md
│  └─ Needs documentation + instructions? → Controls/skills/<slug>/SKILL.md
│
├─ A persistent persona / delegatable role?
│  └─ → Controls/agents/<slug>.agent.md
│
├─ A reusable code function?
│  └─ → Controls/programs/<slug>/
│
├─ A new LLM model config?
│  └─ → Controls/models/<slug>.model.md
│
├─ An automated trigger?
│  └─ → Controls/triggers/<slug>.trigger.md
│
├─ A UI element?
│  └─ → Controls/a2ui/<slug>.component.json
│
└─ None of the above?
   └─ Does not belong in Controls. Consider Store/ or reject.
```

---

## Indexer Behavior

- **What it scans:** All `.md` and `.json` files in `Controls/` recursively
- **What it skips:** Files where `name` AND `description` are missing from frontmatter, `registry.md` files, `.DS_Store`
- **Kind inference:** Folder name → kind (case-insensitive: `skills/` → `skill`, `agents/` → `agent`)
- **Rescan triggers:** File change (via `@parcel/watcher`) OR `controls_promote` call OR 60-second interval
- **Rebuild time:** ~10ms from scratch — if the process dies, no data is lost

### What Makes a Good Capability Card

The Navigator searches by **description** and **tags**. To be discoverable:

- ✅ `description: Resizes images to specified dimensions using ImageMagick`
- ❌ `description: A tool for images`
- ✅ `tags: [media, image, transform, resize, imagemagick]`
- ❌ `tags: [misc]`

The more specific and descriptive your frontmatter, the better the Navigator finds it.
