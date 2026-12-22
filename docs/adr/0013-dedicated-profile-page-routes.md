---
status: accepted
date: 2026-12-22
---

# Dedicated root-level Profile Page routes (`/<slug>/`, `/ru/<slug>/`)

## Context

`docs/adr/0007-landing-and-timeline-split-into-four-routes.md` split the app into four static routes (`/`, `/ru/`, `/timeline/`, `/ru/timeline/`), and `docs/adr/0009-selection-is-one-entity-and-profiles-replace-the-comparison.md` rendered Profiles inside the `440px` `DetailPanel` drawer on the timeline. That narrow drawer presents a person’s Profile text in isolation: visitors cannot plot Key Moments alongside contemporary World Events, explore overlapping contemporaries across generations, or browse from profile to profile in a focused reading view.

## Decision

Add a dedicated **Profile Page** at `/<slug>/` (English) and `/ru/<slug>/` (Russian) for every Person with `hasProfile: true` in that Locale:

- Clicking a profiled Person’s Mark on the timeline or picking one in Timeline Search navigates directly to `/<slug>/` (or `/ru/<slug>/`).
- Unprofiled People, Conflicts, and Milestones continue opening `DetailPanel` on `/timeline/?e=<slug>`.
- Arriving directly at `/timeline/?e=<slug>` for a profiled Person (for instance via `"View on Timeline ↗"` on a Profile Page) does **not** redirect back to `/<slug>/` — it frames and highlights the Mark on the timeline and offers an `"Open Profile Page →"` action, preventing redirect loops.
- Landing Page Curiosities whose lead entity is a profiled Person link directly to `/<slug>/#moment-<n>` or `/<slug>/#fact-<n>` (and `/ru/<slug>/#...`).
- A shared reserved-slug guard (`RESERVED_ROOT_SLUGS` and `isReservedRootSlug` in `@o-tempora/shared-types`, enforced in both `data-pipeline` output and the Vite build plugin) blocks any entity slug from colliding with root routes, static asset directories (`timeline`, `assets`, `profiles`, `details`, `about`, `help`, `search`, `api`, `404`), or 2-letter locale codes.

## Consequences

- Every profiled Person has a clean, canonical, crawlable root-level URL across both locales while preserving the `/<slug>/` namespace if Conflicts or Milestones gain Profile Pages later.
- Unknown slugs and unprofiled entities have no generated HTML shell and naturally return `404` via `404.html` (`appType: 'mpa'`).
- Amends `docs/adr/0007` (adds root-level Profile Page routes alongside the four Landing/Timeline routes) and `docs/adr/0009` (replaces `DetailPanel` as the primary reading surface for profiled People while keeping `DetailPanel` for unprofiled entities, Conflicts, Milestones, and direct `/timeline/?e=<slug>` visits).
