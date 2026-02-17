# Time Machine Section — macOS Finder-Stack Design

Redesign the Time Machine section to look like macOS Time Machine: stacked Finder windows receding in 3D perspective on a black background, with a right-side timeline, scroll-wheel navigation, and each window showing a preview of space contents.

## Proposed Changes

### Gateway — `/api/spaces` Endpoint

#### [MODIFY] [index.ts](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Core/gateway/index.ts)

Add a `GET /api/spaces` route that:
1. Reads all UUID directories under `Store/Stream/`
2. For each space: reads `space.yaml` (if exists) and `trace.jsonl` (first line's `intent`, event count)
3. Falls back to `trace.jsonl` timestamps for spaces without `space.yaml` (54 of 64 spaces)
4. Returns sorted array by `created_at` descending

---

### A2UI — Types

#### [MODIFY] [types.ts](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Core/a2ui/src/types.ts)

Add `intent`, `source`, and `event_count` fields to `SpaceMeta` so the Finder preview can display a summary.

---

### A2UI — TimeMachine Component

#### [MODIFY] [TimeMachine.tsx](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Core/a2ui/src/components/TimeMachine.tsx)

Full rewrite to achieve:

- **Finder window chrome**: traffic-light dots (red/yellow/green), title bar with breadcrumb, toolbar with view icons
- **Card body**: shows space intent, creation date, session count, tags, and event summary (like a Finder list view showing files)
- **3D stacked perspective**: cards stack above/below with translateY + translateZ + scale, matching macOS Time Machine depth
- **Scroll-based navigation**: mouse wheel and trackpad scroll moves through the stack with smooth spring-like animation
- **Up/down arrow buttons**: on the right side next to the timeline (matches macOS exactly)
- **Timeline on the right**: dates with fisheye scaling, active state highlighted in white
- **Keyboard support**: up/down arrow keys navigate the stack

---

### A2UI — App Integration

#### [MODIFY] [App.tsx](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Core/a2ui/src/App.tsx)

- Replace the hardcoded demo spaces in `handleTimeMachine` with a `fetch('/api/spaces')` call
- Add the Time Machine state to `isBlack` so `main` gets `dark-mode` when entering Time Machine (smooth white→black transition via existing CSS `transition: background-color`)
- Remove `timeMachine` from `showWordmark` exclusion to keep a clean look

---

### A2UI — CSS Overhaul

#### [MODIFY] [index.css](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Core/a2ui/src/index.css)

Replace `.time-machine` section (lines 535–708) with:

- **Black background**: `#000000` with a subtle starfield-like radial gradient
- **Smooth transition**: the existing `main` transition already handles white↔black — just adding `timeMachine` to the dark-mode trigger in `App.tsx`
- **Finder card styling**: white/light-grey window chrome with traffic-light dots, sidebar area, list-view content area
- **3D stack**: `perspective: 1200px`, `transform-style: preserve-3d`, smooth card transitions with `cubic-bezier`
- **Timeline redesign**: right-side vertical timeline with tick marks and fisheye font-size scaling
- **Arrow buttons**: macOS-style up/down chevrons with rounded backgrounds
- **Scroll animation**: CSS transitions using `will-change: transform, opacity` for GPU-accelerated rendering

## Verification Plan

### Browser Testing

1. Start gateway: `cd ~/newOS/Core/gateway && bun run index.ts`
2. Start A2UI dev server: `cd ~/newOS/Core/a2ui && npm run dev`
3. Open http://localhost:3211 in browser
4. Click the clock button (top-right) → verify:
   - Smooth white-to-black background transition
   - Finder-style stacked windows appear with real space data
   - Scroll wheel navigates through the stack
   - Right-side timeline shows dates, selected entry highlighted
   - Up/down arrows work
   - Each Finder window shows intent, date, event count preview
   - Clicking a card selects it
   - "Continue" button works
   - Close button returns to idle with smooth black-to-white transition
