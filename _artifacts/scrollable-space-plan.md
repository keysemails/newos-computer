# Scrollable Space with Elevator Effect

Add conversation history that stacks vertically within a space. Each prompt/response is a "turn" that persists. Auto-scroll ("elevator") to the latest turn. Only `+` resets the space.

## Proposed Changes

### A2UI App Component

#### [MODIFY] [App.tsx](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Core/a2ui/src/App.tsx)

**New state — conversation turns:**
```typescript
interface Turn {
  id: number;
  prompt: string;
  surfaces: Surface[];
  response: { text: string; model: string } | null;
  timestamp: number;
}
```

- Add `turns: Turn[]` state array and a `currentTurnId` ref
- `submitIntent()` — **stop clearing** old surfaces/response. Instead, push the current turn into `turns[]` and start a fresh one
- When `done`/`response` phase arrives — update the *current* turn's `response` field
- When `UI_PATCH` arrives — update both `surfaces` state AND the current turn's surfaces
- `handleCreateSpace` (`+` button) — clear `turns[]`, reset all state (fresh space)

**Elevator scroll:**
- Add a `scrollContainerRef` on the main scrollable area
- Add a `turnEndRef` at the bottom of the turns list
- After each turn completes (`done` phase), smooth-scroll `turnEndRef` into view

**Layout restructure — the render section:**
```jsx
{/* Scrollable conversation area */}
<div className="space-scroll" ref={scrollContainerRef}>
  {/* Past turns */}
  {turns.map(turn => (
    <div key={turn.id} className="turn">
      <div className="turn-prompt">{turn.prompt}</div>
      {turn.surfaces.length > 0 && (
        <div className="surfaces">
          {turn.surfaces.map(s => <SurfaceRenderer ... />)}
        </div>
      )}
      {turn.response && (
        <div className="response">
          <div className="response-meta">{turn.response.model}</div>
          <div className="response-body">{turn.response.text}</div>
        </div>
      )}
    </div>
  ))}
  
  {/* Active turn (currently processing or latest) */}
  {surfaces.length > 0 && <div className="surfaces">...</div>}
  {response && <div className="response">...</div>}
  
  <div ref={turnEndRef} />
</div>

{/* Idle hint (only when no turns and idle state) */}
{uiState === "idle" && turns.length === 0 && !response && (
  <div className="idle-hint">Hold Space to speak</div>
)}
```

---

### A2UI Styles

#### [MODIFY] [index.css](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Core/a2ui/src/index.css)

**Main layout — switch from centered flex to scrollable:**
```diff
 main {
   min-height: 100vh;
   display: flex;
   flex-direction: column;
   align-items: center;
-  justify-content: center;
-  overflow: hidden;
+  overflow-y: auto;
+  overflow-x: hidden;
 }
```

**New `.space-scroll` wrapper:**
```css
.space-scroll {
  width: 100%;
  max-width: 640px;
  display: flex;
  flex-direction: column;
  gap: 2rem;
  padding: 5rem 0 6rem;  /* room for wordmark + bottom buttons */
  flex: 1;
}
```

**New `.turn` card:**
```css
.turn {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  animation: turnIn 0.5s ease-out;
}

.turn-prompt {
  font-family: var(--mono);
  font-size: 0.82rem;
  color: var(--text-faint);
  padding-bottom: 0.5rem;
  border-bottom: 1px solid var(--border);
}

@keyframes turnIn {
  from { opacity: 0; transform: translateY(30px); }
  to { opacity: 1; transform: translateY(0); }
}
```

**Idle hint repositioning:**
```css
/* When no turns, center the hint in the viewport */
.space-scroll:empty + .idle-hint,
.idle-hint {
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
}
```

---

## Verification Plan

### Browser Test
1. Send "Show me Paris" → wait for response → verify map + text appear on white page
2. Without clicking `+`, send "Show me Tokyo" → verify Paris turn is still visible above, Tokyo appears below with elevator scroll
3. Click `+` → verify all turns clear and idle state returns
