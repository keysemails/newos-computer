# Codex Mission: A2UI Place Display Component (KDE Marble)

**Target:** `newOS/Core/a2ui/` (React + Vite + Bun) + `newOS/Controls/`
**Objective:** Build the first real A2UI component — a **place display** powered by KDE Marble (OSM tiles via Leaflet.js). Register it as both a **tool** and a **UI component** in Controls. Write a hello-world test. Run everything locally.

---

## 1. What is KDE Marble?

KDE Marble (`github.com/KDE/marble`) is an open-source virtual globe and world atlas. It's a C++/Qt desktop application. On macOS, install locally:

```bash
brew install marble
```

Since Marble is a native C++ app (not a JS library), for the **web-based A2UI component** we use **Leaflet.js** to render the same OpenStreetMap tile data that Marble uses. This gives us an interactive map in the browser that can display any place in the world.

---

## 2. What to Build

### 2.1 A2UI Component: `marble-place`
A React component that displays any place asked by the user, rendered inside a UI container:
- **80% of viewport** width and height
- **Rounded corners** (24px border-radius)
- **10% margin** on all sides
- Interactive map (OSM tiles via Leaflet) + place info overlay

### 2.2 Controls Tool: `marble-place`
A tool artifact in `Controls/tools/` that the agent can invoke to look up and display a place.

### 2.3 Controls A2UI Component: `marble-place`
A component artifact in `Controls/a2ui/` defining the JSON schema for the component.

---

## 3. Existing Codebase Context

### A2UI App (`newOS/Core/a2ui/`)
- **Stack:** React 18 + Vite + Bun
- **Build:** `cd newOS/Core/a2ui && bun run build`
- **Dev:** `cd newOS/Core/a2ui && bun run dev` (port 3211)
- **Test:** `cd newOS/Core/a2ui && bun test`
- **Gateway serves built files** at `http://localhost:3210`

### SurfaceRenderer Registry (`src/SurfaceRenderer.tsx`)
Components are registered in a flat map. The agent selects from this catalog:
```typescript
const registry: Record<string, FC<Record<string, unknown>>> = {
  "voice-listen": VoiceListen,
  "media-gallery": MediaGallery,
  "ui-confirm": UIConfirm,
  "ui-clarify-form": UIClarifyForm,
  "diff-viewer": DiffViewer,
  "timeline": Timeline,
};
```
**Add `"marble-place": MarblePlace` to this registry.**

### Surface Types (`src/types.ts`)
```typescript
type SurfaceComponent = { component: string; props: Record<string, unknown> };
type Surface = { surface_id: string; components: SurfaceComponent[]; interactive: boolean; updated_at: number };
```

### Gateway WebSocket (`ws://localhost:3210/ws`)
Agent sends `UI_PATCH` messages to render surfaces:
```json
{ "type": "UI_PATCH", "surface_id": "xyz", "patch": [
  { "op": "add", "path": "/components/-", "value": { "component": "marble-place", "props": { "placeName": "Eiffel Tower", "lat": 48.8584, "lng": 2.2945 } } }
], "interactive": true }
```

### Controls Tool Format (`Controls/tools/*.tool.md`)
```yaml
---
id: filesystem-read
kind: tool
name: Filesystem Read
description: Read-only file and directory access tool.
version: 1.0.0
tags: [filesystem, read]
inputs:
  path: string
outputs:
  content: string
  entries: array
type: local
side_effects: [read]
auth_required: false
---
```

### Controls A2UI Component Format (`Controls/a2ui/*.component.json`)
```json
{
  "id": "media-gallery",
  "kind": "a2ui-component",
  "name": "Media Gallery",
  "description": "Responsive gallery for photos, videos, and audio items.",
  "tags": ["media", "gallery"],
  "props": { "items": { "type": "array" }, "layout": { "type": "string" } },
  "events": ["item-click"]
}
```

### Existing Test (`src/surface-manager.test.ts`)
Uses `bun:test`:
```typescript
import { describe, expect, test } from "bun:test";
```

---

## 4. Step-by-Step Implementation

### Step 1: Install Leaflet.js
```bash
cd newOS/Core/a2ui
bun add leaflet
bun add -d @types/leaflet
```

