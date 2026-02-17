# Codex Mission: Build newOS Frontend UI v0.1

**Target:** `newOS/Core/a2ui/` (React + Vite + Bun)
**Objective:** Rewrite the A2UI frontend to implement the new UX spec — voice-first, Spaces + Sessions, Time Machine history, sunrise/bloom transitions, execution terminal split, A2UI catalog rendering, two-button minimal UI.

> **READ THESE FILES FIRST — they are your contracts:**
> - `_artifacts/frontend-developer-guide.md` — WebSocket protocol, Zod schemas, gateway endpoints, pipeline events
> - `_artifacts/voice-input-frontend-spec.md` — ASR WebSocket (port 8765), AudioWorklet, mic capture flow
> - `_artifacts/newOS-architecture.md` — filesystem layout (Store/Stream, Spaces, Sessions), pipeline stages, Controls catalog
> - `_artifacts/a2ui-bw-redesign-plan.md` — B&W design system, component styles, console appearance
> - `Graphic Design/Actual Layouts - This design/` — 5 PNG layout frames + Figma JSON structure data
> - `Graphic Design/fonts/` — Newfoundation Whyte (Medium, Book), ITC Garamond Lt Narrow, TeX Gyre Heros, ABC Viafont
> - `Graphic Design/new-dots-icons/` — 16 SVG icons for the UI

---

## 1. Existing Codebase (Do NOT start from scratch)

The current working app is in `newOS/Core/a2ui/`. Key files:

| File | Purpose |
|------|---------|
| `src/App.tsx` | Main component — currently has: WebSocket connection, console lines, TTS, ASR hook (`useASR`), voice transcript state, `submitIntent()`, `handleSend()` |
| `src/index.css` | Design system — currently B&W with console terminal styles, mic button, bloom/transition stubs |
| `src/SurfaceRenderer.tsx` | A2UI catalog renderer — maps `component` string → React component from registry |
| `src/types.ts` | `Surface`, `SurfaceComponent`, `UIPatchMessage` types |
| `src/ws-client.ts` | `ReconnectingWsClient` class — connects to `ws://localhost:3210/ws` |
| `src/surface-manager.ts` | Manages surface state with JSON Patch |
| `src/patch-engine.ts` | RFC 6902 JSON Patch application |
| `src/components/` | 6 A2UI components: `VoiceListen`, `MediaGallery`, `UIConfirm`, `UIClarifyForm`, `DiffViewer`, `Timeline` |

**Build:** `cd newOS/Core/a2ui && bun run build` (Vite)
**Serve:** Gateway at `http://localhost:3210` serves `dist/` as static files
**Dev:** `cd newOS/Core/a2ui && bun run dev` for HMR

---

## 2. Filesystem Model (Drives the UI)

All user data is in `~/newOS/Store/`. The UI is a lens over this filesystem.

```
~/newOS/Store/
├── Stream/
│   ├── .active.yaml          ← pointer to current space + session
│   └── <space_id>/           ← one Space = one folder
│       ├── space.yaml         ← metadata (privacy_level, created_at, tags)
│       └── session_<ts>.md    ← one Session = one markdown file per interaction
└── config/
    └── custom_vocabulary.md   ← ONE file for all ASR corrections
```

- **Space** = folder in `Store/Stream/<uuid>/`
- **Session** = `.md` file inside a Space
- Creating a Space = `POST` or filesystem `mkdir`
- Corrections append to `Store/config/custom_vocabulary.md` (NEVER create per-word files)

---

## 3. UI State Machine

```
State A: IDLE (white screen)
├── Visible: "newOS" wordmark top-left, clock icon top-right, avatar bottom-left, "+" bottom-right
├── Spacebar down → State C (Capture)
├── "+" click → Create Space → State B (Privacy Slider)
└── Clock click → State F (Time Machine)

State B: PRIVACY SLIDER (overlay on black, sunrise bloom)
├── 4-level horizontal slider with elastic knob (bigger than bar, stretches bar thickness)
├── Set level → fade out → State A (in-space context)
├── Timeout → progressive fade out
└── Start speaking → fade out

State C: CAPTURE (black + sunrise bloom + live transcript)
├── Hold spacebar to talk
├── ASR partials stream on screen (fade over time)
├── Text selection → State C1 (Correction)
└── Spacebar up → State D (Execution)

State C1: CAPTURE + CORRECTION (selection frozen)
├── Selection freezes/slows fade, input box appears near selection
├── Submit correction → append to custom_vocabulary.md → return to C
└── Cancel → return to C

State D: EXECUTION (black split view + narration + activity feed)
├── Left: agent narration text (also spoken via macOS TTS)
├── Right: parallel activity feed (tool calls, steps, events)
├── Bottom bloom pulses with narration
└── Agent done → State E (sunrise transition)

State E: RESPONSE (white + text/A2UI)
├── Sunrise bloom expands upward (black → white transition)
├── Shows: text response OR A2UI catalog components
├── Spacebar down → State C (new session)
├── Clock → State F
└── "+" → new Space

State F: TIME MACHINE (stacked windows + right timeline)
├── macOS Time Machine style: stacked cards receding into depth
├── Right-side vertical timeline with tick marks + fisheye effect
├── Select space snapshot → restore/load → State A/E
└── "Continue" creates new session in restored Space
```

