# Spec: Profile Page

Status: draft

Terms follow [GLOSSARY.md](../../GLOSSARY.md): **Profile**, **Key Moment**, **Interesting Fact**, **Connection**, **Mark**, **Lane**, **Detail Level**, **Selection**, **Entity Link**, **Profile Anchor**, **Tagline**, **Description**, **Slug**, **Locale**, **Occupation Domain**, **Region**, **Fame Score**, **Container**, **Top Bar**.

Prototype primary source: branch `prototype/person-page-snapshot` (`60f0fe1`, Variant A — *Ledger Sheet*, refined with `PersonTimeline`, hover-projected Connections, hover tooltips for exact years, and a `220×270px` portrait).

## Problem

Clicking a profiled Person on the timeline opens a narrow `440px` `DetailPanel` drawer that presents their Profile text in isolation. Visitors cannot see a person’s Key Moments plotted alongside contemporary World Events, explore overlapping contemporaries across generations, or browse from profile to profile in a focused reading view.

## Solution

Add a dedicated **Profile Page** at `/<slug>/` (English) and `/ru/<slug>/` (Russian) for every Person who has a **Profile** (`hasProfile: true`) in that **Locale** (V1 scope is People; because Slugs are unique across all Lanes, the `/<slug>/` URL scheme naturally accommodates Conflicts and Milestones if expanded later). A build-time reserved-slug guard blocks collisions with root routes, asset directories (`timeline`, `assets`, `profiles`, `details`, `about`, `help`, `search`, `api`, `404`), and 2-letter locale codes (`ru`, `en`, etc.).

- Clicking a profiled Person on the Timeline canvas or via Timeline **Search** navigates directly to their Profile Page (replacing `DetailPanel` for profiled People).
- Unprofiled People, Conflicts, and Milestones continue opening `DetailPanel` on `/timeline/?e=<slug>`.
- Keep the existing static Vite MPA architecture for V1 (generating lightweight per-profile HTML shells at build time so GitHub Pages serves real `200`s for profiled People and real `404`s for unknown/unprofiled paths), while keeping URLs and static JSON contracts clean so migrating to SSR/SSG (e.g., Next.js) later needs no URL or data-model redesign.

## Routes and Navigation

### URL Structure

| URL | Entry / Output | Page |
|---|---|---|
| `/<slug>/` | `dist/<slug>/index.html` (shared `src/profile.tsx` bundle) | Profile Page, English |
| `/ru/<slug>/` | `dist/ru/<slug>/index.html` (shared `src/profile.tsx` bundle) | Profile Page, Russian |

- Each generated HTML shell carries `<title>`, `<meta name="description">`, self-canonical `<link rel="canonical">`, and paired `hreflang` links when the Profile exists in both locales (`x-default` → `/<slug>/`).
- Unknown slugs and unprofiled entities have no generated shell and naturally fall through to `404.html` (`appType: 'mpa'`).
- Paraglide’s `['url', 'baseLocale']` strategy already resolves `/ru/<slug>/` to Russian and any non-locale first segment (`/<slug>/`) to English.
- In Vite dev (`vite`), a dev middleware checks whether `profiles/<locale>/<slug>.json` exists (excluding reserved root paths) before rewriting `/<slug>` or `/ru/<slug>` to the `profile` HTML entry.

### Navigation Rules

- **Timeline → Profile Page**: Clicking a profiled Person’s Mark on `TimelineCanvas` or selecting one in Timeline Search navigates to `/<slug>/` (or `/ru/<slug>/`), pushing a browser history entry so Back returns to the timeline.
- **Profile Page → Profile Page**: Clicking any profiled peer or Connection navigates to `/<next-slug>/` (or `/ru/<next-slug>/`) via native browser navigation/history so Back retraces hops naturally.
- **Profile Page → Timeline (`View on Timeline ↗`)**: Links to `/timeline/?e=<slug>` (or `/ru/timeline/?e=<slug>`). Arriving at `/timeline/?e=<slug>` for a profiled Person **does not redirect** to `/<slug>/` — it fits and highlights their Mark on the timeline canvas and offers an action to open their Profile Page, preventing redirect loops and letting visitors inspect the person in multi-century context.
- **Profile Page → Unprofiled Peer or World Event**: Clicking an unprofiled peer or World Event shows a compact inline peek (name, Tagline, and `"Open on Timeline ↗"` linking to `/timeline/?e=<slug>`).
- **Landing Page Curiosities**: Curiosities whose lead entity is a profiled Person link to `/<slug>/#moment-<n>` or `/<slug>/#fact-<n>` (with Russian equivalents under `/ru/`). The Profile Page honors **Profile Anchors** by scrolling to and highlighting the referenced Key Moment or Interesting Fact. Curiosities led by Conflicts/Milestones keep linking to `/timeline/?e=<slug>#...`.
- **Language Switch**: On `/<slug>/`, the Top Bar language switch navigates to `/ru/<slug>/` when the Russian Profile exists, or falls back to `/ru/timeline/?e=<slug>` when only the English Profile exists (and symmetrically from `/ru/` to English).

