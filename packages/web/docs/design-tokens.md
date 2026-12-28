# packages/web — Design Tokens

<!-- UI/visual design tokens. Read before touching styling. -->

This doc is the source of truth for token values ("Prussian Codex"). `packages/web/DESIGN.md` mirrors them in its frontmatter for design tooling, and `packages/web/src/app/global.css` defines them in a **Three-Tier CSS Token Architecture**:

1. **Tier 1 — Material Primitives** (`--paper-*`, `--ink-*`, `--rule-*`, `--pigment-*`): OKLCH-calibrated raw material values; components never reference Tier 1 directly.
2. **Tier 2 — Semantic Roles** (`--color-bg-*`, `--color-text-*`, `--color-border-*`, `--color-accent-*`, `--color-seal*`, typography, spacing, radii, shadows, z-index): bind material primitives to UI roles.
3. **Tier 3 — Domain & Timeline Contracts** (`--color-conflict`, `--color-domain-*`, `--color-milestone-*`, `--measure-*`, `--mark-opacity-resting`, `--motion-*`): bind data encoding, reading measures, and scroll-unfold motion.

Change a value here first, then sync `global.css`, `DESIGN.md`, and `.impeccable/design-full.md`.

Marks and filter swatches share an OKLCH-calibrated mineral pigment palette per lane across the Global Timeline, Profile & Overview Pages, Profiles Directory, and Landing Page ledger/panorama. Color identifies People’s Occupation Domain and the Milestones group. Conflicts share Madder Crimson. Labels stay Iron-Gall Ink (`11px` Golos Text), above People periods, below Conflict and Milestone periods, and to the right of points. [Component rules](../DESIGN.md)

## Color Palette

Paper depth runs **folio forward, margins recessed**: editorial reading surfaces sit directly on clean Cotton Rag Folio (`#F8F2E6`), structural tracks (Top Bar, Global Timeline canvas, Profile Timeline, Landing panoramic strip & mini-timeline, Profile Interesting Facts marginalia) step down into Recessed Margin (`#EFE6D6`), and floating overlays & interactive controls lift onto crisp Vellum Slips (`#FDFAF3`).

