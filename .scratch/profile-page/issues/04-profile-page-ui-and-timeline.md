Type: task
Status: resolved
Blocked by: 01, 02, 03

Build the production `widgets/profile-page` slice and `ProfilePageApp` shell matching the validated Variant A (*Ledger Sheet*) design from `prototype/person-page-snapshot`.

Spec: [../spec.md](../spec.md)

## Acceptance Criteria

- [x] **Masthead**: `220×270px` portrait (`?width=500`, gracefully omitted when missing, subtle attribution when present), Occupation Domain tag, Region tags, `"View on Timeline ↗"` and `"Wikipedia ↗"` actions, Fraunces title, lifespan + age + Tagline, and `RichText` overview.
- [x] **Sticky ProfileTimeline** (using shared primitives from ticket 02):
  - `Moments` lane above `YearAxis` with Key Moments rendered as dots or periods in the subject’s domain color, using build-time `startYear`/`endYear` (no runtime regexes).
  - `World Events` lane below `YearAxis` in `ConflictsMilestonesLane` style (relevance-priority packing, scrollable when tall).
  - Hovering/focusing any person in Generations & Connections dims Key Moments and renders their `PeopleLane`-style lifespan bar (with halo, pinned name label, and `←`/`→` continuation indicators) above the axis, or an edge pill for Before/After connections.
  - Parchment tooltips for timeline marks anchored below the card so sticky `top: 0` never clips them.
- [x] **Story Band**: Single-column Key Moments cards + Interesting Facts aside, honoring `#moment-<n>` and `#fact-<n>` Profile Anchors (scroll + accent highlight, respecting `prefers-reduced-motion`).
- [x] **Generations & Connections + World Events**:
  - Default scopes: `Nearby regions` + `Profiled peers`, with direct Connections always surfaced.
  - 5-band Generational Arc (`Before` → `Elders` → `Exact Peers` → `Rising` → `After`) with outgoing/incoming/mutual Connections pinned first (from precomputed `profile.backlinks`).
  - Decluttered cards and rows: no inline exact years, sparkbars, or age badges (trailing parenthesized years stripped from Taglines); exact years + overlap/age appear in O Tempora parchment tooltips on hover/focus (and touch-accessible disclosure on coarse pointers).
  - World Events relevance filter (`Relevant` ~10 default, `Connected`, `Nearby`, `All`) with Container collapse for unconnected sub-conflicts.
  - Clicking a profiled peer navigates to `/<slug>/` (or `/ru/<slug>/`); clicking an unprofiled peer or World Event shows an inline peek with `"Open on Timeline ↗"`.
- [x] All UI copy localized via Paraglide (`en.json` and `ru.json`); responsive layout down to 360–390px (non-sticky or compact timeline on narrow/short screens).
- [x] Unit tests cover environment building, generational bucketing, event relevance filtering, Profile Anchors, and connection hover projection.
