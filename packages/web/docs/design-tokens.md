# packages/web — Design Tokens

<!-- UI/visual design tokens. Read before touching styling. -->

This doc is the source of truth for token values. `packages/web/DESIGN.md` mirrors them in its frontmatter for design tooling, and `packages/web/src/app/global.css` defines their CSS custom properties; change a value here first, then sync `global.css`, `DESIGN.md`, and `.impeccable/design-full.md`.

Marks and filter swatches share a palette per lane across the Global Timeline, Profile & Overview Pages, Profiles Directory, and Landing Page ledger/panorama. Color identifies People’s Occupation Domain and the Milestones group. Conflicts share one color. Labels stay Ink (`11px` Golos Text), above People periods, below Conflict and Milestone periods, and to the right of points. [Component rules](../DESIGN.md)

## Color Palette

| Token | Value | Usage |
|---|---|---|
| `color-bg-base` | `#F2E9D2` | Page and canvas background; close button fill (parchment) |
| `color-bg-surface` | `#FBF6E9` | Top Bar, Filters Panel, floating cards, Profile cards, tooltips, Help & About modal, hover fill of pills and search inputs (ledger) |
| `color-bg-surface-raised` | `#FFFDF7` | Interactive controls (filter pills, search input, search results dropdown, Top Bar buttons, Wikipedia button), Year Axis century tabs, portrait mat, and primary button label text (ivory vellum) |
| `color-border-subtle` | `#E0D3AC` | Inner row dividers, Top Bar/Landing header underline, lightweight directory tiles, floating card hairlines |
| `color-border-strong` | `#C7B383` | Primary static folio/panel borders on Parchment (Landing folio & band, Profile Story/World cards, `ProfileTimeline`, portraits), Year Axis top/bottom framing hairlines & decade ticks, double ledger rules, language switch separator |
| `color-border-control` | `#837757` | Borders of interactive controls (filter pills, search input, Top Bar buttons, Wikipedia button, expand/clear buttons) — 3.7:1 on `color-bg-base`, 4.1:1 on `color-bg-surface-raised`; hover steps to `color-text-secondary` |
| `color-border-emphasis` | `#837757` | Year Axis century ticks and century tab borders (darkest tick layer) |
| `color-text-primary` | `#241A10` | Primary text and every timeline entry label (ink) |
| `color-text-secondary` | `#6B6046` | Dates, captions, placeholders, eyebrows, tick labels, secondary links (faded ink) |
| `color-accent-selected` | `#8A2A1A` | Primary accent: active filter pill ring, active language indicator, primary CTA button fills, era-highlight band/banner, search-match emphasis, minimap viewport rectangle, scrubber thumb, caret color (oxblood) |
| `color-accent-tint` | `color-accent-selected` 6% over `color-bg-surface` | Resting subtle highlight fill for connected peer/event cards, era-highlight banner, and partial macro-region filter pills |
| `color-accent-tint-hover` | `color-accent-selected` 11% over `color-bg-surface` | Hover highlight fill for connected peer/event cards and resting fill for `Profile` pill badges in Search and Profile Pages |
| `color-accent-border-subtle` | `color-accent-selected` 28% over `color-border-strong` | Resting border for connected peer/event cards and era-highlight banner |
| `color-accent-border-hover` | `color-accent-selected` 44% over `color-border-strong` | Hover border for connected peer/event cards |
| `color-focus-ring` | `#6E2013` | Keyboard focus outline (`2px` solid) and primary CTA hover/active fill (deep oxblood) |
| `color-selection-halo` | `#241A10` at 14% | Selected, cross-highlighted, or search-jumped mark halo, extending 8px beyond the mark (`color-mix(in srgb, var(--color-text-primary) 14%, transparent)`) |
| `color-scrim` | `#241A10` at 40% | Warm-ink backdrop scrim behind `ModalPanel` and the mobile Filters bottom sheet (`color-mix(in srgb, var(--color-text-primary) 40%, transparent)`) |
| `color-bg-axis` | `#EBDDBD` | Year Axis ruler background (painted at 82% opacity, framed by `1px solid var(--color-border-strong)` top and bottom hairlines) |