---

## 4. Persistent UI Elements (Two-Button Design)

From the Graphic Design layouts (Frame 1430106087.png = idle):

| Element | Position | Appearance |
|---------|----------|------------|
| `newOS` wordmark | Top-left | Font: Newfoundation Whyte Medium, 44px, white on dark / black on light |
| Clock icon (⊕) | Top-right | Time Machine trigger, circular clock icon |
| Avatar | Bottom-left | 67px circular image, user profile photo |
| `+` button | Bottom-right | Font: Newfoundation Whyte Book, ~92px, creates new Space |

**No other persistent UI.** No nav bars, no sidebars, no toolbars.

---

## 5. Voice Input (Spacebar-Driven)

The ASR hook `useASR` already exists in `App.tsx`. **Keep it but rewire:**

- **Trigger:** Hold Spacebar (not a mic button click) — `keydown`/`keyup` events
- On spacebar down: call `startRecording()`, transition screen to black, show sunrise bloom
- On spacebar up: call `stopRecording()`, transition to execution mode
- Show ASR partials as fading text on the black screen
- Support text selection → freeze + correction input

### ASR WebSocket (already wired)
- Connect to `ws://localhost:8765` (ASR server)
- Send raw PCM audio (16kHz, mono, Float32) via AudioWorklet `pcm-processor.js`
- Receive `{ type: "partial", text }` and `{ type: "final", text }` messages
- On `final`: submit to gateway via `submitIntent(text, "VOICE_PROMPT")`

### Correction Format (append to `~/newOS/Store/config/custom_vocabulary.md`)
```
[2026-02-17 16:45:00] original: "new coin" -> corrected: "Newcoin" (space: abc123, lang: en, conf: 0.87)
```

---

## 6. Gateway WebSocket Protocol (Already Working)

From `_artifacts/frontend-developer-guide.md`:

**Connect:** `ws://localhost:3210/ws`

### Messages You Send → Gateway

| Type | Payload | When |
|------|---------|------|
| `TEXT_PROMPT` | `{ type: "TEXT_PROMPT", intent: "..." }` | Text input |
| `VOICE_PROMPT` | `{ type: "VOICE_PROMPT", intent: "..." }` | After ASR final |
| `UI_EVENT` | `{ type: "UI_EVENT", surface_id, action, payload? }` | A2UI interaction |

### Messages You Receive ← Gateway

| Type | Shape | Handle |
|------|-------|--------|
| `PIPELINE_EVENT` | `{ type: "PIPELINE_EVENT", phase, detail?, model?, response? }` | Show in console/narration |
| `UI_PATCH` | `{ type: "UI_PATCH", surface_id, patch[], interactive }` | Apply JSON Patch to surfaces |
| `QUEUE_ACK` | `{ type: "QUEUE_ACK", job_id }` | Confirm job accepted |
| `ERROR` | `{ type: "ERROR", message }` | Show error |

### Pipeline Phases (in order)
```
received → navigator → planner → preflight → executing → synthesis → response → done
```

- During phases `navigator` through `executing`: show as **narration** (left) + **activity** (right)
- On `response`/`done`: transition to white, show result
- `model` field on events → display agent's model name
- `response` field on `response`/`done` → the final text answer

---

## 7. Execution Terminal Split View

Frame 1430106088.png shows the execution state. Requirements:

**Left half — Agent Narration:**
- Text stream of agent's pipeline progress: "Searching capabilities...", "Planning approach...", "Executing step 1..."
- Font: Monospace (JetBrains Mono or similar), white on black
- Same text is spoken aloud via macOS TTS (`speechSynthesis` API — already implemented)
- Continuous stream, appending new lines

