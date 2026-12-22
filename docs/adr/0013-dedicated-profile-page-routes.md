---
status: accepted
date: 2026-12-22
---

# Dedicated root-level Profile Page routes (`/<slug>/`, `/ru/<slug>/`)

## Context

`docs/adr/0007-landing-and-timeline-split-into-four-routes.md` split the app into four static routes (`/`, `/ru/`, `/timeline/`, `/ru/timeline/`), and `docs/adr/0009-selection-is-one-entity-and-profiles-replace-the-comparison.md` rendered Profiles inside the `440px` `DetailPanel` drawer on the timeline. That narrow drawer presents an entity’s Profile text in isolation: visitors cannot plot Key Moments alongside contemporary World Events, explore overlapping contemporaries, or browse from profile to profile in a focused reading view.

## Decision

Add a dedicated **Profile Page** at `/<slug>/` (English) and `/ru/<slug>/` (Russian) for every entity (Person, Conflict, ConflictEvent, or Milestone) with `hasProfile: true` in that Locale:

- Clicking any profiled entity’s Mark on the timeline or picking one in Timeline Search navigates directly to `/<slug>/` (or `/ru/<slug>/`).
- Unprofiled People, Conflicts, and Milestones continue opening `DetailPanel` on `/timeline/?e=<slug>`.
- Arriving directly at `/timeline/?e=<slug>` for a profiled entity (for instance via `"View on Timeline ↗"` on a Profile Page) does **not** redirect back to `/<slug>/` — it frames and highlights the Mark on the timeline and offers an `"Open Profile Page →"` action, preventing redirect loops.
- Landing Page Curiosities link directly to `/<slug>/#moment-<n>` or `/<slug>/#fact-<n>` (and `/ru/<slug>/#...`).
- For Conflicts and Milestones, the sticky timeline frames at least a 30-year contextual window around short/point events, the People column groups living figures by Occupation Domain (with Connections pinned first and Before/After bands), and Container Conflicts surface their nested sub-conflicts (`parentId`) in the World Events column.
- A shared reserved-slug guard (`RESERVED_ROOT_SLUGS` and `isReservedRootSlug` in `@o-tempora/shared-types`, enforced in both `data-pipeline` output and the Vite build plugin) blocks any entity slug from colliding with root routes, static asset directories (`timeline`, `assets`, `profiles`, `details`, `about`, `help`, `search`, `api`, `404`), or 2-letter locale codes.

## Consequences

- Every profiled Person, Conflict, and Milestone has a clean, canonical, crawlable root-level URL across both locales.
- Unknown slugs and unprofiled entities have no generated HTML shell and naturally return `404` via `404.html` (`appType: 'mpa'`).
- Amends `docs/adr/0007` (adds root-level Profile Page routes alongside the four Landing/Timeline routes) and `docs/adr/0009` (replaces `DetailPanel` as the primary reading surface for profiled entities while keeping `DetailPanel` for unprofiled entities and direct `/timeline/?e=<slug>` visits).