| Token | Value | OKLCH | Usage |
|---|---|---|---|
| `color-bg-folio` | `#F8F2E6` | `oklch(0.962 0.017 84)` | Primary reading sheet (`body`, Landing, Profile/Overview open folio, Profiles Directory, Key Moments) |
| `color-bg-margin` | `#EFE6D6` | `oklch(0.928 0.023 82)` | Recessed field: Top Bar, Global Timeline canvas, `ProfileTimeline`, Landing panoramic strip & mini-timeline, Profile Interesting Facts marginalia, close button fill |
| `color-bg-base` | `var(--color-bg-margin)` | `oklch(0.928 0.023 82)` | Alias for recessed timeline/canvas base |
| `color-bg-surface` | `var(--color-bg-folio)` | `oklch(0.962 0.017 84)` | Alias for folio paper surface & pill/input hover fills |
| `color-bg-surface-raised` | `#FDFAF3` | `oklch(0.985 0.010 86)` | Tipped-in vellum slips: interactive controls (filter chips, search input, Top Bar buttons, Wikipedia button), Search dropdown, Filters popover, Help & About modal, Minimap card, tooltips, Year Axis century tabs, portrait mat, primary CTA text |
| `color-bg-axis` | `#E5DAC7` | `oklch(0.892 0.028 80)` | Unified `28px` engraved Year Axis ruler bar (painted at 92% opacity, framed by `1px solid var(--color-border-strong)` top and bottom hairlines with `1px` top-hung ticks and embedded century vellum slips) |
| `color-border-subtle` | `#D3C7B4` | `oklch(0.835 0.030 80)` | Inner row dividers, Top Bar underline, lightweight directory tiles, marginalia & floating slip hairlines |
| `color-border-strong` | `#B3A48D` | `oklch(0.725 0.036 78)` | Archival double ledger rules (`--rule-ledger`), Year Axis top/bottom framing hairlines & decade ticks, portraits, language switch separator |
| `color-border-control` | `#7B6E5C` | `oklch(0.545 0.032 76)` | Interactive control borders (filter chips, search input, Top Bar buttons, Wikipedia button, expand/clear buttons) — 4.5:1 on Folio, 4.0:1 on Margin |
| `color-border-emphasis` | `#7B6E5C` | `oklch(0.545 0.032 76)` | Year Axis century ticks and century tab borders |
| `color-text-primary` | `#21170F` | `oklch(0.215 0.022 62)` | Iron-Gall Ink: primary text and every timeline entry label (15.8:1 on Folio, 14.2:1 on Margin) |
| `color-text-secondary` | `#5E5145` | `oklch(0.445 0.026 68)` | Secondary Ink: captions, placeholders, subtitles, secondary links (6.9:1 on Folio, 6.2:1 on Margin) |
| `color-text-marginalia` | `#716557` | `oklch(0.515 0.026 72)` | Marginalia Ink: Key Moment margin dates & ages (5.1:1 on Folio, 4.6:1 on Margin) |
| `color-accent-selected` | `#1D4A6E` | `oklch(0.395 0.078 246)` | Prussian Fountain Ink (Reader Voice): active filter chip ring, active language underline, primary CTA fills, era-highlight band/banner, search-match emphasis, minimap viewport rectangle, scrubber thumb, caret color (8.4:1 on Folio, 7.5:1 on Margin) |
| `color-focus-ring` | `#0A3151` | `oklch(0.305 0.072 248)` | Deep Prussian: keyboard focus outline (`2px` solid, 10.8:1+) and primary CTA hover/active fill |
| `color-seal` | `#972A28` | `oklch(0.455 0.145 26)` | Cinnabar Wax Seal: reserved strictly for the O Tempora `Logo` mark and favicon |
| `color-seal-deep` | `#6A0D14` | `oklch(0.340 0.125 24)` | Deep Cinnabar: outer rim of the `Logo` wax seal |
| `color-accent-tint` | `color-accent-selected` 7% over `color-bg-folio` | — | Resting highlight wash for connected peer/event cards, active filter chips, hovered Key Moment rows, era-highlight banner, and partial macro-region chips |
| `color-accent-tint-hover` | `color-accent-selected` 12% over `color-bg-folio` | — | Hover highlight fill for connected peer/event cards and resting fill for `Profile` badges in Search and Profile Pages |
| `color-accent-border-subtle` | `color-accent-selected` 30% over `color-border-strong` | — | Resting border for connected peer/event cards and era-highlight banner |
| `color-accent-border-hover` | `color-accent-selected` 48% over `color-border-strong` | — | Hover border for connected peer/event cards |
| `color-selection-halo` | `#21170F` at 14% | — | Selected, cross-highlighted, or search-jumped mark halo, extending 8px beyond the mark |
| `color-scrim` | `#21170F` at 40% | — | Warm iron-gall backdrop scrim behind `ModalPanel` and the mobile Filters bottom sheet |

Text selection (`::selection` in `global.css`) uses `color-mix(in srgb, var(--color-accent-selected) 20%, transparent)` globally across all surfaces.

## Rules & Framing

| Token / Pattern | Value | Usage |
|---|---|---|
| `rule-ledger` | `3px double var(--color-border-strong)` | Archival Oxford double rule framing major editorial boundaries: Profile Masthead, Story & World section headers, `ProfileTimeline` top/bottom, Landing folio & panoramic band top/bottom, Filters Panel header, Help & About modal header, and Profiles Directory era headers |
| Recessed marginalia panel | `background: var(--color-bg-margin)` + `1px solid var(--color-border-subtle)` (`0px` radius) | Profile Page Interesting Facts marginalia column beside the open folio Key Moments column |
| Portrait mat | `4px` padding of `color-bg-surface-raised` + `1px solid var(--color-border-strong)` (`0px` radius) | Square-cut archival frame around Profile Page portraits |

## Conflict Color

All Conflict lines and dots use **Madder Crimson** (`#8E252C`), cleanly separated from the Prussian Fountain Ink reader accent and from Politics & Religion (Tyrian Plum). `CONFLICT_COLOR` in `src/shared/config/conflict-color.ts` references `var(--color-conflict)` from `global.css`, shared by D3 marks, Landing panorama, Profile pages, Filters swatches, and the Profiles Directory.

