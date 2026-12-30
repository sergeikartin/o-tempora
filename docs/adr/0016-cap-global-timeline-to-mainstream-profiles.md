---
status: accepted
date: 2026-12-30
---

# Cap the Global Timeline to L1+L2 (Legendary + Mainstream) Profiles

## Context

[ADR 0015](0015-overview-pages-profiles-only-timeline-and-era-lens.md) removed zoom and the Detail Level switch from the Global Timeline (`/timeline/`, `/ru/timeline/`) and rendered every entity with `hasProfile === true`. At the time, only the ~324 Legendary + Mainstream (L1+L2) entries were profiled.

As Specialized (L3, ~494 entries) and Deep Cut (L4) Profiles are authored, rendering every profiled entity on the fixed-scale Global Timeline expands the People lane in the 19th–20th centuries from ~41 rows to ~117 rows (~823 total marks across all lanes), crowding the panoramic overview. Meanwhile, `row-assignment.ts` still elevated low-fame profiled entries into the Mainstream row-packing tier via `meetsFameScoreFloor`, allowing L3/L4 Profile authoring to shift L1+L2 row assignments.

## Decision

Amends [ADR 0015](0015-overview-pages-profiles-only-timeline-and-era-lens.md) item 1:

1. **Cap the Global Timeline to L1+L2 curated Profiles**:
   - Export `isGlobalTimelineEligible(entry, lane)` from `@o-tempora/shared-types`, requiring both `entry.hasProfile === true` and `entry.fameScore >= DETAIL_LEVEL_FAME_SCORE_FLOORS[lane][1]` (Mainstream floor: 88 People, 82 Conflicts, 82 Milestones).
   - `visiblePeople`, `visibleConflicts`, and `visibleMilestones` filter the Global Timeline (lanes and Minimap) by `isGlobalTimelineEligible`, plus at most one temporary pinned entity from `/timeline/?e=<slug>`.
   - Specialized and Deep Cut Profiles remain full canonical Profile Pages (`/<slug>/`, `/ru/<slug>/`), continue to ship in `marks.core(.ru).json` (so Profile Pages and `/profiles/` load without waiting for `marks.extended`), and stay discoverable via global Search, `/profiles/`, Profile Page Contemporaries/World Events/Connections, and `/timeline/?e=<slug>` era links.

2. **Pack permanent rows strictly by Detail Level fame floors**:
   - Remove the `hasProfile` promotion from `row-assignment.ts` (retiring `meetsFameScoreFloor` from `@o-tempora/shared-types`) so L1, L2, L3, and L4 pack strictly by `DETAIL_LEVEL_FAME_SCORE_FLOORS`.
   - Authoring Specialized or Deep Cut Profiles never shifts any L1+L2 row on the Global Timeline; a pinned L3/L4 `?e=<slug>` entity compacts onto one outer row and disappears cleanly on dismiss.

## Consequences

- The fixed-scale Global Timeline stays bounded at the ~324 L1+L2 baseline (~41 People rows, ~17 Conflicts/Milestones rows) regardless of how many Specialized or Deep Cut Profiles are authored.
- Visiting `/timeline/?e=<specialized-profiled-slug>` still pins the subject immediately from `marks.core` without fetching `marks.extended`, renders its era highlight band, and links `"Back to profile"`.
- Both EN and RU Global Timelines show the same curated L1+L2 set once L1+L2 translations exist, even when EN has hundreds more L3 Profiles than RU.
