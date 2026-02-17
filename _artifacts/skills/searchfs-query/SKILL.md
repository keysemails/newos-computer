---
name: searchfs-query
description: >
  Query the Controls capability index to discover agents, skills, tools,
  programs, models, and A2UI components that match an intent. This is the
  primary interface between the OpenCode cognitive kernel and the Controls
  artifact layer. The Navigator (Qwen 1.5B) uses this skill to perform
  bounded agentic traversal of the Controls tree without reading every file.
tags: [domain:core, interface:opencode-core, module:controls]
inputs:
  intent: string        # Natural language description of what's needed
  kind: string?         # Optional filter: agent|skill|plan|model|tool|function|trigger|a2ui-component
  tags: string[]?       # Optional tag filter
  input_requires: string? # Required input type
  output_provides: string? # Required output type
  limit: number?        # Max results (default 10)
outputs:
  results: CapabilityCard[]  # Ranked array of matching capabilities
  total_indexed: number      # Total artifacts in the index
  query_time_ms: number      # Query execution time
---

# searchfs-query

## Purpose

This skill wraps the `searchfs` MCP tool exposed by the `newos-controls` MCP
server. It is the **sole interface** through which OpenCode discovers what
capabilities are available in the Controls layer.

## When To Use

Use this skill whenever the agent needs to:
- Find which tools can produce a specific output type
- Discover agents suitable for a domain
- Locate A2UI components for rendering
- Identify skills that chain together (via input/output matching)
- Check if a capability exists before attempting to use it

## Traversal Protocol

The Navigator uses this skill as part of a bounded traversal:

1. **Card pass**: Call `searchfs-query` with the user's intent → receive
   scored shortlist of capability cards (frontmatter only)
2. **Deep pass**: Read at most K=5 full artifact files from the results
3. **Commit**: Select a plan or synthesize one referencing capabilities by ID
4. **Preflight**: Verify all referenced capabilities exist and are compatible

## MCP Tool Binding

This skill maps directly to the `searchfs` tool on the `newos-controls`
MCP server. OpenCode's native MCP support handles serialization.

```
MCP Server: newos-controls
Tool Name:  searchfs
Transport:  stdio (spawned by OpenCode via opencode.json config)
```

## Example Usage

When the user says "Show me my recent photos":

```
→ searchfs-query({
    intent: "read photos from filesystem and display them",
    kind: "tool",
    limit: 5
  })

← {
    results: [
      { id: "filesystem-read", kind: "tool", name: "Filesystem Read",
        description: "Read files from local filesystem by type and date",
        relevance_score: 0.95 },
      ...
    ],
    total_indexed: 42,
    query_time_ms: 2
  }
```

Then a second query for the rendering component:

```
→ searchfs-query({
    intent: "display media files in a gallery grid",
    kind: "a2ui-component",
    limit: 3
  })

← {
    results: [
      { id: "media-gallery", kind: "a2ui-component",
        name: "Media Gallery",
        description: "Responsive grid display for photos, videos, audio",
        relevance_score: 0.98 },
      ...
    ]
  }
```

## Trace Events Emitted

- `searchfs_queried` — intent, filters, result count, query_time_ms
- `capability_card_scored` — id, kind, relevance_score