| Token | Hex | OKLCH |
|---|---|---|
| `color-conflict` | `#8E252C` | `oklch(0.435 0.140 22)` |

## Occupation Domain Palette

Calibrated mineral pigments at uniform perceptual lightness (`L ≈ 0.44–0.50`) and earthy chroma (`C ≈ 0.07–0.11`). Every hue clears at least **3.67:1** against Margin paper (`#EFE6D6`) at `0.85` resting opacity (and `≥ 4.9:1` at `1.0`). Adjacent pairs preserve color-vision separation; rerun CVD checks if the order changes. `DOMAIN_COLORS` references each token via `var(...)`.

| Domain | Pigment | Token | Hex | OKLCH |
|---|---|---|---|---|
| Sports | Venetian Rose | `color-domain-sports` | `#8B4655` | `oklch(0.485 0.095 8)` |
| Business & Law | Terre Verte | `color-domain-business-law` | `#4A6729` | `oklch(0.475 0.095 130)` |
| Humanities | Lapis Indigo | `color-domain-humanities` | `#4B4A8E` | `oklch(0.445 0.110 282)` |
| Politics & Religion | Tyrian Plum | `color-domain-institutions` | `#7A3566` | `oklch(0.440 0.115 340)` |
| Exploration | Azurite Blue | `color-domain-exploration` | `#236481` | `oklch(0.475 0.080 232)` |
| Arts | Burnt Sienna | `color-domain-arts` | `#934524` | `oklch(0.485 0.115 42)` |
| Science & Technology | Verdigris Teal | `color-domain-science-technology` | `#23685B` | `oklch(0.470 0.072 178)` |
| Public Figures | Raw Ochre | `color-domain-public-figure` | `#805C1B` | `oklch(0.500 0.092 78)` |

## Milestone Category Palette

Two mineral pigments supply colors for the 22 Milestone categories. Both clear `3.88:1+` against Margin paper at `0.85` resting opacity (`≥ 5.19:1` at `1.0`). `MILESTONE_CATEGORY_GROUP_COLORS` references both tokens via `var(...)`. [Category grouping](../../../docs/adr/0002-milestone-category-group-conflicts-blanket-toggle.md)

| Group | Pigment | Token | Hex | OKLCH | `MilestoneCategory` values |
|---|---|---|---|---|---|
| Science & Innovation | Malachite | `color-milestone-science-innovation` | `#236347` | `oklch(0.450 0.080 162)` | `science-theory`, `medicine-health`, `communication`, `transportation`, `everyday-technology`, `food-agriculture`, `energy-industry` |
| Society & Culture | Antique Amber | `color-milestone-social-culture` | `#86531C` | `oklch(0.490 0.096 64)` | `public-health`, `media-culture`, `landmarks`, `infrastructure`, `expedition`, `society-administration`, `culture-arts`, `religion-mythology`, `environment-geology`, `commerce-finance`, `social-movements`, `sports-entertainment`, `philosophy-education`, `law-jurisprudence`, `archaeology-anthropology` |

## Typography

Two families, three voices (full Latin + Cyrillic parity):

| Role | Typeface |
|---|---|
| Display | Brygada 1918, Georgia, serif (`--font-display`, weight 600 for headings/wordmark; 400 italic for Profile taglines, directory subtitles, and Key Moment margin dates) |
| Book Prose | Brygada 1918, Georgia, serif (`--font-prose`, weight 400 regular / 600 strong; Profile overview, Key Moments narrative at `17px`, Interesting Facts marginalia at `15.5px`, `62ch` max measure) |
| Apparatus / UI / Data | Golos Text, sans-serif (`--font-body`, weights 400/600/700), with `font-variant-numeric: tabular-nums` for years, dates, axis ticks, search, and timeline controls |

### Type Scale

