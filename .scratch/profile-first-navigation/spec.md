# Spec: Profile-First Navigation, Overview Pages & Era-Lens Timeline

**ADR:** [docs/adr/0015-overview-pages-profiles-only-timeline-and-era-lens.md](../../docs/adr/0015-overview-pages-profiles-only-timeline-and-era-lens.md)

## Goal

Unify O Tempora around a single, predictable mental model:

- **Profiles & Overview Pages** answer *"what was happening when this person or event was alive?"*
- **The Global Timeline** answers *"what was happening in this era in general?"* — a clean, panoramic exploration lens with no zoom, no Detail Level picker, and no sidebar detail drawer.
- **Every entity click everywhere** opens a dedicated page (`/<slug>/` for curated Profiles, `/entry/?s=<slug>` for auto-generated Overview Pages), eliminating the confusing Profile-Page-vs-sidebar-drawer split while keeping all ~4,611 entities useful for Profile contemporaries/World Events and global Search.

## Scope & Decisions

### 1. Routes & Static Shells

| Route | Entry / Shell | Indexed | Behavior |
|---|---|---|---|
| `/`, `/ru/` | `index.html`, `ru/index.html` (`src/landing.tsx`) | Yes (`sitemap.xml`) | Landing Page |
| `/timeline/`, `/ru/timeline/` | `timeline/index.html`, `ru/timeline/index.html` (`src/main.tsx`) | Yes (`sitemap.xml`) | Profiles-only fixed-scale Global Timeline; optional `?e=<slug>` era lens |
| `/<slug>/`, `/ru/<slug>/` | Generated `dist/<slug>/index.html`, `dist/ru/<slug>/index.html` (`src/profile.tsx`) | Yes (`sitemap.xml`) | Curated Profile Page (`hasProfile: true`) |
| `/entry/?s=<slug>`, `/ru/entry/?s=<slug>` | Static `entry/index.html`, `ru/entry/index.html` | `noindex` (excluded from `sitemap.xml`) | Auto-generated Overview Page for unprofiled entities; auto-redirects (`location.replace`) to `/<slug>/` (or `/ru/<slug>/`) if `<slug>` has `hasProfile: true` in the active locale |

- Add `'entry'` to `RESERVED_ROOT_SLUGS` in `packages/shared-types/src/index.ts`.
- Language switcher preserves context across routes:
  - `/` ↔ `/ru/` (preserving `#<curiosity-id>` hash)
  - `/<slug>/` ↔ `/ru/<slug>/` if curated Profile exists in target locale, else `/ru/entry/?s=<slug>` (and vice versa)
  - `/entry/?s=<slug>` ↔ `/ru/entry/?s=<slug>` (or `/ru/<slug>/` if curated Profile exists in target locale)
  - `/timeline/` ↔ `/ru/timeline/` (preserving `?e=<slug>` if present)

### 2. Landing Page (`/` & `/ru/`)

- **Header**: `Logo` and `Language` switch only (remove the `Timeline` header link).
- **Hero**: Existing switchable Curiosities linking directly to lead Profile Page passages (`/<slug>/#moment-<n>` or `#fact-<n>`), with profile prefetching preserved.
- **Discovery section below Curiosities**:
  1. **Global Search bar**: Identical search behavior to Profile/Overview Pages and Timeline (all ~4,611 entities, Profiles boosted first with subtle badge).
  2. **Featured Profiles grid**: Hand-curated static list of ~6–12 notable Profiles spanning eras and all three lanes (People, Conflicts, Milestones), defined in code like `CURIOSITIES`, localized in EN & RU, linking to `/<slug>/` (with prefetch on hover/focus/touch).
  3. **Explore the Timeline callout**: Prominent secondary card/section explaining the panoramic timeline and linking to `/timeline/` (or `/ru/timeline/`).
- **Footer**: Existing attribution & source footer unchanged.

### 3. Curated Profile Pages (`/<slug>/`, `/ru/<slug>/`)

