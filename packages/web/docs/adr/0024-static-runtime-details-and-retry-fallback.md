---
status: accepted
supersedes: 0018-profiles-are-fetched-at-runtime-as-static-json.md
---

# Profiles and non-Profile Detail buckets are fetched at runtime with Tagline + retry fallback

## Context

[ADR 0018](0018-profiles-are-fetched-at-runtime-as-static-json.md) established static runtime JSON fetching for **Profiles** (`profiles/<locale>/<slug>.json`) and specified that a failed **Profile** fetch falls back silently to the entity’s bundled **Description**. With [root ADR 0011](../../../../docs/adr/0011-vertical-mark-detail-split-and-two-tier-chunks.md), **Descriptions**, images, and Wikipedia URLs are removed from the bundled Mark chunks so timeline rendering never downloads prose or media upfront.

## Decision

- `web` fetches two static JSON asset trees from its own origin at runtime (served in dev and copied verbatim into `dist` by `vite-plugins/profiles-static.ts`):
  - `profiles/<locale>/<slug>.json` for entities with `hasProfile: true` (carrying `wikipediaUrl`, `image`, and `imageAttribution` directly).
  - `details/<locale>/<0..f>.json` (16 FNV-1a slug-hashed buckets) for entities without a **Profile**.
- Both Profiled and non-Profile entities open the detail panel immediately using their already-loaded Mark fields (`name`, dates, **Tagline**) over a quiet body placeholder.
- Because **Descriptions** are no longer bundled in Mark chunks, a failed **Profile** or Detail bucket fetch shows the Mark’s **Tagline** + dates + a quiet retry action instead of falling back to **Description**. Failed requests are not cached, so clicking retry or reopening refetches.

## Consequences

- Both `profiles/` and `details/` use unhashed filenames on GitHub Pages, sharing the same deploy cache window already accepted in ADR 0018.
- Resolved Detail buckets stay cached in memory for the visit, warming ~1/16th of non-Profile entities per fetch.
- [ADR 0023](0023-selection-and-connections-surface-without-raising-detail-level.md)’s UX decision (surfacing **Selection** and **Connections** without raising **Detail Level**) remains in effect, now backed directly by `marks.core` + `marks.extended` without `profile-slugs`, `profile.subject`, or `connection.mark`.
