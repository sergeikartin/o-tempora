Type: task
Status: ready-for-agent
Blocked by: 02, 03

Update the Landing Page (`/` and `/ru/`) to remove the `Timeline` link from the top header and add the below-hero discovery section: global Search, a hand-curated grid of ~6–12 featured Profiles across eras and lanes, and a dedicated *"Explore the Timeline"* callout.

Spec: [../spec.md](../spec.md)
ADR: [../../../docs/adr/0015-overview-pages-profiles-only-timeline-and-era-lens.md](../../../docs/adr/0015-overview-pages-profiles-only-timeline-and-era-lens.md)

## Acceptance Criteria

- [ ] **Header cleanup**: Remove the `Timeline` link from `LandingPage.tsx`'s `<header>`, leaving only `Logo` and the `Language` switch (preserving `#<curiosity-id>` hash on language switch).
- [ ] **Global Search bar**: Mount the unified Search component from ticket 03 below the Curiosities hero so cold visitors can immediately look up any of the ~4,611 figures/events (routing to `/<slug>/` or `/entry/?s=<slug>`).
- [ ] **Featured Profiles grid**:
  - Define a hand-curated static list of 6–12 featured Profiles spanning eras (Antiquity through 20th century) and all three lanes (People, Conflicts, Milestones), verified by test to exist with `hasProfile: true` in both EN & RU `marks.core`.
  - Render clean Ledger & Ink cards showing entity name, concise localized span/year, Tagline/hook, and lane/domain accent, linking directly to `/<slug>/` (or `/ru/<slug>/`) with hover/focus/touch prefetching (`prefetchProfile`).
- [ ] **Dedicated *"Explore the Timeline"* callout**:
  - Add a prominent, self-contained callout section below/alongside the discovery block explaining the panoramic timeline lens and linking to `/timeline/` (or `/ru/timeline/`).
- [ ] **Prerender & responsive polish**:
  - Update `prerender-default-viewport.ts` and `critical-css` as needed so `/` and `/ru/` prerender cleanly with zero hydration warnings.
  - Verify layout, touch targets, and Russian string lengths from 1440×900 down to 360–390px (portrait and landscape).
- [ ] Update Landing Page tests (`LandingPage.test.tsx`, `LandingPage.anchor.test.tsx`) to verify header links, Search routing, featured Profile validity, and Timeline callout links in both locales.
