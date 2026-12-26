---
status: accepted
date: 2026-12-26
supersedes: 0014-profile-first-era-jumps-and-mainstream-profile-inclusion.md
---

# Overview Pages, Profiles-only fixed-scale Timeline, and unified `?e=<slug>` era lens

## Context

`docs/adr/0014-profile-first-era-jumps-and-mainstream-profile-inclusion.md` made Profile Pages (`/<slug>/`, `/ru/<slug>/`) the primary reading view for curated entities and ensured every profiled entity appears from Mainstream downward (currently all 330 Mainstream entries are profiled). However, the navigation model still suffers from four sources of friction:

1. **Split click behavior on the Global Timeline**: Clicking a profiled mark navigates to its Profile Page, while clicking an unprofiled mark (introduced at Specialized / Deep Cut) opens the `440px` `DetailPanel` sidebar drawer. Visitors cannot predict what clicking a mark will do.
2. **Crowding vs. zoom complexity**: Zoom and four fame-gated Detail Levels add chrome and gesture complexity on the Global Timeline, while Deep Cut packs over 800 marks into the 20th century without helping casual visitors grasp an era at a glance.
3. **Ephemeral era jumps (`?from=&to=`)**: Jumping from a Profile Page to `/timeline/?from=<start>&to=<end>` centers silently with no visual highlight of the subject’s years, no return link, and clears on the first pan.
4. **Inconsistent handling of the ~4,281 unprofiled entities**: Unprofiled entities still serve two essential jobs — enriching Profile Pages (contemporaries, World Events, Connections) and letting visitors look up almost any historical figure or event via Search — yet they currently rely on inline peeks inside Profile Pages and the sidebar drawer on the timeline instead of answering the same core question (*"what was happening in their time?"*).

## Decision

1. **Profiles-only Global Timeline at a fixed ~1-century scale (no zoom, no Detail Level switch, no sidebar drawer)**:
   - `/timeline/` and `/ru/timeline/` display curated Profiles (`hasProfile === true`, today's 330-entry Mainstream baseline, growing as Profiles are authored).
   - Remove zoom controls, wheel/pinch zoom gestures, and `+/-` zoom shortcuts; lock horizontal scale to a single fixed scale showing roughly one century (~100–120 years) per desktop viewport, opening at ~1740–1860 with desktop Minimap and phone Scrubber for cross-century navigation.
   - Replace exact Focus Range years above the lanes with a century overview heading (`18th century`, `18th – 19th century`, `5th century BCE`, localized in EN and RU).
   - Remove the Detail Level switch from the Timeline Top Bar and retire the `DetailPanel` sidebar drawer completely. Clicking any mark on the timeline opens its page.
   - Replace the two-step Help → About panel flow with a single combined **Help & About** modal on the Timeline Top Bar.

2. **Auto-generated Overview Pages at `/entry/?s=<slug>` and `/ru/entry/?s=<slug>`**:
   - Serve a single static `noindex` HTML shell per locale (`/entry/index.html`, `/ru/entry/index.html`) for all unprofiled entities (~4,281 in `marks.extended`), avoiding thousands of thin pre-generated shells and keeping canonical root-level `/<slug>/` URLs and `sitemap.xml` strictly for curated Profiles.
   - Reserve `'entry'` in `RESERVED_ROOT_SLUGS` (`@o-tempora/shared-types`).
   - Visiting `/entry/?s=<slug>` when `<slug>` has `hasProfile: true` in the active locale redirects via `location.replace` to `/<slug>/` (or `/ru/<slug>/`).
   - Overview Pages reuse the Profile Page layout family: Masthead (name, dates, Tagline, portrait, tags), sticky `ProfileTimeline` (subject bar on row 0 above `YearAxis`, contemporary World Events below, and `See era on Timeline`), Wikipedia lead Description + `"Read on Wikipedia ↗"` link (no extra "from Wikipedia" label), full Contemporaries and World Events sections, and the compact attribution footer.
   - Profile Pages retire inline peeks: clicking any unprofiled peer, World Event, or Connection navigates directly to `/entry/?s=<slug>` (or `/ru/entry/?s=<slug>`), keeping a subtle visual badge/weight to distinguish curated Profiles from Overview entries.

3. **Unified `/timeline/?e=<slug>` era-highlighting lens (retiring `?from=&to=`)**:
   - `See era on Timeline` on both Profile Pages and Overview Pages links to `/timeline/?e=<slug>` (and `/ru/timeline/?e=<slug>`).
   - Arriving at `/timeline/?e=<slug>` centers horizontally on `<slug>` at the fixed scale (and vertically if in People), draws **two dashed vertical boundary lines + a shaded vertical band** across all lanes for spans (matching `ProfileTimeline`) or a **crisp vertical marker line** for single-year Milestones, and displays a compact dismissible banner (`Viewing <Name>'s era · Back to profile/overview · Clear`).
   - The era highlight persists across panning and active Timeline Filters, pinning `<slug>`'s mark visible (including as a single temporary highlighted mark when `<slug>` is unprofiled or excluded by active filters) until dismissed, which clears `?e=` via `replaceState`.

4. **Consistent global Search and streamlined navigation chrome**:
   - Search works identically across Landing, Profile/Overview Pages, and Timeline: it queries all ~4,611 entities (`marks.core` + `marks.extended`) regardless of active Timeline filters, boosts curated Profiles first with a subtle badge, and routes directly to `/<slug>/` or `/entry/?s=<slug>`.
   - **Landing Page** (`/`, `/ru/`): header keeps only `Logo` and `Language` (removing the header `Timeline` link). Below the Curiosities hero, add global Search, a hand-curated static grid of ~6–12 featured Profiles across eras and lanes, and a dedicated prominent *"Explore the Timeline"* callout.
   - **Profile & Overview Pages**: Top Bar keeps only `Logo`, `Search`, and `Language` (removing `Help` and keeping no top-bar `Timeline` link); add the compact attribution footer matching the Landing Page.

## Consequences

- Every entity click on every surface follows one predictable rule: open that entity's page (`/<slug>/` or `/entry/?s=<slug>`).
- The Global Timeline stays visually legible without zoom or density sliders while still letting visitors inspect any of the ~4,611 entities' eras via `/timeline/?e=<slug>` and Filters.
- `marks.extended` and `details/<locale>/<0..f>.json` remain essential for Search, Overview Pages, Profile Page contemporaries/World Events, and unprofiled `?e=<slug>` highlights; the pipeline’s two-tier chunk split (`docs/adr/0011`) continues to keep initial Landing and Timeline loads lean (`marks.core` only on first paint).
- Supersedes `docs/adr/0014-profile-first-era-jumps-and-mainstream-profile-inclusion.md` (and on acceptance supersedes `packages/web/docs/adr/0027-unprofiled-entity-opens-raise-detail-level.md` and amends `docs/adr/0007`, `docs/adr/0009`, and `docs/adr/0013`).
