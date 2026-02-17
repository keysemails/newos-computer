# Store Restructure — Flat UUID Spaces with Gardener-Inferred Taxonomy

## New Layout

```
~/newOS/Store/
├── <space-uuid>/                     # One folder per space
│   ├── space.yaml                    # Metadata (created_at, intent, source, tags)
│   ├── <session-uuid>.md             # Session files directly in the space
│   ├── <session-uuid>.md
│   ├── <session-uuid>.trace.jsonl    # Companion trace per session
│   └── ...
├── <space-uuid>/
│   └── ...
└── .indexes/                         # Gardener-created pointers (metadata layer)
    ├── by-domain/
    │   ├── 04_engineering.yaml       # { spaces: [uuid, uuid, ...] }
    │   └── ...
    ├── by-project/
    │   └── newos-dev.yaml
    ├── by-goal/
    │   └── ...
    └── timeline.yaml                 # Chronological list of all spaces
```

> [!IMPORTANT]
> Domains, goals, projects are **never** part of the write path. They're inferred by gardeners and stored as index pointers.

---

## Files to Change

### Core/schemas
- **[MODIFY] [job-envelope.ts](file:///Users/sofianedelloue/newos/Core/schemas/job-envelope.ts)** — `context` becomes `{ space_id?: uuid, tags?: string[] }`

### Core/store
- **[MODIFY] [session-path.ts](file:///Users/sofianedelloue/newos/Core/store/session-path.ts)** — `resolveSessionPath(space_id)` → `Store/<space_id>/`; add `createSpace()`
- **[MODIFY] [schemas.ts](file:///Users/sofianedelloue/newos/Core/store/schemas.ts)** — Remove DOMAINS, add `SpaceMetadataSchema`, simplify `SessionMetadataSchema`
- **[MODIFY] [session-writer.ts](file:///Users/sofianedelloue/newos/Core/store/session-writer.ts)** — Write `<session-uuid>.md` directly in space folder
- **[MODIFY] [retention.ts](file:///Users/sofianedelloue/newos/Core/store/retention.ts)** — Walk `Store/` (skip `.indexes/`)
- **[MODIFY] [store.test.ts](file:///Users/sofianedelloue/newos/Core/store/store.test.ts)** — Update fixtures

### Core/gateway
- **[MODIFY] [schemas.ts](file:///Users/sofianedelloue/newos/Core/gateway/schemas.ts)** — New context shape
- **[MODIFY] [index.ts](file:///Users/sofianedelloue/newos/Core/gateway/index.ts)** — Mint UUID instead of domain defaults
- **[MODIFY] [webhook.ts](file:///Users/sofianedelloue/newos/Core/gateway/webhook.ts)** — New context shape
- **[MODIFY] [triggerd.ts](file:///Users/sofianedelloue/newos/Core/gateway/triggerd.ts)** — Remove hardcoded domain
- **[MODIFY] [validate.test.ts](file:///Users/sofianedelloue/newos/Core/gateway/validate.test.ts)** — Update fixtures

### Core/gardener
- **[MODIFY] [scanner.ts](file:///Users/sofianedelloue/newos/Core/gardener/scanner.ts)** — Walk spaces, skip `.indexes/`
- **[NEW] [classifier.ts](file:///Users/sofianedelloue/newos/Core/gardener/classifier.ts)** — Reads spaces, infers domain/goal/project, writes index pointers

## Migration
Existing Store directories are empty scaffolds — delete and recreate.
