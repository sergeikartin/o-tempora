---
status: accepted
supersedes: 0006-detail-level-merges-data-depth-and-payload-tier.md
---

# Vertical Mark/Detail split replaces 4-level delta chunks with 2 Mark tiers and 16 Detail buckets

## Context

Under [ADR 0006](0006-detail-level-merges-data-depth-and-payload-tier.md), each **Lane** emitted 4 **Detail Level** delta files per **Locale** (12 files/Locale) carrying full entity records — including **Description**, `wikipediaUrl`, `image`, and `imageAttribution`. Across 4,611 entities, those detail-panel-only fields accounted for ~81% of gzipped bytes (~999 KB of 1,224 KB gz in English), forcing `web` to maintain:

- 12 delta files per **Locale** (`<lane>.detail[1-4].json`),
- a separate `search-index.json` (~113 KB gz) so **Search** wouldn’t download ~1 MB gz of Deep Cut **Descriptions**, and
- `profile-slugs.json`, `profile.subject`, and `connection.mark` ([web ADR 0023](../../packages/web/docs/adr/0023-selection-and-connections-surface-without-raising-detail-level.md)) so cold **Entity Links** to Profiled Deep Cut entities could bypass `detail4`.

Because **Profiles** replace **Descriptions** for curated subjects while the long tail remains on **Description** permanently, bundling **Descriptions** and image metadata into timeline chunks made every timeline load pay for prose most visitors never open.

## Decision

Split the published dataset vertically into **Marks** (timeline rendering, **Minimap**, filters, and **Search**) and lazy **Detail** payloads:

1. **Lean Mark tiers (2 files per Locale, all 3 Lanes combined)**:
   - `marks.core(.ru).json`: Levels 1+2 (`Legendary` + `Mainstream`, ~21 KB gz EN / ~25 KB RU), loaded eagerly and modulepreloaded; also drives the prerendered default viewport.
   - `marks.extended(.ru).json`: Levels 3+4 (`Specialized` + `Deep Cut`, ~271 KB gz EN / ~305 KB RU), idle-prefetched on normal connections and loaded on demand on Save-Data/2G or when switching **Detail Level**, typing in **Search**, or opening an off-level **Entity Link** / **Connection**.
   - **Detail Level** remains the 4-preset UI filter (`Legendary`, `Mainstream`, `Specialized`, `Deep Cut`), decoupled from a 1:1 file split.
2. **Lazy Detail buckets for non-Profile entities**:
   - Detail-panel-only fields (`description`, `wikipediaUrl`, `image`, `imageAttribution`) are emitted into 16 deterministic FNV-1a slug-hashed static JSON buckets per **Locale** (`details/<locale>/<0..f>.json`, ~60 KB gz avg, 32 files total across EN+RU), fetched at runtime and cached per bucket.
   - Profiled entities (`hasProfile: true`) carry `wikipediaUrl`, `image`, and `imageAttribution` directly inside `profiles/<locale>/<slug>.json` (omitting `description`) and are excluded from Detail buckets so opening a Profiled entity is always one request.
3. **Removals**:
   - Drop `search-index(.ru).json`: **Search** runs directly over `marks.core` + `marks.extended`.
   - Drop `profile-slugs(.ru).json`, `profile.subject`, and `connection.mark`: **Marks** have a single source of truth; **Selection** and **Connections** continue to surface without raising **Detail Level**.

## Considered Options

- **Omit `description` only for Profiled entities**: Rejected; 99% of `detail2–4` entities lack Profiles, so `people.detail4.json` would remain ~860 KB gz.
- **Single Mark file per Locale (~289 KB gz eager)**: Rejected; ~13× heavier initial load on mobile/slow connections compared to a ~21 KB gz `core` tier.
- **64 Detail buckets (~16 KB gz/fetch) or per-entity Detail JSON (~9,000 files)**: 16 buckets (~60 KB gz avg, 32 files total) keeps GitHub Pages deploy overhead minimal while warming the cache for ~280 entities per fetch.
- **Fetch Wikipedia REST summaries at runtime**: Rejected; adds a third-party runtime dependency and breaks self-contained static hosting.

## Consequences

- Eager timeline data drops from ~94 KB gz (6 chunks) to ~21 KB gz (1 chunk) in English.
- Opening a non-Profile entity is now asynchronous (matching **Profiles**); see [web ADR 0024](../../packages/web/docs/adr/0024-static-runtime-details-and-retry-fallback.md).
- `DETAIL_BUCKET_COUNT` and `detailBucketForSlug` live in `packages/shared-types` so `data-pipeline` and `web` share the exact bucket hash.
