# Fix Icons & Avatar Disappearing in Dark Mode

## 3 Hypotheses

### H1 ⭐ (Most Likely): Conditional rendering removes elements from DOM
`showTwoButtons` in `App.tsx:447` is `false` during capture/execution → all buttons + avatar are **unmounted**.

### H2: `mix-blend-mode: difference` visual issue
Buttons use `mix-blend-mode: difference` but intermediate bloom overlays could cause low-contrast blending. Avatar has no blend mode at all.

### H3: Bloom overlay stacking context
Bloom z-index:10 vs buttons z-index:100 — could be isolated by parent stacking context.

## Testing Order
1. **H1 first** → Always render buttons/avatar, remove `showTwoButtons` gating
2. **H2 if needed** → Adjust blend mode / avatar visibility in dark mode
3. **H3 if needed** → Fix stacking context isolation

See: `_artifacts/` for full plan
