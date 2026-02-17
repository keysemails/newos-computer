# A2UI Component Batch 1 — Core Pipeline Components

You are building React components for the newOS A2UI (Agent-to-UI) system. 

## Architecture Context

newOS is an agentic OS. The A2UI renders components via `UI_PATCH` messages sent from the pipeline. Components are:
1. React `.tsx` files in `newOS/Core/a2ui/src/components/`
2. Controls registry JSON in `newOS/Controls/a2ui/*.component.json`
3. Registered in `newOS/Core/a2ui/src/SurfaceRenderer.tsx`

## Reference Implementation

Study these existing components for the quality bar:
- `newOS/Core/a2ui/src/components/MarblePlace.tsx` — map component (best reference)
- `newOS/Core/a2ui/src/components/UIConfirm.tsx` — approval dialog
- `newOS/Core/a2ui/src/components/MediaGallery.tsx` — media grid
- `newOS/Core/a2ui/src/SurfaceRenderer.tsx` — how components are registered

## Your Task — Batch 1: Core Pipeline (8 components)

Create the following 8 components. For each, create:
1. A React `.tsx` file in `newOS/Core/a2ui/src/components/`
2. A `.component.json` in `newOS/Controls/a2ui/`
3. Import and register in `SurfaceRenderer.tsx`

### Component 1: ExecutionProgress
**ID:** `execution-progress`  
**Purpose:** Visualize DAG execution layers — show which steps are parallel, sequential, streaming  
**Props:** `layers: { layer_index: number, strategy: string, step_ids: string[], concurrency: number }[]`, `currentLayer: number`  
**Design:** Horizontal layer bars, each showing step chips. Active layer pulses. Use green/blue/yellow for parallel/sequential/streaming.

### Component 2: PipelineStatus
**ID:** `pipeline-status`  
**Purpose:** Show Navigate → Plan → Commit pipeline progress  
**Props:** `phases: string[]`, `current: number`, `model?: string`, `detail?: string`  
**Design:** Stepper/breadcrumb showing 3 phases. Current phase highlighted with pulsing dot. Show model name below active phase.

### Component 3: IntentPreview
**ID:** `intent-preview`  
**Purpose:** Show parsed+canonicalized intent before execution  
**Props:** `rawIntent: string`, `canonicalized: string`, `confidence: number`, `synonymsApplied?: string[]`  
**Design:** Card showing raw → canonicalized with arrow, confidence bar, synonym chips.

### Component 4: DagGraph
**ID:** `dag-graph`  
**Purpose:** Interactive DAG dependency graph visualization  
**Props:** `steps: { id: string, action: string, capability_id?: string, depends_on?: string[], status?: string }[]`  
**Design:** Directed graph with nodes for steps and edges for dependencies. Color-code by action type. Status indicators: running=pulse, done=green, failed=red.

### Component 5: StepDetail
**ID:** `step-detail`  
**Purpose:** Detailed view of a single execution step  
**Props:** `stepId: string`, `action: string`, `capability: string`, `status: string`, `duration?: number`, `output?: string`, `error?: string`  
**Design:** Card with step ID header, action badge, capability link, status indicator, timing, output/error collapsible sections.

### Component 6: ApprovalCard
**ID:** `approval-card-v2`  
**Purpose:** Rich approve/reject with context (replaces basic confirm)  
**Props:** `title: string`, `description?: string`, `risk: "low" | "medium" | "high"`, `changes?: { file: string, action: string }[]`, `timeout?: number`  
**Design:** Card with risk badge color (green/yellow/red), file change list, approve/reject buttons, countdown timer if timeout set.

### Component 7: ErrorReport
**ID:** `error-report`  
**Purpose:** Structured error display for step failures  
**Props:** `error: string`, `step?: string`, `message: string`, `stack?: string`, `suggestions?: string[]`  
**Design:** Red-accented card with error code header, message body, collapsible stack trace, suggestion chips.

### Component 8: SessionSummary
**ID:** `session-summary`  
**Purpose:** End-of-session recap card  
**Props:** `intent: string`, `steps: number`, `duration: number`, `valence: number`, `files_modified?: string[]`, `model?: string`  
**Design:** Summary card with intent header, stats row (steps, duration, valence bar), file list, model badge.

## CSS Rules

- Add all styles to `newOS/Core/a2ui/src/index.css` 
- Use CSS class names prefixed with the component name (e.g., `.execution-progress`, `.pipeline-status`)
- Use the existing color scheme: `#1a1a2e` (dark bg), `#0d0d1a` (darker), `#e0e0e0` (light text), `#2ecc71` (success), `#e74c3c` (error), `#3498db` (primary)
- Support dark mode (the app uses dark backgrounds primarily)
- Use smooth transitions and subtle animations
- NO inline styles — all styles in index.css

## Component Contract

```tsx
import type { FC } from "react";

export interface ComponentNameProps {
  // Typed props
  [key: string]: unknown; // Allow passthrough
}

export const ComponentName: FC<ComponentNameProps> = (props) => {
  // Must:
  // 1. Use semantic HTML
  // 2. Use CSS classes from index.css
  // 3. Support aria labels
  // 4. Handle missing/null props gracefully (show placeholder, not crash)
  // 5. Use onAction/onApprove/onReject for interaction callbacks
};
```

## SurfaceRenderer Registration

After creating all 8 components, update `SurfaceRenderer.tsx`:

```tsx
import { ExecutionProgress } from "./components/ExecutionProgress";
// ... etc

const registry: Record<string, FC<Record<string, unknown>>> = {
  // ... existing entries
  "execution-progress": ExecutionProgress as FC<Record<string, unknown>>,
  "pipeline-status": PipelineStatus as FC<Record<string, unknown>>,
  // ... etc
};
```

## Controls JSON Format

```json
{
  "id": "component-id",
  "kind": "a2ui-component",
  "name": "Human Readable Name",
  "description": "What this component renders and when it's used.",
  "tags": ["pipeline", "core"],
  "props": {
    "propName": { "type": "string", "description": "What this prop does" }
  },
  "events": ["approve", "reject"]  
}
```

## Validation

After creating all components, run:
```bash
cd newOS/Core/a2ui && npm run build
```

The build MUST succeed with no errors.

## CRITICAL

- Every component MUST gracefully handle missing props (use defaults, don't crash on undefined)
- Every component MUST work in dark mode (light text on dark backgrounds)
- Every component MUST be visually polished — not a wireframe
- DO NOT use Tailwind — use vanilla CSS only
- Run the build at the end to verify
