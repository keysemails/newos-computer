# Marble Place – Final Walkthrough

## Problems Reported
1. `marble-place` tool was not discovered or rendered by the agent
2. Map showed "Unknown Place" instead of the actual place name
3. Map appeared during the dark terminal view but not on the white response page

## Root Causes & Fixes

| # | Root Cause | Fix | File |
|---|-----------|-----|------|
| 1 | Hardcoded capability lists missing `marble-place` | Added to all 3 adapters | [adapter.ts](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Core/opencode-kernel/adapter.ts) |
| 2 | Committer never emitted `UI_PATCH` | Added `sendToUi()` + `UI_TOOLS` map | [committer.ts](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Core/opencode-kernel/committer.ts) |
| 3 | LLM sends `{location}` but component expected `{placeName}` | Added `location` alias + `resolvedName` fallback | [MarblePlace.tsx](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Core/a2ui/src/components/MarblePlace.tsx) |
| 4 | Surfaces rendered below response text, hidden during idle | Moved surfaces above response, visible in `idle` + `response` | [App.tsx](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Core/a2ui/src/App.tsx) |
| 5 | 15 zombie `harness.ts` processes running stale code | Killed all zombies, clean restart | — |
| 6 | Gateway serves static build, changes required rebuild | Ran `npm run build` in a2ui | — |

## Before & After

````carousel
![Before — map shows "Unknown Place"](file:///Users/sofianedelloue/.gemini/antigravity/brain/bd057178-ff18-4343-b6c3-de4cb95b013d/paris_map_rendered_1771358792201.png)
<!-- slide -->
![After — map shows "Paris" on white response page](file:///Users/sofianedelloue/.gemini/antigravity/brain/bd057178-ff18-4343-b6c3-de4cb95b013d/newos_a2ui_screenshot_1771362681426.png)
````

## Key Code Changes

### [MarblePlace.tsx](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Core/a2ui/src/components/MarblePlace.tsx) — location alias
```diff
 export interface MarblePlaceProps {
   placeName?: string;
+  location?: string;
   ...
 }
 
 export const MarblePlace: FC<MarblePlaceProps> = ({
-  placeName = "Unknown Place",
+  placeName,
+  location,
   ...
 }) => {
+  const resolvedName = placeName || location || "Unknown Place";
```

### [App.tsx](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Core/a2ui/src/App.tsx) — surfaces above response
```diff
+      {/* Surfaces above response text, visible during idle + response */}
+      {surfaces.length > 0 && (uiState === "response" || uiState === "idle") && (
+        <div className="surfaces">...</div>
+      )}
+
       {/* Response text below */}
       {uiState === "response" && response && (
         <div className="response">...</div>
       )}
-
-      {/* OLD: surfaces were hidden below response */}
-      {surfaces.length > 0 && (uiState === "response" || uiState === "execution") && (...)}
```