**Right half — Activity Feed:**
- Structured view of what the agent is doing in parallel
- Tool calls, file operations, search results, step completions
- Must support visual parallelism (multiple concurrent task lanes)
- Generic event list that can render any `PIPELINE_EVENT`

**Bottom bloom:** Subtle animation, pulses when TTS speaks

---

## 8. Sunrise/Bloom Transitions

From Frame 1430106085.png (capture) and Frame 1430106086.png (transition):

### Capture Mode (spacebar held)
- Screen transitions from white to black (smooth, immediate)
- A white radial bloom appears at bottom center
- Bloom is organic, soft, with subtle living motion (CSS radial-gradient + animation)

### Execution → Response Transition
- Bottom bloom intensifies and expands upward
- Expansion fills the screen white (like sunrise)
- Should feel like "light flooding the environment"
- CSS transition: `radial-gradient` origin at bottom center, expanding `background-size` from 0% to covering

### CSS Implementation Hints
```css
/* Bloom base */
.bloom {
  position: fixed;
  bottom: 0;
  left: 50%;
  transform: translateX(-50%);
  width: 100%;
  height: 100%;
  background: radial-gradient(ellipse at bottom center, rgba(255,255,255,0.8) 0%, transparent 70%);
  pointer-events: none;
  opacity: 0;
  transition: opacity 0.6s ease, background-size 1.2s ease;
}

/* Active during capture */
.bloom.active { opacity: 1; }

/* Sunrise expansion */
.bloom.sunrise {
  background: radial-gradient(ellipse at bottom center, #fff 0%, #fff 100%);
  opacity: 1;
}
```

---

## 9. Privacy Slider

From Frame 1430106085.png (shown after creating a Space):

- Horizontal oval bar with a draggable knob
- 4 discrete levels: Secret | Private | [unlabeled] | Public
- Knob is **bigger than the bar** and the bar thickness **stretches elastically** as the knob moves
- Animation feels like a soft material responding to tension
- Disappears on: level set, user starts speaking, or timeout (progressive fade)
- Stores privacy level in `space.yaml` metadata

---

## 10. Time Machine History

- Triggered by clock icon (top-right)
- macOS Time Machine visual: stacked "finder window" cards receding into depth (3D perspective)
- Right-side vertical timeline with tick marks
- Fisheye effect: selected date and nearby entries enlarge
- Shows Spaces and their sessions (file list / JSON snapshot view)
- Primary action: "Continue" — loads Space, starts new session
- Reads from `~/newOS/Store/Stream/` filesystem

---

## 11. A2UI Component Catalog (Already Implemented)

The `SurfaceRenderer.tsx` already renders from a registry:

```typescript
const registry = {
  "voice-listen": VoiceListen,
  "media-gallery": MediaGallery,
  "ui-confirm": UIConfirm,
  "ui-clarify-form": UIClarifyForm,
  "diff-viewer": DiffViewer,
  "timeline": Timeline,
};
```

**Keep this pattern.** The agent selects components from this catalog. The renderer is deterministic — no generative UI. Components receive props from `UI_PATCH` messages via JSON Patch.

From Frame 1430106090.png (response state): response text + folder icon + action buttons (Download, Share, Chat with, Generate short video) rendered as A2UI surface.

---

## 12. Audio Feedback (Sound Cues)

Implement subtle sound effects for state transitions:

| Event | Sound Character |
|-------|----------------|
| Spacebar down (start recording) | Soft click/tap |
| Spacebar up (stop recording) | Soft release |
| Enter execution mode | Low tone |
| Execution complete / sunrise | Rising chime |
| Space created (+) | Soft pop |
| Time Machine open/close | Whoosh |
| Correction saved | Very subtle tick |

Use Web Audio API or `<audio>` elements. Sound files can be generated/synthesized. Keep them minimal, non-intrusive.

---

## 13. Typography & Fonts

From `Graphic Design/fonts/`:

| Font | Usage | Weight |
|------|-------|--------|
| Newfoundation Whyte Medium | `newOS` wordmark, headings | 500 |
| Newfoundation Whyte Book | `+` button, body text | 350 |
| ITC Garamond Lt Narrow | "Let's Get Started!" display text, serif accents | Light |
| JetBrains Mono | Console/terminal text (already in CSS) | 400 |
| Inter | Response body text (already in CSS) | 400 |

Add `@font-face` declarations for Newfoundation Whyte and ITC Garamond from `Graphic Design/fonts/`.

---

## 14. Design Tokens (CSS Variables)