Text selection (`::selection` in `global.css`) uses `color-mix(in srgb, var(--color-accent-selected) 22%, transparent)` globally across all surfaces.

## Rules & Framing

| Token / Pattern | Value | Usage |
|---|---|---|
| `rule-ledger` | `3px double var(--color-border-strong)` | Archival double rule under major headers: Profile Masthead, Story & World panel headers, Filters Panel header, Help & About modal header, and Profiles Directory era headers |
| Static card border | `1px solid var(--color-border-strong)` | Primary editorial cards sitting on Parchment (`Landing` folio & panoramic band, `Profile` Story/World panels, `ProfileTimeline`, `404` panel) |
| Portrait mat | `4px` padding of `color-bg-surface-raised` + `1px solid var(--color-border-strong)` | Archival frame around Profile Page portraits (`radius-md`) so high-contrast photos sit naturally on parchment |

## Conflict Color

All Conflict lines and dots use Conflict Red, a darker step of the Politics & Religion hue. `CONFLICT_COLOR` in `src/shared/config/conflict-color.ts` references `var(--color-conflict)` from `global.css`, shared by D3 marks, Landing panorama, Profile pages, Filters swatches, and the Profiles Directory.

| Token | Hex |
|---|---|
| `color-conflict` | `#8C2D2B` |

## Occupation Domain Palette

Use this order for People marks and Occupation filters. Adjacent pairs are checked under simulated protanopia and deuteranopia, so rerun those checks if the order changes. Each hue clears 3:1 against parchment at resting opacity. `DOMAIN_COLORS` references each token via `var(...)`.

| Domain | Token | Hex |
|---|---|---|
| Sports | `color-domain-sports` | `#9A5C73` |
| Business & Law | `color-domain-business-law` | `#347830` |
| Humanities | `color-domain-humanities` | `#4E4993` |
| Politics & Religion | `color-domain-institutions` | `#B6514C` |
| Exploration | `color-domain-exploration` | `#3E70B0` |
| Arts | `color-domain-arts` | `#A85A3D` |
| Science & Technology | `color-domain-science-technology` | `#357B5C` |
| Public Figures | `color-domain-public-figure` | `#8E672C` |

## Milestone Category Palette

Two groups supply colors for the 22 Milestone categories. Both clear 3:1 against parchment at resting opacity. The two group colors plus Conflict Red meet the lightness, chroma, and color-vision separation targets (minimum simulated ΔE 8.1 under protanopia). `MILESTONE_CATEGORY_GROUP_COLORS` references both tokens via `var(...)`. [Category grouping](../../../docs/adr/0002-milestone-category-group-conflicts-blanket-toggle.md)

| Group | Token | Hex | Rhymes with (People domain) | `MilestoneCategory` values |
|---|---|---|---|---|
| Science & Innovation | `color-milestone-science-innovation` | `#008255` | Science & Technology | `science-theory`, `medicine-health`, `communication`, `transportation`, `everyday-technology`, `food-agriculture`, `energy-industry` |
| Society & Culture | `color-milestone-social-culture` | `#946513` | Public Figures | `public-health`, `media-culture`, `landmarks`, `infrastructure`, `expedition`, `society-administration`, `culture-arts`, `religion-mythology`, `environment-geology`, `commerce-finance`, `social-movements`, `sports-entertainment`, `philosophy-education`, `law-jurisprudence`, `archaeology-anthropology` |

## Typography

| Role | Typeface |
|---|---|
| Display | Brygada 1918, Georgia, serif (`--font-display`, weight 600 for headings/wordmark; 400 italic for Profile taglines and directory subtitles) |
| Body / UI / Data | Golos Text, sans-serif (`--font-body`, weights 400/600/700), with `font-variant-numeric: tabular-nums` for years and dates |

### Type Scale

