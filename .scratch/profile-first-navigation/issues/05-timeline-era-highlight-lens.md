Type: task
Status: ready-for-agent
Blocked by: 02, 04

Replace `?from=&to=` and the old `?e=` redirect/drawer logic with a unified `/timeline/?e=<slug>` era-highlighting lens that works identically for both curated Profiles and unprofiled Overview entities.

Spec: [../spec.md](../spec.md)
ADR: [../../../docs/adr/0015-overview-pages-profiles-only-timeline-and-era-lens.md](../../../docs/adr/0015-overview-pages-profiles-only-timeline-and-era-lens.md)

## Acceptance Criteria

- [ ] **Unified `?e=<slug>` resolution**:
  - Remove `?from=&to=` handling and remove the `/timeline/?e=<profiled-slug>` → `/<slug>/` redirect.
  - Resolve `?e=<slug>` against `marks.core` + `marks.extended` (requesting `marks.extended` on demand if `<slug>` is not in `marks.core`). Unknown slugs silently clear `?e=` via `replaceState`.
  - Center horizontally on `<slug>`'s span midpoint (or year for point Milestones) at the fixed scale, and center vertically on `<slug>`'s mark when it sits in the People lane.
- [ ] **Canvas highlight visual**:
  - For period entities (People, Conflicts, period Milestones): draw **two dashed vertical boundary lines + a shaded vertical time band** spanning all lanes, styled consistently with `ProfileTimeline`'s highlight band.
  - For single-year Milestones: draw a **crisp vertical marker line** spanning all lanes at that year.
  - Highlight `<slug>`'s own mark and pin it visible on its lane even when `<slug>` is unprofiled (rendering a single temporary highlighted mark) or would otherwise be excluded by active `Occupation`, `Region`, or `Conflicts & Milestones` filters.
  - Clicking that pinned mark navigates to `/<slug>/` (if profiled) or `/entry/?s=<slug>` (if unprofiled).
- [ ] **Dismissible era banner**:
  - Render a compact dismissible banner/pill above or overlaid cleanly on the timeline showing `"Viewing <Name>'s era"` (or event name & year for point Milestones), a `"Back to profile"` / `"Back to overview"` link to `/<slug>/` or `/entry/?s=<slug>`, and a `Clear` button (localized EN & RU, responsive down to 360px).
  - Keep the band, pinned mark, and banner active while the visitor pans or adjusts Filters until they dismiss it; dismissing removes the band, banner, and any temporary pinned mark and strips `?e=` via `replaceState`.
- [ ] **Locale switch**:
  - Preserve `?e=<slug>` when switching languages on `/timeline/` ↔ `/ru/timeline/`.
- [ ] Unit tests cover profiled & unprofiled `?e=<slug>` arrival, period band vs point-Milestone vertical line, persistence across pan and filters, dismissal clearing `?e=`, unknown slug handling, and locale switching.
