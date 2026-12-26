Type: task
Status: ready-for-agent
Blocked by: 01

Make entity Search behave identically across Landing, Profile Pages, Overview Pages, and the Global Timeline: always searching all ~4,611 entities regardless of active Timeline filters, boosting curated Profiles first with a subtle badge, and routing every selection directly to `/<slug>/` or `/entry/?s=<slug>`.

Spec: [../spec.md](../spec.md)
ADR: [../../../docs/adr/0015-overview-pages-profiles-only-timeline-and-era-lens.md](../../../docs/adr/0015-overview-pages-profiles-only-timeline-and-era-lens.md)

## Acceptance Criteria

- [ ] Search queries all entities in `marks.core` + `marks.extended` for the active locale across all three lanes, requesting `marks.extended` on demand when the visitor focuses/types if it is not yet loaded.
- [ ] Remove Timeline filter-scoping (`Occupation`, `Region`, `Conflicts & Milestones`) and Detail Level auto-raising from Search so Search produces the exact same results on Landing, Profile Pages, Overview Pages, and Timeline.
- [ ] Rank curated Profiles (`hasProfile: true`) ahead of unprofiled entities of comparable match quality, and render a subtle localized Profile badge on curated matches so visitors can tell at a glance which results have full editorial stories.
- [ ] Picking a profiled result navigates to `/<slug>/` (or `/ru/<slug>/`); picking an unprofiled result navigates to `/entry/?s=<slug>` (or `/ru/entry/?s=<slug>`).
- [ ] Expose Search cleanly as a reusable component (supporting both Top Bar compact styling and Landing Page standalone styling) respecting FSD layer boundaries (`npm run lint:boundaries`).
- [ ] Update Search unit tests to verify global unscoped results, Profile-first boosting + badge, lazy `marks.extended` loading, keyboard navigation, and EN/RU routing.
