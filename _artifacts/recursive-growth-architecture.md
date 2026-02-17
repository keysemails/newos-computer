# Recursive Growth Architecture

How the Store cultivates intelligence without touching Core or Controls.

## The Three Tiers

```mermaid
graph TB
    subgraph CORE["Core (frozen)"]
        GW[Gateway]
        H[Harness]
        K[Kernel/Adapter]
        UI[A2UI]
        MCP[Controls MCP]
    end

    subgraph CONTROLS["Controls (universal)"]
        NAV[Navigator]
        PLAN[Planner]
        SYN[Synthesizer]
        TOOLS[Base Tools]
    end

    subgraph STORE["Store (growing)"]
        STREAM[Stream — sessions]
        ART["Artifacts — cultivated capabilities"]
        COM[Community]
        ID[Identity]
        TELOS[Telos]
    end

    GW --> H
    H --> K
    K --> NAV
    NAV -->|searchfs| MCP
    MCP -->|indexes| CONTROLS
    MCP -.->|"should also index"| ART
    NAV --> PLAN
    PLAN --> SYN
    H -->|traces| STREAM
    STREAM -->|gardener reads| ART
```

## The Gap Today

The cognitive pipeline can only see **Controls/**. It cannot see **Store/Artifacts/**.

| What | Indexed by searchfs? | Discoverable by Navigator? |
|------|---------------------|---------------------------|
| `Controls/skills/` | ✅ | ✅ |
| `Controls/agents/` | ✅ | ✅ |
| `Controls/tools/` | ✅ | ✅ |
| `Store/Artifacts/Skills/` | ❌ | ❌ |
| `Store/Artifacts/Agents/` | ❌ | ❌ |
| `Store/Artifacts/Memory/` | ❌ | ❌ |

The Gardener can cultivate all it wants, but the Navigator will never find what it grows.

## The Recursive Loop

The fix requires **one config change** — no code changes to Core or Controls:

```mermaid
graph LR
    A[User interacts] --> B[Session traces land in Stream/]
    B --> C[Gardener reads traces]
    C --> D["Gardener promotes artifacts to Store/Artifacts/"]
    D --> E["Indexer sees Store/Artifacts/ ← THE MISSING LINK"]
    E --> F[Navigator discovers new capabilities]
    F --> G[Planner uses them in plans]
    G --> H[Better outputs → richer traces]
    H --> B
```

### The Fix: Multi-Root Indexer

The `ControlsIndexer` constructor accepts a root path. We pass it **two roots**:

```diff
- const indexer = new ControlsIndexer();                          // only Controls/
+ const indexer = new ControlsIndexer([
+   join(HOME, "newOS", "Controls"),                               // universal (frozen)
+   join(HOME, "newOS", "Store", "Artifacts"),                     // cultivated (growing)
+ ]);
```

This is a **one-line change** to `server.ts`. The indexer already walks directories recursively and parses `.md`/`.json` files with frontmatter into CapabilityCards. Store/Artifacts already mirrors the Controls folder structure (Skills, Agents, Programs, etc.).

> [!IMPORTANT]
> This means the Controls format IS the interface contract. Any `.md` file with the right frontmatter (`name`, `description`, `kind`, `tags`) becomes a discoverable capability — whether it lives in Controls or Store/Artifacts.

## What Each Tier Contains

### Controls/ — Universal, Curated by You
```
Controls/
├── agents/       ← Navigator, Planner, Synthesizer (fixed roles)
├── skills/       ← Base skills (session-commit, filesystem-read)
├── tools/        ← Core tools (searchfs, memory-write)
├── models/       ← Model configs
├── triggers/     ← System triggers
└── workflows/    ← Multi-step recipes
```

### Store/Artifacts/ — Cultivated by the Gardener

Same folder structure, but **grown from experience**:
```
Store/Artifacts/
├── Skills/       ← Extracted patterns ("when user asks X, do Y")
├── Agents/       ← Specialized sub-agents spawned by experience
├── Programs/     ← Reusable code snippets/functions
├── Flows/        ← Multi-step workflows discovered from traces
└── Memory/       ← Declarative knowledge (beliefs, preferences)
```

### Store/Stream/ — Raw Experience
```
Store/Stream/<space-uuid>/
├── space.yaml
├── session-001.trace.jsonl
├── session-001.md
└── session-002.trace.jsonl
```

## The Gardener's Role

The Gardener is the only process that **writes to Store/Artifacts/**. It:

1. **Scans** `Stream/` for completed sessions
2. **Extracts** patterns (frequent intents, successful tool chains, user corrections)
3. **Promotes** them as new `.md` artifacts in `Store/Artifacts/`
4. **Classifies** spaces (writes domain/goal/project to space.yaml)

The promoted artifacts automatically become discoverable through `searchfs` because the indexer walks both roots.

## Artifact Lifecycle

```
Session trace → Gardener pattern extraction → Store/Artifacts/Skills/new-skill.md
                                                      ↓
                                    Indexer picks up on next rescan (≤60s)
                                                      ↓
                                    Navigator finds it via searchfs
                                                      ↓
                                    Planner includes it in future plans
```

## What Changes

| File | Change | Scope |
|------|--------|-------|
| [server.ts](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Core/controls-mcp/server.ts) | Pass Store/Artifacts as second root | 1 line |
| [indexer.ts](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Core/controls-mcp/indexer.ts) | Accept array of roots | ~10 lines |

> [!TIP]
> Because `inferKind()` maps folder names to capability kinds (`skills/` → `skill`, `agents/` → `agent`), Store/Artifacts already uses compatible names. The only difference: Store uses Title Case (`Skills/` vs `skills/`). We either normalize in `inferKind()` or rename Store folders to lowercase.
