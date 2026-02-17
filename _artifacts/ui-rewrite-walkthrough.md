# newOS A2UI v0.1 — Full UI Rewrite

## What was done

Rewrote the entire A2UI frontend to implement the UX spec — voice-first, spacebar-driven input, two-button persistent UI, state machine transitions with bloom/sunrise effects.

### New Hooks
| Hook | File | Purpose |
|------|------|---------|
| `useSpacebar` | [useSpacebar.ts](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Core/a2ui/src/hooks/useSpacebar.ts) | Spacebar hold detection with key-repeat filtering |
| `useTTS` | [useTTS.ts](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Core/a2ui/src/hooks/useTTS.ts) | TTS voice selection + speak guard |
| `useTypewriter` | [useTypewriter.ts](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Core/a2ui/src/hooks/useTypewriter.ts) | Extracted typewriter effect |

### New Components
| Component | File | Purpose |
|-----------|------|---------|
| `Bloom` | [Bloom.tsx](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Core/a2ui/src/components/Bloom.tsx) | Radial gradient overlay (capture/pulse/sunrise modes) |
| `CaptureOverlay` | [CaptureOverlay.tsx](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Core/a2ui/src/components/CaptureOverlay.tsx) | Full-screen voice capture with word-by-word reveal |
| `ExecutionSplit` | [ExecutionSplit.tsx](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Core/a2ui/src/components/ExecutionSplit.tsx) | Split terminal (left narration, right activity) |
| `PrivacySlider` | [PrivacySlider.tsx](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Core/a2ui/src/components/PrivacySlider.tsx) | 4-level elastic slider for new Spaces |
| `TimeMachine` | [TimeMachine.tsx](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Core/a2ui/src/components/TimeMachine.tsx) | 3D stacked-card history browser |

### Core Rewrites
- [App.tsx](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Core/a2ui/src/App.tsx) — Full A→F state machine: `idle → capture → execution → response → timeMachine`
- [index.css](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Core/a2ui/src/index.css) — Font-face (Newfoundation Whyte, ITC Garamond), bloom/sunrise animations, split terminal, privacy slider, Time Machine
- [types.ts](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Core/a2ui/src/types.ts) — Extended with `UIState`, `SpaceMeta`, `ASRWord`, `ConsoleLine`

### UI Tuning
- Reduced **sunrise transition** duration from 1.2s to 0.6s for snappier response.
- Enabled **smooth fade-out** for bloom overlay (`.bloom-idle`) to prevent abrupt white-screen cut.

### Fonts
Copied to `public/fonts/`: Newfoundation Whyte (Medium, Book, Light) + ITC Garamond Std Light Narrow.

## State Machine

```mermaid
stateDiagram-v2
    idle --> capture : Spacebar held
    idle --> privacySlider : Click +
    idle --> timeMachine : Click clock
    capture --> execution : Spacebar released + transcript submitted
    capture --> idle : Spacebar released (no transcript)
    execution --> response : Pipeline "response"/"done" (sunrise transition)
    response --> capture : Spacebar held
    response --> idle : New space
    timeMachine --> idle : Close/Continue
    privacySlider --> idle : Dismiss/Select
```

## Verified

- `bun run build` ✓ — 53 modules, 0 errors, 371ms
- Idle screen renders correctly with two-button persistent UI

### Idle State
![Idle state with wordmark, clock, hint, avatar, plus](/Users/sofianedelloue/.gemini/antigravity/brain/8ea12d15-a578-4724-98d7-62e3fc788baa/idle_state_1771346960847.png)

### Privacy Slider
![Privacy slider overlay](/Users/sofianedelloue/.gemini/antigravity/brain/8ea12d15-a578-4724-98d7-62e3fc788baa/privacy_slider_overlay_1771346964962.png)

## Remaining Work
- Sound cues (Web Audio API) — not yet implemented
- Wire `handleCreateSpace` to gateway POST `/spaces`
- Wire Time Machine to fetch real spaces from `Store/Stream/`
- The privacy slider dark background requires a hard-reload after the code fix
