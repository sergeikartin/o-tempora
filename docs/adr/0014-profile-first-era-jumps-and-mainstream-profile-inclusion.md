---
status: superseded
date: 2026-12-26
supersedes: 0010-deep-cut-includes-curated-people.md
superseded-by: 0015-overview-pages-profiles-only-timeline-and-era-lens.md
---

# Profile-first navigation, era-jump timeline links, and Mainstream Profile inclusion

## Context

`docs/adr/0013-dedicated-profile-page-routes.md` gave every profiled entity a dedicated Profile Page (`/<slug>/`, `/ru/<slug>/`) while keeping `"View on Timeline ↗"` linked to `/timeline/?e=<slug>`. That created two disorienting effects:

1. Clicking from a Profile Page to the timeline re-opened the exact same entity inside the compact `DetailPanel` drawer.
2. For the handful of profiled entities below Mainstream’s Fame Score floor (such as Mary Shelley at HPI 79.46), closing that drawer made the entity’s mark disappear immediately because Detail Level remained at Mainstream.

Meanwhile, neither the Landing Page nor Profile Pages offered a direct top-level link to `/timeline/` as a separate panoramic explore view.

## Decision

1. **Profile-first discovery with Timeline as a separate explore mode**:
   - The Landing Page keeps Curiosities → Profile Pages as its primary call to action and adds a `Timeline` link in the top header.
2. **Era-jump links (`?from=<start>&to=<end>`) replace Profile → Timeline entity links**:
   - The Profile timeline’s `See era on Timeline` action (placed directly above `ProfileTimeline`) links to `/timeline/?from=<start>&to=<end>` (astronomical integer start and end years, negative for BCE).
   - Arriving at `/timeline/?from=<start>&to=<end>` keeps the default zoom and centers horizontally on the interval’s midpoint with no mark highlighted and no `DetailPanel` open. Once the visitor pans or zooms, `from`/`to` are cleared via `replaceState` so the address bar never goes stale.
3. **`/timeline/?e=<profiled-slug>` redirects to the Profile Page**:
   - Direct visits to `/timeline/?e=<slug>` where `<slug>` has a shipped Profile in the active Locale redirect via `location.replace` to `/<slug>/` (or `/ru/<slug>/`).
   - `DetailPanel` on `/timeline/` exclusively serves unprofiled entities (from Profile Search, World Events, peer peeks, timeline clicks, and direct Entity Links).
4. **All profiled entities are included from Mainstream downward**:
   - Any entity with `hasProfile: true` satisfies `meetsFameScoreFloor` at Mainstream and deeper Detail Levels (`Mainstream`, `Specialized`, `Deep Cut`) and ships in `marks.core`.
   - `Legendary` stays strictly fame-gated.
   - The hardcoded `DEEP_CUT_PEOPLE = ['mary-shelley']` exception from `docs/adr/0010` is retired.

## Consequences

- Visitors browsing from a Profile to its era land on a clean panoramic timeline where the subject’s mark is already present at Mainstream (no duplicate drawer and no disappearing mark).
- `DetailPanel` drops its profiled-entity summary mode, `"Open Profile Page →"` CTA, and Profile Connections surfacing.
- Supersedes `docs/adr/0010-deep-cut-includes-curated-people.md` and amends `docs/adr/0013-dedicated-profile-page-routes.md`.