Current variables in `index.css` to maintain/extend:

```css
:root {
  --bg: #ffffff;
  --text: #000000;
  --text-dim: #888888;
  --border: #e0e0e0;
  --mono: 'JetBrains Mono', 'SF Mono', monospace;
  --sans: 'Inter', system-ui, sans-serif;
  --display: 'Newfoundation Whyte', sans-serif;
  --serif: 'ITC Garamond Lt Narrow', Georgia, serif;
}
```

---

## 15. File-by-File Change Plan

### Core App

| File | Action | What to do |
|------|--------|------------|
| `src/App.tsx` | REWRITE | Implement full state machine (A→F), spacebar-driven voice, split execution view, sunrise transitions |
| `src/index.css` | REWRITE | Add bloom/sunrise CSS, split terminal layout, privacy slider, Time Machine styles, font-face, sound trigger classes |
| `src/SurfaceRenderer.tsx` | KEEP | No changes needed |
| `src/types.ts` | EXTEND | Add Space, Session, PrivacyLevel types |
| `src/ws-client.ts` | KEEP | No changes needed |
| `src/surface-manager.ts` | KEEP | No changes needed |
| `src/patch-engine.ts` | KEEP | No changes needed |

### New Files to Create

| File | Purpose |
|------|---------|
| `src/hooks/useStateMachine.ts` | UI state machine (idle, capture, correction, execution, response, timeMachine, privacySlider) |
| `src/hooks/useSpacebar.ts` | Spacebar hold detection (keydown/keyup with event.repeat filtering) |
| `src/hooks/useASR.ts` | Move existing `useASR` hook from App.tsx to dedicated file |
| `src/hooks/useTTS.ts` | Move existing `speakResponse` + voice selection to hook |
| `src/hooks/useTypewriter.ts` | Move existing typewriter hook to dedicated file |
| `src/components/Bloom.tsx` | Sunrise/bloom radial gradient component |
| `src/components/PrivacySlider.tsx` | 4-level elastic slider overlay |
| `src/components/TimeMachine.tsx` | Time Machine history browser (stacked cards + timeline) |
| `src/components/ExecutionSplit.tsx` | Split terminal view (left narration, right activity) |
| `src/components/CaptureOverlay.tsx` | Black capture screen with live transcript + correction |
| `src/sounds/` | Sound effect files or Web Audio API generators |
| `public/fonts/` | Copy design fonts for `@font-face` |

### Existing Components to Keep

All 6 components in `src/components/` are already B&W styled — keep as-is:
- `VoiceListen.tsx`, `MediaGallery.tsx`, `UIConfirm.tsx`, `UIClarifyForm.tsx`, `DiffViewer.tsx`, `Timeline.tsx`

---

## 16. Verification Checklist

```
□ bun run build succeeds with zero errors
□ "+" creates new folder in Store/Stream and shows elastic privacy slider
□ Privacy slider has 4 levels, elastic knob behavior, fades on use/timeout
□ Holding spacebar → black screen with bottom bloom + live ASR transcript
□ Transcript fades progressively; selection freezes/slows fade + opens correction input
□ Correction appends structured entry to custom_vocabulary.md (single file)
□ Releasing spacebar → execution terminal split: left narration, right activity
□ Narration spoken via macOS TTS and displayed as text
□ Execution complete → sunrise bloom expansion → white screen
□ Response renders as text or A2UI catalog components
□ Clock opens Time Machine with stacked windows, right timeline, fisheye
□ Restoring a space loads "as it was" view; continuing creates new session
□ Sound cues play for all state transitions
□ Two-button UI only (clock + plus) in idle state
□ Fonts load correctly (Newfoundation Whyte, ITC Garamond)
□ All transitions are smooth (no harsh cuts)
```

---

## 17. Critical Constraints

1. **Do NOT break existing WebSocket protocol** — the gateway at `:3210` is already running
2. **Do NOT modify** `ws-client.ts`, `surface-manager.ts`, `patch-engine.ts`, `SurfaceRenderer.tsx` unless strictly necessary
3. **Keep the A2UI component registry pattern** — agent selects from catalog, renderer is deterministic
4. **Single correction file** — `custom_vocabulary.md`, never per-word files
5. **Spacebar is the primary input** — no visible mic button in the new design
6. **Two persistent buttons only** — clock (top-right) and plus (bottom-right)
7. **The interface IS the animation** — bloom, sunrise, elastic slider, fisheye are not optional
8. **Test with `bun run build`** after every significant change