### Step 2: Create `src/components/MarblePlace.tsx`
```tsx
import { useEffect, useRef, type FC } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

export interface MarblePlaceProps {
  placeName?: string;
  placeDescription?: string;
  placeImageUrl?: string;
  placeAddress?: string;
  placeRating?: number;
  placeCategory?: string;
  lat?: number;
  lng?: number;
  zoom?: number;
  [key: string]: unknown;
}

export const MarblePlace: FC<MarblePlaceProps> = ({
  placeName = "Unknown Place",
  placeDescription,
  placeImageUrl,
  placeAddress,
  placeRating,
  placeCategory,
  lat = 48.8584,
  lng = 2.2945,
  zoom = 15,
}) => {
  const mapRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);

  useEffect(() => {
    if (!mapRef.current || mapInstanceRef.current) return;

    const map = L.map(mapRef.current).setView([lat, lng], zoom);
    mapInstanceRef.current = map;

    // Use OpenStreetMap tiles (same data source as KDE Marble)
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors | KDE Marble',
      maxZoom: 19,
    }).addTo(map);

    // Add marker for the place
    const marker = L.marker([lat, lng]).addTo(map);
    marker.bindPopup(`<b>${placeName}</b>${placeAddress ? `<br/>${placeAddress}` : ""}`).openPopup();

    return () => {
      map.remove();
      mapInstanceRef.current = null;
    };
  }, [lat, lng, zoom, placeName, placeAddress]);

  return (
    <div className="marble-container">
      {/* Map area */}
      <div className="marble-map" ref={mapRef} />

      {/* Info overlay */}
      <div className="marble-info">
        {placeImageUrl && (
          <img className="marble-thumb" src={placeImageUrl} alt={placeName} />
        )}
        <div className="marble-details">
          <h2 className="marble-title">{placeName}</h2>
          <div className="marble-meta">
            {placeCategory && <span className="marble-tag">{placeCategory}</span>}
            {placeRating != null && <span className="marble-rating">★ {placeRating}</span>}
          </div>
          {placeAddress && <p className="marble-address">{placeAddress}</p>}
          {placeDescription && <p className="marble-desc">{placeDescription}</p>}
        </div>
      </div>
    </div>
  );
};
```

### Step 3: Add CSS to `src/index.css`
Append the following:
```css
/* ── Marble Place Component ── */
.marble-container {
  position: fixed;
  top: 10%;
  left: 10%;
  width: 80%;
  height: 80%;
  border-radius: 24px;
  background: var(--bg, #fff);
  border: 1px solid var(--border, #e0e0e0);
  overflow: hidden;
  display: flex;
  flex-direction: column;
  box-shadow: 0 8px 32px rgba(0,0,0,0.12);
  z-index: 50;
}

.marble-map {
  flex: 1;
  min-height: 0;
  border-radius: 24px 24px 0 0;
}

.marble-info {
  display: flex;
  gap: 1rem;
  padding: 1.25rem 1.5rem;
  background: var(--bg, #fff);
  border-top: 1px solid var(--border, #e0e0e0);
}

.marble-thumb {
  width: 64px;
  height: 64px;
  border-radius: 12px;
  object-fit: cover;
  flex-shrink: 0;
}

.marble-details { flex: 1; min-width: 0; }

.marble-title {
  margin: 0;
  font-family: var(--sans, 'Inter', sans-serif);
  font-size: 1.25rem;
  font-weight: 600;
  color: var(--text, #000);
}

.marble-meta {
  display: flex;
  gap: 0.5rem;
  align-items: center;
  margin-top: 0.25rem;
}

.marble-tag {
  font-size: 0.75rem;
  color: var(--text-dim, #888);
  background: #f5f5f5;
  padding: 0.15rem 0.5rem;
  border-radius: 8px;
}

.marble-rating { font-size: 0.8rem; color: #d4a017; }

.marble-address {
  font-family: var(--mono, monospace);
  font-size: 0.8rem;
  color: var(--text-dim, #888);
  margin: 0.5rem 0 0;
}

.marble-desc {
  font-size: 0.9rem;
  line-height: 1.5;
  color: var(--text, #000);
  margin: 0.5rem 0 0;
}

/* Fix Leaflet z-index inside marble */
.marble-map .leaflet-pane { z-index: 1; }
.marble-map .leaflet-control { z-index: 2; }
```

### Step 4: Register in `src/SurfaceRenderer.tsx`
Add import and registry entry:
```typescript
import { MarblePlace } from "./components/MarblePlace";

// In the registry object, add:
  "marble-place": MarblePlace as FC<Record<string, unknown>>,
```

### Step 5: Create Controls Tool — `Controls/tools/marble-place.tool.md`
```markdown
---
id: marble-place
kind: tool
name: Marble Place Display
description: Display any place in the world on an interactive map using KDE Marble / OpenStreetMap tiles. Renders an A2UI surface with map, marker, and place info.
version: 1.0.0
tags: [map, place, location, marble, geography]
inputs:
  placeName: string
  lat: number
  lng: number
  placeAddress: string (optional)
  placeDescription: string (optional)
  placeCategory: string (optional)
  placeRating: number (optional)
  placeImageUrl: string (optional)
  zoom: number (optional, default 15)
outputs:
  surface_id: string
  rendered: boolean
type: ui
side_effects: [render]
auth_required: false
safe_mode: Read-only map display, no data mutation.
a2ui_component: marble-place
---
Display a place on an interactive map. When invoked, the agent sends a `UI_PATCH` message
to the A2UI renderer with the `marble-place` component and the place properties.

## Usage
The pipeline synthesizer should generate a UI_PATCH like:
```json
{
  "type": "UI_PATCH",
  "surface_id": "marble-<uuid>",
  "patch": [{
    "op": "add",
    "path": "/components/-",
    "value": {
      "component": "marble-place",
      "props": {
        "placeName": "Eiffel Tower",
        "lat": 48.8584,
        "lng": 2.2945,
        "placeAddress": "Champ de Mars, Paris",
        "placeCategory": "Landmark",
        "placeRating": 4.7
      }
    }
  }],
  "interactive": true
}
```
```

