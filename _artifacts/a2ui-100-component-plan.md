# A2UI 100-Component Catalogue — Implementation Plan

## Goal

Scale the A2UI from 7 registered components to **100 production-quality React components**, each backed by a Controls `component.json`, wired into the `SurfaceRenderer` registry, and visually verified via a dedicated `/components` review page.

---

## Current State

| What | Count |
|------|-------|
| Registered in `SurfaceRenderer.tsx` | 7 (`voice-listen`, `media-gallery`, `ui-confirm`, `ui-clarify-form`, `diff-viewer`, `timeline`, `marble-place`) |
| Total `.tsx` files in `components/` | 13 (6 unregistered: Bloom, CaptureOverlay, DropZone, ExecutionSplit, PrivacySlider, TimeMachine) |
| Controls `*.component.json` files | 9 |
| **Gap to 100** | **~87 new components** |

---

## Component Catalogue (100 Total)

Organized by MCP server domain. Each component = 1 React `.tsx` + 1 Controls `.component.json` + 1 registry entry.

### Category 1: Core Pipeline (15 components)

| # | Component ID | Purpose | For Tool/Skill |
|---|-------------|---------|----------------|
| 1 | `voice-listen` | ✅ EXISTS | voice input |
| 2 | `ui-confirm` | ✅ EXISTS | approval flow |
| 3 | `ui-clarify-form` | ✅ EXISTS | clarification |
| 4 | `diff-viewer` | ✅ EXISTS | code changes |
| 5 | `timeline` | ✅ EXISTS | event timeline |
| 6 | `media-gallery` | ✅ EXISTS | media display |
| 7 | `marble-place` | ✅ EXISTS | map/location |
| 8 | `execution-progress` | DAG layer visualization | dag-annotate |
| 9 | `pipeline-status` | Navigate→Plan→Commit phases | harness |
| 10 | `intent-preview` | Show parsed intent before execution | canonicalizer |
| 11 | `dag-graph` | Interactive DAG dependency graph | EffectDAG |
| 12 | `step-detail` | Single step execution detail panel | commitDAG |
| 13 | `approval-card` | Rich approve/reject with context | askApproval |
| 14 | `error-report` | Structured error display | step failures |
| 15 | `session-summary` | End-of-session recap card | synthesizer |

### Category 2: Filesystem MCP (12 components)

| # | Component ID | Purpose |
|---|-------------|---------|
| 16 | `file-browser` | Tree-view file browser |
| 17 | `file-viewer` | Syntax-highlighted file viewer |
| 18 | `file-editor` | Inline text editor |
| 19 | `directory-tree` | Collapsible directory structure |
| 20 | `file-diff` | File-level diff with hunks |
| 21 | `file-search-results` | Search results with context lines |
| 22 | `file-upload` | Drag-and-drop file upload |
| 23 | `file-picker` | File selection dialog |
| 24 | `disk-usage` | Storage usage by directory |
| 25 | `recent-files` | Recently accessed files list |
| 26 | `file-watcher` | Live filesystem change log |
| 27 | `path-breadcrumb` | Breadcrumb path navigation |

### Category 3: GitHub MCP (10 components)

| # | Component ID | Purpose |
|---|-------------|---------|
| 28 | `pr-review` | Pull request review interface |
| 29 | `issue-card` | GitHub issue display card |
| 30 | `commit-log` | Git commit history timeline |
| 31 | `branch-picker` | Branch selection dropdown |
| 32 | `repo-card` | Repository info/stats card |
| 33 | `code-review-comment` | Inline code review comment |
| 34 | `merge-status` | PR merge status with checks |
| 35 | `release-notes` | Release/changelog display |
| 36 | `contributor-avatar` | User avatar with activity |
| 37 | `actions-status` | CI/CD pipeline status |

### Category 4: Database MCP (8 components)