| Token | Value | Usage |
|---|---|---|
| `text-xs` | `10px` | Minimum type floor: Year Axis ticks, Minimap/Scrubber century ticks, Search lane/Profile badges, Legend badges, portrait attribution |
| `text-lane-label` | `11px` | Fixed-geometry SVG timeline lane labels and `LaneCaption` strips (coupled to pixel row pitch) |
| `text-caption` | `0.6875rem` (`11px`) | Eyebrows, tooltips, source links, secondary metadata, Filters count badge |
| `text-control` | `0.75rem` (`12px`) | Filter pills, compact Search input & result rows, Top Bar buttons, language switch, Profile Masthead action buttons, era banner, site footer |
| `text-body-sm` | `0.8125rem` (`13px`) | Help & About body, secondary descriptions, peer/event names, empty-state copy, coarse-pointer filter pills |
| `text-body` | `0.875rem` (`14px`) | Profile Key Moments & Interesting Facts prose, Landing timeline callout body & CTA, prominent Search result rows |
| `text-lead` | `1rem` (`16px`) | Landing pitch, overlap ledger headings, Profile overview & moment titles, prominent Search input, coarse-pointer Search/filter inputs (prevents iOS zoom) |
| `text-wordmark` | `1.125rem` (`18px`) | "O Tempora" wordmark beside the 24px seal |
| `text-panel-heading` | `1.25rem` (`20px`) | Filters Panel heading, Help & About modal heading, Profile card section headings, zero-match empty-state heading |
| `text-section-heading` | `1.5rem` (`24px`) | Profile "The World Around" and Profiles Directory era section headings |

Fluid display titles (`Landing` hero `h1`, `Profile` Masthead `h1`, `Profiles` directory `h1`, and Global Timeline `FocusRange` century heading `clamp(1.625rem, 3.2vw, 2.75rem)` desktop / `clamp(1.125rem, 5vw, 1.75rem)` below `960px`) scale with `rem`-based `clamp()` in their respective CSS Modules so browser text-size preferences scale prose and headings together.

## Spacing & Layout

| Token | Value | Usage |
|---|---|---|
| `space-1` | `4px` | Tight gaps, dropdown inset padding, pill vertical padding, portrait mat |
| `space-1-5` | `6px` | Compact control gaps, pill list spacing, Top Bar vertical padding |
| `space-2` | `8px` | Control group gaps, inline icon spacing, popover offset |
| `space-2-5` | `10px` | Section heading gap, pill horizontal padding, compact row padding |
| `space-3` | `12px` | Card/minimap inset margins, button horizontal padding, mobile Top Bar padding |
| `space-4` | `16px` | Panel horizontal padding, Top Bar desktop horizontal padding |
| `space-5` | `20px` | Panel vertical padding, filter section stack spacing |
| `space-6` | `24px` | Section separation, modal padding, Profile grid column gap |
| `top-bar-height` | `56px` | Standard height of the Top Bar and Landing header |
| `touch-target-min` | `44px` | Minimum hit target height/width under `@media (pointer: coarse)` |

### Canonical Measures

| Surface / Container | Max Width |
|---|---|
| Landing Page content | `980px` |
| Profile / Overview Pages & Profiles Directory | `1280px` |
| Editorial prose (`overview`, `tagline`, `momentText`) | `65–68ch` (`74ch` max on wide callout copy) |
| Desktop `FiltersPanel` popover | `420px` |
| `ModalPanel` dialog | `min(480px, 90vw)` |

## Elevation & Shadows

All floating shadows are tinted with warm Ink (`--color-text-primary`, `#241A10`) rather than pure black.

