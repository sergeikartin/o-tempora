---
status: superseded
date: 2026-12-26
supersedes: 0023-selection-and-connections-surface-without-raising-detail-level.md
superseded-by: ../../../docs/adr/0015-overview-pages-profiles-only-timeline-and-era-lens.md
---

# Unprofiled off-level opens raise Detail Level to the minimum required tier

## Context

`packages/web/docs/adr/0023-selection-and-connections-surface-without-raising-detail-level.md` kept Detail Level unchanged when opening an off-level entity and surfaced its mark (and Profile Connections) only while `DetailPanel` remained open. In practice, closing `DetailPanel` made the mark vanish immediately, leaving visitors disoriented.

With `docs/adr/0014-profile-first-era-jumps-and-mainstream-profile-inclusion.md`, all profiled entities now live on dedicated Profile Pages, ship in `marks.core` / Mainstream, and redirect from `/timeline/?e=<profiled-slug>` to `/<slug>/`. `DetailPanel` on `/timeline/` now serves unprofiled entities only.

## Decision

- When an unprofiled entity below the active Detail Level is opened on `/timeline/` (via `/timeline/?e=<slug>` or Timeline Search), raise Detail Level automatically to the minimum tier whose floor includes it (`Specialized` or `Deep Cut`), never downgrading an already deeper level.
- Search results continue to omit Detail Level badges.
- Rare unprofiled entities whose Fame Score falls below even Deep Cut’s floor (for example, opened from a Profile Page’s “All peers” list) switch to `Deep Cut` and stay surfaced for the visit until the visitor manually changes Detail Level.
- Remove temporary Profile Connections surfacing (`connectionSlugs`) and the profiled-entity summary mode from `DetailPanel` and `useDetailPanelContent`.

## Consequences

- Closing `DetailPanel` after opening any unprofiled entity leaves its mark visible on the timeline.
- Explicitly lowering Detail Level below an open unprofiled Selection hides its mark and displays the `"Hidden by filters"` note in `DetailPanel`.
- Supersedes `packages/web/docs/adr/0023-selection-and-connections-surface-without-raising-detail-level.md`.