| # | Component ID | Purpose |
|---|-------------|---------|
| 38 | `data-table` | Paginated table with sort/filter |
| 39 | `query-editor` | SQL/query input with syntax highlighting |
| 40 | `query-results` | Query results with export |
| 41 | `schema-viewer` | DB schema/ERD display |
| 42 | `connection-card` | Database connection status |
| 43 | `data-chart` | Chart from query (bar/line/pie) |
| 44 | `row-detail` | Single row detail view |
| 45 | `table-list` | Available tables/collections list |

### Category 5: Web/Browser MCP (10 components)

| # | Component ID | Purpose |
|---|-------------|---------|
| 46 | `web-preview` | Inline webpage preview (iframe) |
| 47 | `search-results` | Web search results list |
| 48 | `link-card` | Rich link preview (OpenGraph) |
| 49 | `screenshot-viewer` | Browser screenshot display |
| 50 | `dom-inspector` | DOM element tree inspector |
| 51 | `network-log` | HTTP request/response log |
| 52 | `cookie-viewer` | Cookie/storage inspector |
| 53 | `responsive-preview` | Multi-device responsive preview |
| 54 | `page-metrics` | Lighthouse/performance metrics |
| 55 | `url-bar` | URL input with fetch status |

### Category 6: Communication MCP (8 components)

| # | Component ID | Purpose |
|---|-------------|---------|
| 56 | `message-thread` | Chat/message thread display |
| 57 | `notification-list` | Notification feed |
| 58 | `email-compose` | Email draft composer |
| 59 | `calendar-event` | Calendar event card |
| 60 | `contact-card` | Contact info display |
| 61 | `channel-picker` | Channel/room selector |
| 62 | `presence-indicator` | Online/offline status |
| 63 | `reaction-bar` | Emoji reaction bar |

### Category 7: DevTools MCP (10 components)

| # | Component ID | Purpose |
|---|-------------|---------|
| 64 | `terminal-output` | Terminal/PTY output viewer |
| 65 | `log-viewer` | Structured log viewer with filter |
| 66 | `process-list` | Running processes monitor |
| 67 | `env-editor` | Environment variables editor |
| 68 | `port-monitor` | Active ports/services list |
| 69 | `package-info` | npm/pip package info card |
| 70 | `docker-container` | Container status display |
| 71 | `dependency-graph` | Package dependency tree |
| 72 | `test-results` | Test suite results display |
| 73 | `coverage-report` | Code coverage visualization |

### Category 8: Media MCP (8 components)

| # | Component ID | Purpose |
|---|-------------|---------|
| 74 | `image-viewer` | Full image viewer with zoom |
| 75 | `image-editor` | Crop/rotate/annotate image |
| 76 | `audio-player` | Audio waveform player |
| 77 | `video-player` | Video player with controls |
| 78 | `image-comparison` | Before/after slider comparison |
| 79 | `color-palette` | Color palette display/picker |
| 80 | `icon-grid` | Icon browser/selector |
| 81 | `image-gallery-masonry` | Masonry layout photo wall |

### Category 9: Knowledge/Memory MCP (8 components)

| # | Component ID | Purpose |
|---|-------------|---------|
| 82 | `note-card` | Note display with markdown |
| 83 | `knowledge-graph` | Interactive concept graph |
| 84 | `bookmark-list` | Saved bookmarks list |
| 85 | `tag-cloud` | Tag cloud visualization |
| 86 | `memory-timeline` | Memory events timeline |
| 87 | `context-window` | LLM context usage meter |
| 88 | `embedding-vis` | 2D embedding space visualization |
| 89 | `rlm-scores` | RLM score dashboard |

### Category 10: System/Utility (11 components)

| # | Component ID | Purpose |
|---|-------------|---------|
| 90 | `settings-form` | Settings/preferences form |
| 91 | `keyboard-shortcuts` | Keyboard shortcut reference |
| 92 | `toast-notification` | Toast/snackbar notification |
| 93 | `progress-bar` | Determinate progress bar |
| 94 | `loading-spinner` | Animated loading indicator |
| 95 | `split-pane` | Resizable split panel |
| 96 | `tabs-panel` | Tabbed content panel |
| 97 | `modal-dialog` | Generic modal container |
| 98 | `dropdown-menu` | Dropdown action menu |
| 99 | `command-palette` | ⌘K command palette |
| 100 | `status-bar` | Bottom status bar with system info |