| Token | Value | Usage |
|---|---|---|
| `text-xs` | `10px` | Minimum type floor: Year Axis ticks, Minimap/Scrubber century ticks, Search lane/Profile badges, Legend badges, portrait attribution |
| `text-lane-label` | `11px` | Fixed-geometry SVG timeline lane labels and `LaneCaption` strips (coupled to pixel row pitch) |
| `text-caption` | `0.6875rem` (`11px`) | Eyebrows, tooltips, source links, secondary metadata, Filters count badge |
| `text-control` | `0.75rem` (`12px`) | Filter chips, compact Search input & result rows, Top Bar buttons, language switch, Profile Masthead action buttons, era banner, site footer |
| `text-body-sm` | `0.8125rem` (`13px`) | Help & About body, secondary descriptions, peer/event names, empty-state copy, coarse-pointer filter chips |
| `text-body` | `0.875rem` (`14px`) | Landing timeline callout body & CTA, prominent Search result rows |
| `text-prose-sm` | `0.96875rem` (`15.5px`) | Profile Interesting Facts marginalia prose (`Brygada 1918` 400, `1.62` leading) |
| `text-lead` | `1rem` (`16px`) | Landing pitch, prominent Search input, coarse-pointer Search/filter inputs (prevents iOS zoom) |
| `text-prose` | `1.0625rem` (`17px`) | Profile Overview and Key Moments narrative prose (`Brygada 1918` 400, `1.64–1.66` leading, `62ch` measure) |
| `text-wordmark` | `1.125rem` (`18px`) | "O Tempora" wordmark beside the 24px Cinnabar wax seal |
| `text-panel-heading` | `1.25rem` (`20px`) | Filters Panel heading, Help & About modal heading, Profile section headings, Landing lead card name, zero-match empty-state heading |
| `text-section-heading` | `1.5rem` (`24px`) | Profile "The World Around" and Profiles Directory era section headings |

Fluid display titles (`Landing` hero `h1`, `Profile` Masthead `h1`, `Profiles` directory `h1`, and Global Timeline `FocusRange` century heading `clamp(1.625rem, 3.2vw, 2.75rem)` desktop / `clamp(1.125rem, 5vw, 1.75rem)` below `960px`) scale with `rem`-based `clamp()` in their respective CSS Modules so browser text-size preferences scale prose and headings together.

## Spacing & Layout

| Token | Value | Usage |
|---|---|---|
| `space-1` | `4px` | Tight gaps, dropdown inset padding, chip vertical padding, portrait mat |
| `space-1-5` | `6px` | Compact control gaps, chip list spacing, Top Bar vertical padding |
| `space-2` | `8px` | Control group gaps, inline icon spacing, popover offset |
| `space-2-5` | `10px` | Section heading gap, chip horizontal padding, compact row padding |
| `space-3` | `12px` | Card/minimap inset margins, button horizontal padding, mobile Top Bar padding |
| `space-4` | `16px` | Panel horizontal padding, Top Bar desktop horizontal padding |
| `space-5` | `20px` | Panel vertical padding, filter section stack spacing |
| `space-6` | `24px` | Section separation, modal padding, grid column gap |
| `top-bar-height` | `56px` | Standard height of the Top Bar and Landing header |
| `touch-target-min` | `44px` | Minimum hit target height/width under `@media (pointer: coarse)` |

### Canonical Measures

| Surface / Container | Max Width |
|---|---|
| Landing Page content | `980px` |
| Profile / Overview Pages & Profiles Directory | `1280px` |
| Book prose (`overview`, `momentText`) | `62ch` (`74ch` max on wide Landing callout copy) |
| Desktop `FiltersPanel` popover | `420px` |
| `ModalPanel` dialog | `min(480px, 90vw)` |

## Elevation & Shadows

Two-tier crisp warm iron-gall (`--color-text-primary`, `#21170F`) paper-slip shadows—short offset, controlled blur, zero pure-black shadows. Static editorial sections use ink rules and paper stepping rather than shadows.