| Token | Value | Usage |
|---|---|---|
| `shadow-tooltip` | `0 2px 6px rgba(36, 26, 16, 0.15)` | `ProfileTimeline` and peer/event hover tooltips, off-timeline edge connection pills |
| `shadow-dropdown` | `0 4px 12px rgba(36, 26, 16, 0.16)` | `SearchBar` results dropdown |
| `shadow-card` | `0 4px 16px rgba(36, 26, 16, 0.12)` | Minimap card, minimap placeholder, zero-match empty-state card |
| `shadow-popover` | `0 8px 24px rgba(36, 26, 16, 0.18)` | Desktop `FiltersPanel` popover |
| `shadow-modal` | `0 8px 32px rgba(36, 26, 16, 0.24)` | Help & About modal (`ModalPanel`) |
| `shadow-sticky` | `0 10px 24px -6px rgba(36, 26, 16, 0.18), 0 2px 6px -2px rgba(36, 26, 16, 0.10)` | Stuck `ProfileTimeline` card (`[data-stuck="true"]`) |

## Z-Index Scale

| Token | Value | Usage |
|---|---|---|
| `z-axis` | `2` | `YearAxis` over lane zebra wash and era-highlight overlays |
| `z-overlay` | `4` | Zero-match empty-state card and off-timeline edge connection pills |
| `z-band` | `10` | Landing panoramic axis band |
| `z-sticky` | `20` | Sticky `ProfileTimeline` card; Landing hero stacking above panoramic band |
| `z-tooltip` | `30` | Hover tooltips on Profile pages and `ProfileTimeline` |
| `z-header` | `40` | `TopBar` and Landing top header |
| `z-dropdown` | `50` | `SearchBar` results dropdown |
| `z-modal` | `150` | `ModalPanel` backdrop (`150`) and dialog surface (`calc(var(--z-modal) + 1)`, `151`) |

## Mark Opacity

| Token | Value | Usage |
|---|---|---|
| `mark-opacity-resting` | `0.8` | Resting opacity of every lane line and dot; hover, keyboard focus, and selection restore `1`. Labels are unaffected. Every domain, group, and Conflict color holds at least 3:1 against parchment at this opacity. |

## Motion

Honors `prefers-reduced-motion: reduce`: `src/app/global.css` collapses `--motion-duration-base` to `0ms` while keeping fast color/opacity state feedback (`--motion-duration-fast`), entrance keyframes and hover arrow shifts (`ModalPanel`, `Minimap`, Landing/Profile arrows) gate on `@media (prefers-reduced-motion: no-preference)`, and JS motion helpers (`motionDurationMs`, smooth scrolling, inertia) short-circuit to `0`/`instant` under `prefers-reduced-motion: reduce`.

| Token | Value | Usage |
|---|---|---|
| `motion-duration-fast` | `120ms` | Hover and focus feedback (lane marks, filter pills, Top Bar controls, minimap viewport rect, sticky card shadow) |
| `motion-duration-base` | `200ms` | Modal entrance (`ModalPanel`) and Minimap fade-in |
| `motion-easing` | `cubic-bezier(0.4, 0, 0.2, 1)` | Shared easing for all transitions and animations |

## Border Radius Scale

Bookbinder geometry: crisp corners on folio cards, inputs, and buttons; full pills reserved strictly for tags, filter pills, compact Top Bar chrome, badges, dots, and round-cap timeline marks.

| Token | Value | Usage |
|---|---|---|
| `radius-xs` | `3px` | Inline text links (`SiteFooter`, `HelpPanel`, `ProfilesIndexPage` era links, `ProfilePageApp` status links) focus outline radius |
| `radius-sm` | `4px` | Search result rows, tooltips, century axis tabs, scrubber focus ring, compact hover rows |
| `radius-md` | `6px` | Rectangular action buttons (`See era on Timeline`, `Wikipedia ↗`, `Explore the Timeline`, `Clear filters`, `Try again`), matted portraits, connected peer/event cards, mobile sheet top corners |
| `radius-lg` | `8px` | Cards, panels, and prominent folio Search input (Minimap, desktop Filters popover, Search dropdown, Landing folio & panoramic band, Profile Story/World/Timeline cards, empty-state card) |
| `radius-xl` | `12px` | Modals (`ModalPanel`) |
| `radius-full` | `9999px` | Filter pills, compact Top Bar search input & action buttons, close buttons, era banner, color swatches, badges |