- **Top Bar**: `Logo` (→ Landing), `Search`, and `Language` only — remove `Help` and keep no top-bar `Timeline` link.
- **Bridge to Timeline**: `See era on Timeline` above `ProfileTimeline` links to `/timeline/?e=<slug>` (or `/ru/timeline/?e=<slug>`), retiring `?from=&to=`.
- **Links to unprofiled entities**: Retire inline peeks in Generations/People Alive Then, World Events, and Connections. Clicking any unprofiled entity navigates directly to `/entry/?s=<slug>` (or `/ru/entry/?s=<slug>`). Keep a subtle visual badge/weight distinguishing curated Profiles from Overview entries.
- **Footer**: Add the same compact attribution footer used on the Landing Page (data sources + CC BY-SA 4.0 + Made by / Source).

### 4. Auto-Generated Overview Pages (`/entry/?s=<slug>`, `/ru/entry/?s=<slug>`)

- **Top Bar & Footer**: Identical to Curated Profile Pages (`Logo`, `Search`, `Language`; compact attribution footer).
- **Layout** (reusing `widgets/profile-page` primitives):
  - **Masthead**: Name, formatted dates (lifespan/period/year + age for People), Tagline, portrait image (when available from `details/<locale>/<bucket>.json`, omitted cleanly when missing), and lane/occupation/region tags.
  - **Sticky Contextual Timeline**: Same `ProfileTimeline` component with empty `moments` — renders the subject's own bar/marker on row 0 above `YearAxis`, contemporary `World Events` below, hover projection for contemporaries, and `See era on Timeline` → `/timeline/?e=<slug>`.
  - **Summary**: Wikipedia lead `Description` fetched from `details/<locale>/<bucket>.json` and `"Read on Wikipedia ↗"` link — **no extra "Overview · from Wikipedia" label**.
  - **Contemporaries & World Events**: Identical Generations Arc (for People) / People Alive Then (for Conflicts & Milestones) and filtered World Events sections as Curated Profile Pages, linking profiled items to `/<slug>/` and unprofiled items to `/entry/?s=<slug>`.
- **Fallback / Error states**: Missing or unknown `s` query parameter shows a clear empty/not-found state with Search and links back to Landing and Timeline; Detail bucket fetch failure still renders Masthead, Timeline, Contemporaries, and World Events from `marks.extended` with a retry control for the summary/portrait.

### 5. Global Timeline (`/timeline/`, `/ru/timeline/`)