| Token | Value | Usage |
|---|---|---|
| `shadow-tooltip` | `0 1px 2px rgb(33 23 15 / 10%), 0 4px 12px -2px rgb(33 23 15 / 13%)` | `ProfileTimeline` hover tooltips and off-timeline edge connection slips |
| `shadow-dropdown` | `0 1px 2px rgb(33 23 15 / 10%), 0 6px 18px -4px rgb(33 23 15 / 15%)` | `SearchBar` results dropdown |
| `shadow-card` | `0 1px 2px rgb(33 23 15 / 10%), 0 6px 18px -4px rgb(33 23 15 / 13%)` | Minimap card, minimap placeholder, zero-match empty-state card |
| `shadow-popover` | `0 2px 4px rgb(33 23 15 / 12%), 0 12px 28px -6px rgb(33 23 15 / 18%)` | Desktop `FiltersPanel` popover |
| `shadow-modal` | `0 2px 6px rgb(33 23 15 / 14%), 0 16px 36px -8px rgb(33 23 15 / 24%)` | Help & About modal (`ModalPanel`) |
| `shadow-sticky` | `0 8px 20px -6px rgb(33 23 15 / 16%), 0 2px 6px -2px rgb(33 23 15 / 10%)` | Stuck `ProfileTimeline` plate (`[data-stuck="true"]`) |

## Z-Index Scale

| Token | Value | Usage |
|---|---|---|
| `z-axis` | `2` | `YearAxis` over lane zebra wash and era-highlight overlays |
| `z-overlay` | `4` | Zero-match empty-state card and off-timeline edge connection slips |
| `z-band` | `10` | Landing panoramic axis band |
| `z-sticky` | `20` | Sticky `ProfileTimeline` plate; Landing hero stacking above panoramic band |
| `z-tooltip` | `30` | Hover tooltips on Profile pages and `ProfileTimeline` |
| `z-header` | `40` | `TopBar` and Landing top header |
| `z-dropdown` | `50` | `SearchBar` results dropdown |
| `z-modal` | `150` | `ModalPanel` backdrop (`150`) and dialog surface (`calc(var(--z-modal) + 1)`, `151`) |

## Mark Opacity

| Token | Value | Usage |
|---|---|---|
| `mark-opacity-resting` | `0.85` | Resting opacity of every lane line and dot; hover, keyboard focus, and selection restore `1`. Labels are unaffected. Every domain, group, and Conflict color holds at least 3.67:1 against Margin paper at this opacity. |

## Motion

Scroll-unfold motion grammar: immediate pen-on-paper state feedback (`110ms`) paired with damped, zero-bounce settle (`cubic-bezier(0.22, 1, 0.36, 1)`). Honors `prefers-reduced-motion: reduce`: `src/app/global.css` collapses `--motion-duration-base` to `0ms` while keeping fast color/opacity feedback (`--motion-duration-fast`), entrance keyframes and hover arrow shifts gate on `@media (prefers-reduced-motion: no-preference)`, and JS motion helpers short-circuit to `0`/`instant`.

| Token | Value | Usage |
|---|---|---|
| `motion-duration-fast` | `110ms` | Hover and focus feedback (lane marks, filter chips, Top Bar controls, minimap viewport rect, sticky plate shadow) |
| `motion-duration-base` | `240ms` | Modal entrance (`ModalPanel`) and Minimap fade-in |
| `motion-easing` | `cubic-bezier(0.22, 1, 0.36, 1)` | Damped scroll-unfold easing for all transitions and animations |

## Border Radius Scale

Cut-sheet bookbinder geometry — square-cut sheets for folios and portraits, crisp `2px–4px` letterpress corners on controls and tipped-in slips; `9999px` reserved **strictly** for geometric data marks (timeline dots, round-cap lifespan bars, pigment swatch dots).

| Token | Value | Usage |
|---|---|---|
| `radius-folio` | `0px` | Editorial folios, Landing ledger & panoramic band, Profile Story/Marginalia/World columns, `ProfileTimeline`, matted portraits, `404` folio |
| `radius-xs` | `2px` | Inline text links focus outline radius |
| `radius-sm` | `2px` | Filter chips, compact Search input, Top Bar buttons, badges, close buttons, era banner, tooltips, century axis tabs, compact hover rows |
| `radius-md` | `3px` | Rectangular action buttons (`See era on Timeline`, `Wikipedia ↗`, `Explore the Timeline`, `Clear filters`, `Try again`), connected peer/event cards, directory tiles, mobile sheet top corners |
| `radius-lg` | `4px` | Prominent folio Search input, floating tipped-in slips (Minimap, desktop Filters popover, Search dropdown, empty-state card) |
| `radius-xl` | `4px` | Modals (`ModalPanel`) |
| `radius-full` | `9999px` | Geometric data marks only: pigment swatch dots, timeline point dots, round-cap period bars |