## Page Layout and Behaviour

### Top Bar

- Reuses the shared O Tempora `TopBar` chrome (wordmark linking to Landing, Search across all entities in the active Locale, Help, and Language Switch).
- Timeline-only controls (`Detail Level` switch, `Filters` button) are omitted on the Profile Page.
- Picking a profiled Person from Top Bar Search navigates to `/<slug>/` (or `/ru/<slug>/`); picking an unprofiled Person, Conflict, or Milestone navigates to `/timeline/?e=<slug>`.

### 1. Masthead

- Two-column desktop layout (stacked on mobile `<= 960px`):
  - **Portrait**: `220×270px` (`object-fit: cover`, `?width=500`, `--radius-md`, `--color-border-strong`), omitted cleanly when `profile.image` is absent. Subtle attribution retained when `imageAttribution` is present.
  - **Copy**: Eyebrow row (`Occupation Domain` pill in domain color, `Region` tags, `"View on Timeline ↗"` and `"Wikipedia ↗"` actions), display name (`Fraunces`), lifespan + age + Tagline, and `profile.overview` rendered with safe `**bold**` elements (never raw HTML).

### 2. Sticky Profile Timeline

Shares the exact visual design, CSS tokens, `YearAxis`, zebra/century-seam layer, and SVG Mark geometry of the main timeline (`TimelineCanvas`):

- **Framing**: Fitted horizontally to the person’s lifespan (`birthYear` to `deathYear`, with comfortable left/right padding clearing the 18px left `.laneCaption` gutter and subtle dashed hairlines at birth and death).
- **Middle — `YearAxis`**: Identical CSS-gradient ruler bar (translucent `--color-bg-axis`, century & decade ticks with BCE/CE split and exact domain phase offsets) and label row with decade numbers and bordered century tabs.
- **Above the axis (`Moments`)**: **Key Moments** rendered as rounded-cap period lines (`6px`, hover/selected `9px`) or point dots (`r=4`, hover/selected `r=7`) in the subject’s `Occupation Domain` color with `--color-selection-halo` on hover/highlight, packed from the axis upward without label collisions (flipping labels left near the right edge). Clicking a mark scrolls to and highlights the corresponding Key Moment card.
- **Below the axis (`World Events`)**: Currently filtered World Events rendered in `ConflictsMilestonesLane` style (Conflict Red / Milestone Category Group colors, period lines and point dots, relevance-priority row packing from the axis downward, vertically scrollable when tall). Clicking a mark scrolls to and highlights the event row (or triggers peek).
- **Hover-projected Connections**: Hovering or focusing any person in **Generations & Connections** dims Key Moments and renders that person’s `PeopleLane`-style lifespan bar (`9px` + `--color-selection-halo` + pinned ink name label + `←`/`→` continuation indicators if extending beyond the subject’s lifespan) directly above the `YearAxis`. Hovering a non-contemporary Connection (`Before` / `After`) renders a directional edge pill pinned to the left or right edge of the top lane.
- **Timeline Tooltips**: Hovering a timeline mark shows an O Tempora parchment tooltip anchored cleanly below the timeline card (so sticky `top: 0` never clips it), displaying title, exact date + subject age, and brief context.
- **Mobile**: On narrow/short viewports, disable `position: sticky` (or collapse gracefully) so the timeline does not trap vertical scroll space.