- **Top Bar**: `Logo` (→ Landing), `Search`, `Filters`, `Help` (combined Help & About modal), and `Language`. Remove the Detail Level switch completely.
- **Entities rendered**: Curated Profiles only (`hasProfile === true`, today's 330 Mainstream baseline, growing automatically as Profiles are added), plus at most one pinned mark when `?e=<slug>` targets an unprofiled entity or an entity excluded by active filters.
- **Fixed scale (no zoom)**:
  - Lock horizontal scale to roughly one century (~100–120 years) per desktop viewport (today's default scale).
  - Default opening viewport remains ~1740–1860.
  - Remove zoom buttons, Ctrl/Cmd+wheel zoom, trackpad/touch pinch zoom, `+`/`=`/`-` keyboard shortcuts, and zoom-commit animation scaffolding.
  - Keep horizontal panning (native scroll, mouse drag with coasting, Shift+wheel, arrow keys) and cross-century navigation via desktop Minimap and phone Scrubber.
- **Century overview heading**:
  - Replace exact Focus Range years (e.g. `1740 – 1860`) with the visible century or century span (e.g. `18th century`, `18th – 19th century`, `5th century BCE`, `1st century BCE – 1st century CE`), localized in EN and RU, including build-time prerendering (`prerender-default-viewport.ts`).
- **No sidebar drawer**:
  - Retire `widgets/detail-panel` and Selection drawer state completely.
  - Clicking any profiled mark navigates to `/<slug>/` (or `/ru/<slug>/`); clicking a temporary pinned unprofiled mark navigates to `/entry/?s=<slug>` (or `/ru/entry/?s=<slug>`).
- **Combined Help & About modal**:
  - Replace the two-step Help → About panel flow with a single modal on `/timeline/` containing updated Timeline reading/navigation notes (3 lanes, marks & colors, panning, Minimap/Scrubber, Filters, century overview, era highlighting — removing Zoom, Detail Level, and Sidebar Drawer notes) alongside About & data/code license credits by default.

### 6. Era-Highlighting Lens (`/timeline/?e=<slug>`)

- Works identically for both curated Profiles and unprofiled entities (retiring `?from=&to=` and the old `/timeline/?e=<profiled-slug>` redirect).
- Resolves `<slug>` against `marks.core` + `marks.extended` (loading `marks.extended` on demand if `<slug>` isn't in `marks.core`; unknown slugs silently strip `?e=` via `replaceState`).
- **Viewport framing**: Centers horizontally on `<slug>`'s midpoint (or year for point Milestones) at the fixed scale; centers vertically if `<slug>` is in the People lane.
- **Canvas visual**:
  - Period entities (People, Conflicts, period Milestones): **two dashed vertical boundary lines + shaded vertical time band** spanning all lanes, consistent with `ProfileTimeline`'s highlight styling.
  - Single-year Milestones: **one crisp vertical marker line** spanning all lanes.
  - `<slug>`'s own mark is highlighted and pinned visible on its lane even when `<slug>` is unprofiled (temporary mark) or excluded by active Occupation / Region / Conflicts & Milestones filters.
- **Banner**: Compact dismissible bar/pill showing `"Viewing <Name>'s era"` (or event name & year for point Milestones), a link back to `/<slug>/` or `/entry/?s=<slug>`, and a `Clear` / dismiss control.
- **Persistence**: Stays active across panning and filter changes until dismissed (dismissing removes the band, banner, and any temporary pinned mark, and clears `?e=` via `replaceState`).

### 7. Global Search (Identical Everywhere)

- Shared component used on Landing Page, Profile Pages, Overview Pages, and Global Timeline.
- Searches all ~4,611 entities (`marks.core` + `marks.extended`, loading `marks.extended` on demand) across all three lanes, **ignoring active Timeline filters** so results are 100% consistent across surfaces.
- Boosts curated Profiles (`hasProfile: true`) ahead of unprofiled entries of comparable relevance and renders a subtle badge on curated Profile results.
- Selecting a profiled result navigates to `/<slug>/` (or `/ru/<slug>/`); selecting an unprofiled result navigates to `/entry/?s=<slug>` (or `/ru/entry/?s=<slug>`).

## Non-Goals

- Changing the data-pipeline's `marks.core` / `marks.extended` or `details/<locale>/<0..f>.json` schemas (no pipeline rebuild format break needed beyond reserving `'entry'` in `RESERVED_ROOT_SLUGS`).
- Generating static per-entity HTML shells for unprofiled entities or indexing them in `sitemap.xml`.
- Adding clickable century jump buttons (Minimap + Scrubber remain the cross-century controls).
- Showing unprofiled entities by default on the Global Timeline canvas.

## Ticket Plan

| # | Ticket | Depends on |
|---|---|---|
| 01 | [Overview route & reserved slug](issues/01-overview-route-and-reserved-slug.md) | — |
| 02 | [Overview Page UI & Profile Page navigation updates](issues/02-overview-page-ui-and-profile-navigation.md) | 01 |
| 03 | [Unified global Search across all surfaces](issues/03-global-search-everywhere.md) | 01 |
| 04 | [Profiles-only fixed-scale Timeline (no zoom, no Detail Level, no drawer)](issues/04-profiles-only-fixed-scale-timeline.md) | 03 |
| 05 | [Timeline `?e=<slug>` era-highlighting lens](issues/05-timeline-era-highlight-lens.md) | 02, 04 |
| 06 | [Combined Timeline Help & About modal](issues/06-combined-timeline-help-about-modal.md) | 04 |
| 07 | [Landing Page discovery section & header cleanup](issues/07-landing-page-discovery-and-navigation.md) | 02, 03 |
| 08 | [Docs, ADRs, accessibility & verification sweep](issues/08-docs-adrs-a11y-and-verification.md) | 05, 06, 07 |