---

## Execution Strategy

### Phase 1: Infrastructure (Antigravity — me)

1. **Install Ralph for Claude Code** globally
2. **Create the `/components` review page** — a route in the A2UI React app that lists all 100 components by category with example mock data, allowing visual review
3. **Set up the Claude Code project config** (`.ralph/`, `PROMPT.md`, `fix_plan.md`)
4. **Build the component scaffolding system** — a template that each new component follows

### Phase 2: Batch Component Creation (Claude Code via Ralph)

Claude Code creates components in batches of 10, following the architecture:
- Each batch: 10 `.tsx` files + 10 `.component.json` files + SurfaceRenderer registry update
- Ralph monitors progress and re-dispatches on completion
- After each batch, Antigravity reviews via `/components` page

### Phase 3: Integration & Verification (Antigravity)

- Visual review of each component on `/components` page
- Verify each `.component.json` has correct frontmatter
- Verify `SurfaceRenderer.tsx` registry maps all 100 components
- Verify committer's `UI_TOOLS` map is updated for applicable tools
- Run `bun test` and `bunx tsc --noEmit`

---

## Architecture Contracts (Claude Code must follow)

### React Component Contract

```tsx
// Each component must:
import type { FC } from "react";

export interface ComponentNameProps {
  // Typed props matching the .component.json schema
  [key: string]: unknown; // Allow passthrough
}

export const ComponentName: FC<ComponentNameProps> = (props) => {
  // 1. Use semantic HTML
  // 2. Use CSS classes from index.css (no inline styles)
  // 3. Support keyboard navigation
  // 4. Emit events via onAction/onSubmit/onApprove/onReject callbacks
  // 5. Include aria labels
  // 6. Handle missing/null props gracefully
};
```

### Controls JSON Contract

```json
{
  "id": "component-id",
  "kind": "a2ui-component",
  "name": "Human Name",
  "description": "What this component renders.",
  "tags": ["category", "purpose"],
  "props": {
    "propName": { "type": "string|number|boolean|array|object", "description": "..." }
  },
  "events": ["event-name"]
}
```

### SurfaceRenderer Registration

```tsx
import { ComponentName } from "./components/ComponentName";
// ...
const registry: Record<string, FC<Record<string, unknown>>> = {
  "component-id": ComponentName as FC<Record<string, unknown>>,
};
```

---

## `/components` Review Page

A new route `/components` in the A2UI app that:
1. Lists all 100 components grouped by category
2. Renders each with **mock data** showing realistic props
3. Shows component status (✅ registered, ⚠️ exists but not registered, ❌ missing)
4. Provides a "Copy tool call" button showing the JSON needed to trigger it via `RENDER_UI`

Implementation: Single file `src/pages/ComponentCatalogue.tsx` + route in `App.tsx`.

---

## Verification Plan

### Automated Tests
```bash
# TypeScript compilation check
cd ~/newOS/Core/a2ui && bunx tsc --noEmit

# Unit tests  
cd ~/newOS/Core/a2ui && bun test

# Controls validation — every .component.json is valid
for f in ~/newOS/Controls/a2ui/*.component.json; do
  python3 -c "import json; json.load(open('$f'))" || echo "INVALID: $f"
done

# Count verification
echo "Component JSONs: $(ls ~/newOS/Controls/a2ui/*.component.json | wc -l)"
echo "React components: $(ls ~/newOS/Core/a2ui/src/components/*.tsx | wc -l)"
```

### Visual Verification
- Open `http://localhost:3210/components` (served via Gateway)
- Browse all 10 categories
- Verify each component renders with mock data
- Screenshot each category for walkthrough

### Registry Integrity
```bash
# Verify SurfaceRenderer has all 100 entries
grep -c ":" ~/newOS/Core/a2ui/src/SurfaceRenderer.tsx
# Should be >= 100
```