### 3. Story Band (Key Moments + Interesting Facts)

- Two-column desktop layout (`1.75fr` / `1fr`, single-column on mobile):
  - **Key Moments**: Single-column chronological cards showing date, subject age badge, Fraunces title, prose, and optional source link. Hovering a card highlights its mark on the sticky timeline.
  - **Interesting Facts**: Tinted ledger aside showing optional `Legend` badge, prose, and optional source link.

### 4. The World Around Them

- **Scope Controls**:
  - Geography: `Nearby regions` (default — entities sharing at least one `Region` with the subject) vs. `Whole world`.
  - Peer pool: `Profiled peers` (default) vs. `All peers`.
  - Direct **Connections** (outgoing, incoming backlinks, and mutual) always remain surfaced regardless of scope pills.
- **Left Column — Generations & Connections**:
  - Unified 5-band Generational Arc:
    1. `Before — Influences` (connected figures who died before subject’s birth)
    2. `Elders` (born 15+ years earlier, overlapping life)
    3. `Exact Peers` (born within ±15 years)
    4. `Rising Generation` (born 15+ years later, overlapping life)
    5. `After — Legacy` (connected figures born after subject’s death)
  - Direct Connections are pinned first inside their band with their reason sentence, Occupation Domain, and compact direction badge (`→ connected`, `← backlink`, `↔ mutual`).
  - **Minimal information density**: Exact years, overlap sparkbars, and inline age badges are **omitted** from cards and peer rows (and trailing parenthesized lifespan years are stripped from Taglines). Exact lifespan years and overlap (`Age X–Y · N yr overlap`, or `Lived before` / `Born after`) appear in an O Tempora parchment tooltip on hover/focus (and via touch-accessible disclosure on coarse pointers).
- **Right Column — World Events**:
  - Relevance-filtered list of overlapping Conflicts and Milestones (~10 default: all direct Connections plus top remaining by relevance score combining fame, nearby region, and domain affinity; sub-conflicts whose `Container` is already present are collapsed unless directly connected).
  - Filter tabs: `Relevant`, `Connected` (when > 0), `Nearby`, `All`.
  - Exact years and inline age badges are moved out of the list rows into the hover/focus tooltip; hovering a row highlights its mark in the timeline’s bottom lane.

## Data Pipeline and Shared Types

1. **Structured Key Moment years (`ProfileKeyMoment`)**:
   - Add optional `startYear?: number` and `endYear?: number` (astronomical years, matching ADR 0001) to `ProfileKeyMoment` in `packages/shared-types`.
   - Populate deterministically during `data-pipeline` output by parsing the English source `keyMoments[i].date` against the subject’s lifespan and propagating those exact numbers into both English and Russian shipped Profile JSONs. This eliminates fragile client-side date regexes across locales.
2. **Precomputed incoming backlinks (`Profile`)**:
   - Add optional `backlinks?: readonly ProfileConnection[]` to `Profile` in `packages/shared-types`.
   - During `data-pipeline` output, invert all resolved outgoing `connections` across approved Profiles in each Locale and embed incoming backlinks into each target Profile JSON (excluding self-links, deterministic ordering). At runtime, the Profile Page loads only one Profile JSON per subject with zero extra backlink requests.
3. **Profiled-entity manifest**:
   - Expose the per-locale set of profiled Person slugs (already derivable from built datasets / `profiles/<locale>/`) so the Vite build plugin generates the static HTML shells and `sitemap.xml` entries, and so the language switch knows whether a sibling-locale Profile Page exists.

## Architecture and FSD Boundaries

- **Shared timeline primitives**: Extract `YearAxis` (generalized so CSS gradient phase offsets compute from `xScale.domain()[0]` instead of assuming `MIN_YEAR` / `0`), zebra/century-seam CSS rules, mark sizing constants, and `RichText` from `widgets/timeline-canvas` / `widgets/detail-panel` into `packages/web/src/shared/` so `widgets/timeline-canvas` and `widgets/profile-page` share one implementation with zero Steiger FSD violations and zero visual drift.
- **Entry point**: Add `packages/web/src/profile.tsx` (parallel to `main.tsx` and `landing.tsx`) mounting `ProfilePageApp`, loading the locale’s `MarkDataset` (`core` + `extended`) and fetching `profiles/<locale>/<slug>.json`.
- **Prototype retirement**: Remove `widgets/person-page-prototype/` and the dev `?variant=` switcher from `main` once the production Profile Page ships (keeping branch `prototype/person-page-snapshot` intact as historical reference).