### Step 6: Create Controls A2UI Component — `Controls/a2ui/marble-place.component.json`
```json
{
  "id": "marble-place",
  "kind": "a2ui-component",
  "name": "Marble Place Display",
  "description": "Interactive map displaying any place in the world. Uses OSM tiles (KDE Marble data source). Renders at 80% viewport with rounded corners and 10% margin.",
  "tags": ["map", "place", "marble", "location", "geography"],
  "props": {
    "placeName": { "type": "string", "description": "Name of the place" },
    "lat": { "type": "number", "description": "Latitude" },
    "lng": { "type": "number", "description": "Longitude" },
    "zoom": { "type": "number", "description": "Map zoom level (default 15)" },
    "placeDescription": { "type": "string", "description": "Description text" },
    "placeImageUrl": { "type": "string", "description": "URL to place thumbnail" },
    "placeAddress": { "type": "string", "description": "Physical address" },
    "placeRating": { "type": "number", "description": "Rating (0-5)" },
    "placeCategory": { "type": "string", "description": "Category tag" }
  },
  "events": ["place-click", "map-move"]
}
```

### Step 7: Update Registries
Append to `Controls/tools/registry.md`:
```
| `marble-place` | Display any place on an interactive map (KDE Marble / OSM tiles) |
```

Append to `Controls/a2ui/registry.md`:
```
| `marble-place` | Interactive map place display (KDE Marble / OSM) |
```

### Step 8: Write Hello-World Test — `src/marble-place.test.ts`
```typescript
import { describe, expect, test } from "bun:test";
import { SurfaceManager } from "./surface-manager";

describe("Marble Place — A2UI Hello World", () => {
  test("renders marble-place via UI_PATCH", () => {
    const manager = new SurfaceManager(5);
    manager.applyPatch({
      type: "UI_PATCH",
      surface_id: "marble-test",
      patch: [{
        op: "add",
        path: "/components/-",
        value: {
          component: "marble-place",
          props: {
            placeName: "Eiffel Tower",
            lat: 48.8584,
            lng: 2.2945,
            placeAddress: "Champ de Mars, 5 Av. Anatole France, Paris",
            placeCategory: "Landmark",
            placeRating: 4.7,
            zoom: 15,
          },
        },
      }],
      interactive: true,
    });

    const surfaces = manager.list();
    expect(surfaces).toHaveLength(1);
    expect(surfaces[0].surface_id).toBe("marble-test");
    expect(surfaces[0].components).toHaveLength(1);
    expect(surfaces[0].components[0].component).toBe("marble-place");
    expect(surfaces[0].components[0].props.placeName).toBe("Eiffel Tower");
    expect(surfaces[0].components[0].props.lat).toBe(48.8584);
    expect(surfaces[0].components[0].props.lng).toBe(2.2945);
  });

  test("multiple places create separate surfaces", () => {
    const manager = new SurfaceManager(5);

    manager.applyPatch({
      type: "UI_PATCH",
      surface_id: "marble-paris",
      patch: [{ op: "add", path: "/components/-", value: { component: "marble-place", props: { placeName: "Eiffel Tower", lat: 48.8584, lng: 2.2945 } } }],
      interactive: true,
    });

    manager.applyPatch({
      type: "UI_PATCH",
      surface_id: "marble-tokyo",
      patch: [{ op: "add", path: "/components/-", value: { component: "marble-place", props: { placeName: "Tokyo Tower", lat: 35.6586, lng: 139.7454 } } }],
      interactive: true,
    });

    const surfaces = manager.list();
    expect(surfaces).toHaveLength(2);
    const names = surfaces.map(s => s.components[0].props.placeName);
    expect(names).toContain("Eiffel Tower");
    expect(names).toContain("Tokyo Tower");
  });
});
```

---

## 5. Verification

```bash
# 1. Install deps
cd newOS/Core/a2ui && bun add leaflet && bun add -d @types/leaflet

# 2. Run tests (existing + new)
bun test

# 3. Build
bun run build

# 4. Verify build produces dist/ with no errors
ls dist/
```

### Checklist
```
□ bun add leaflet @types/leaflet succeeds
□ MarblePlace.tsx component created
□ CSS added to index.css (80% viewport, rounded corners, 10% margin)
□ SurfaceRenderer registry includes "marble-place"
□ Controls/tools/marble-place.tool.md created
□ Controls/a2ui/marble-place.component.json created
□ Both registries updated
□ marble-place.test.ts passes
□ bun test passes ALL tests (existing + new)
□ bun run build succeeds with zero errors
```

---

## 6. Do NOT Modify
- `src/App.tsx` (state machine is unchanged)
- `src/ws-client.ts`
- `src/surface-manager.ts`
- `src/patch-engine.ts`
- `src/surface-manager.test.ts` (existing test)
- Any existing component files