## Build Tickets

Filed in execution order under `.scratch/profile-page/issues/`:

1. [`01-profile-backlinks-and-moment-years.md`](issues/01-profile-backlinks-and-moment-years.md) (`shared-types`, `data-pipeline`): Structured `startYear`/`endYear` on `ProfileKeyMoment` and precomputed `backlinks` on `Profile` during pipeline output, with tests.
2. [`02-extract-shared-timeline-primitives.md`](issues/02-extract-shared-timeline-primitives.md) (`web`): Move `YearAxis` (with arbitrary-domain phase offsets), zebra-seam rules, mark geometry constants, and `RichText` into `shared/`; verify `TimelineCanvas` tests and Steiger boundaries stay green.
3. [`03-profile-route-and-static-shells.md`](issues/03-profile-route-and-static-shells.md) (`web`): Add `profile.tsx` entry, Vite dev rewrite (matching existing Profile JSONs while excluding reserved root paths), build-time per-profile HTML shell plugin (`dist/<slug>/index.html` & `dist/ru/<slug>/index.html`) with reserved-slug collision check, canonical/`hreflang`/`<title>`, `sitemap.xml` update, and 404 verification.
4. [`04-profile-page-ui-and-timeline.md`](issues/04-profile-page-ui-and-timeline.md) (`web`, blocked by 01, 02, 03): Build `widgets/profile-page` (Masthead, sticky `ProfileTimeline`, Story Band with Profile Anchors, Generational Arc + World Events with decluttered cards and hover/focus tooltips, Paraglide EN + RU copy, responsive mobile + touch support).
5. [`05-timeline-and-landing-navigation.md`](issues/05-timeline-and-landing-navigation.md) (`web`, blocked by 03, 04): Route profiled Person clicks/search picks from Timeline to `/<slug>/` (and `/ru/<slug>/`), keep `/timeline/?e=<slug>` loop-free with a Profile Page CTA, point profiled-person Landing Curiosities to `/<slug>/#moment-<n>` / `#fact-<n>`, wire sibling-locale language switch, and retire the dev prototype code.
6. [`06-docs-adrs-and-verification.md`](issues/06-docs-adrs-and-verification.md) (`docs`, `web`, blocked by 04, 05): Record ADRs, update living docs, add automated tests and Playwright/axe checks for `/<slug>/` and `/ru/<slug>/` across desktop and mobile viewports.

## Docs and ADRs

New ADRs to record alongside implementation:
- Root ADR: Dedicated root-level Profile Page routes (`/<slug>/`, `/ru/<slug>/`) replacing `DetailPanel` for profiled People, with reserved root-path collision guard (supersedes or amends `docs/adr/0007-landing-and-timeline-split-into-four-routes.md` and `docs/adr/0009-selection-is-one-entity-and-profiles-replace-the-comparison.md`).
- `data-pipeline` ADR: Precomputed incoming `backlinks` and structured `KeyMoment` years in shipped Profile JSONs.
- `web` ADR: Build-time per-profile HTML shells on Vite MPA (preserving clean SSR/Next.js migration path) and shared timeline axis primitives.

Living docs to update: `GLOSSARY.md` (Profile Page, Selection, Entity Link, Profile Anchor), `docs/product-scope.md`, `docs/deployment.md`, `docs/observability.md`, `packages/web/DESIGN.md`, `packages/web/docs/timeline-rendering.md`, `packages/web/AGENTS.md`, `packages/data-pipeline/AGENTS.md`.

## Out of Scope

- Migrating to Next.js or adding a runtime server / full SSR HTML rendering of Profile Page body content (deferred; URL and JSON boundaries remain migration-friendly).
- Profile Pages for unprofiled People, Conflicts, or Milestones (V1 ships for profiled People; `/<slug>/` remains extensible to other Lanes later).
- Interactive zoom/pan controls inside the Profile Page’s lifespan-fitted timeline (can be layered later if needed).
- Editing, user accounts, or live external API calls.
