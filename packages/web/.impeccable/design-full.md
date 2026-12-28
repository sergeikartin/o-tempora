---
name: O Tempora
description: An interactive timeline of world history set as a parchment ledger — iron-gall ink, one oxblood seal.
colors:
  parchment: "#f2e9d2"
  ledger-paper: "#fbf6e9"
  white-sheet: "#fffdf7"
  axis-bar: "#ebddbd"
  hairline: "#e0d3ac"
  rule-strong: "#c7b383"
  control-border: "#837757"
  ink: "#241a10"
  faded-ink: "#6b6046"
  oxblood: "#8a2a1a"
  oxblood-deep: "#6e2013"
  selection-halo: "#241a1024"
  scrim: "#241a1066"
  conflict-red: "#8c2d2b"
  domain-sports: "#9a5c73"
  domain-business-law: "#347830"
  domain-humanities: "#4e4993"
  domain-institutions: "#b6514c"
  domain-exploration: "#3e70b0"
  domain-arts: "#a85a3d"
  domain-science-technology: "#357b5c"
  domain-public-figure: "#8e672c"
  milestone-science-innovation: "#008255"
  milestone-social-culture: "#946513"
typography:
  focus-range:
    fontFamily: "\"Brygada 1918\", Georgia, serif"
    fontSize: "clamp(26px, 3.2vw, 44px)"
    fontWeight: 600
    lineHeight: 1.08
  section-heading:
    fontFamily: "\"Brygada 1918\", Georgia, serif"
    fontSize: "24px"
    fontWeight: 600
    lineHeight: 1.18
  panel-heading:
    fontFamily: "\"Brygada 1918\", Georgia, serif"
    fontSize: "20px"
    fontWeight: 600
    lineHeight: 1.2
  wordmark:
    fontFamily: "\"Brygada 1918\", Georgia, serif"
    fontSize: "18px"
    fontWeight: 600
    lineHeight: 1.2
  lead:
    fontFamily: "\"Golos Text\", sans-serif"
    fontSize: "16px"
    fontWeight: 400
    lineHeight: 1.48
  body:
    fontFamily: "\"Golos Text\", sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.6
  body-sm:
    fontFamily: "\"Golos Text\", sans-serif"
    fontSize: "13px"
    fontWeight: 400
    lineHeight: 1.5
  control:
    fontFamily: "\"Golos Text\", sans-serif"
    fontSize: "12px"
    fontWeight: 400
    lineHeight: 1.4
  caption:
    fontFamily: "\"Golos Text\", sans-serif"
    fontSize: "11px"
    fontWeight: 400
    lineHeight: 1.4
  lane-label:
    fontFamily: "\"Golos Text\", sans-serif"
    fontSize: "11px"
    fontWeight: 400
    lineHeight: 1
  eyebrow:
    fontFamily: "\"Golos Text\", sans-serif"
    fontSize: "11px"
    fontWeight: 600
    lineHeight: 1.2
    letterSpacing: "0.06em"
  axis-label:
    fontFamily: "\"Golos Text\", sans-serif"
    fontSize: "10px"
    fontWeight: 400
    lineHeight: 1
    fontFeature: "tnum"
  badge:
    fontFamily: "\"Golos Text\", sans-serif"
    fontSize: "10px"
    fontWeight: 600
    lineHeight: 1.2
    letterSpacing: "0.02em"
rounded:
  sm: "6px"
  md: "8px"
  lg: "12px"
  xl: "16px"
  full: "9999px"
spacing:
  space-1: "4px"
  space-1-5: "6px"
  space-2: "8px"
  space-2-5: "10px"
  space-3: "12px"
  space-4: "16px"
  space-5: "20px"
  space-6: "24px"
components:
  pill:
    backgroundColor: "{colors.white-sheet}"
    textColor: "{colors.ink}"
    typography: "{typography.control}"
    rounded: "{rounded.full}"
    padding: "4px 10px"
  pill-hover:
    backgroundColor: "{colors.ledger-paper}"
  pill-active:
    backgroundColor: "{colors.ledger-paper}"
    textColor: "{colors.ink}"
  search-input:
    backgroundColor: "{colors.white-sheet}"
    textColor: "{colors.ink}"
    typography: "{typography.control}"
    rounded: "{rounded.full}"
    padding: "6px 10px 6px 30px"
  search-input-prominent:
    backgroundColor: "{colors.white-sheet}"
    textColor: "{colors.ink}"
    typography: "{typography.lead}"
    rounded: "{rounded.full}"
    padding: "12px 16px 12px 40px"
    height: "50px"
  button-primary:
    backgroundColor: "{colors.oxblood}"
    textColor: "{colors.white-sheet}"
    typography: "{typography.body}"
    rounded: "{rounded.md}"
    padding: "11px 22px"
  button-primary-hover:
    backgroundColor: "{colors.oxblood-deep}"
  button-secondary:
    backgroundColor: "{colors.white-sheet}"
    textColor: "{colors.ink}"
    typography: "{typography.control}"
    rounded: "{rounded.md}"
    padding: "5px 12px"
  close-button:
    backgroundColor: "{colors.parchment}"
    textColor: "{colors.ink}"
    rounded: "{rounded.full}"
    size: "28px"
  card:
    backgroundColor: "{colors.ledger-paper}"
    textColor: "{colors.ink}"
    rounded: "{rounded.lg}"
    padding: "20px 24px"
  era-banner:
    backgroundColor: "{colors.ledger-paper}"
    textColor: "{colors.ink}"
    typography: "{typography.control}"
    rounded: "{rounded.full}"
    padding: "6px 12px"
  year-axis:
    backgroundColor: "{colors.axis-bar}"
    textColor: "{colors.faded-ink}"
    typography: "{typography.axis-label}"
---

# Design System: O Tempora

## Overview

**Creative North Star: "The Scribe’s Chronicle"**

O Tempora sets world history as a single-theme parchment ledger: warm Parchment ground, Ledger Paper editorial cards, iron-gall Ink typography, and one Oxblood Seal accent for active interactive states and primary actions. Chrome stays quiet and compact so historical marks, dates, and prose remain prominent across all three surfaces — the Landing Page, Curated Profile & Overview Pages, and the Global Timeline.

Labels use plain, sentence-case nouns with zero marketing filler, gradients, or chrome imagery. Entity portraits appear only on Profile and Overview Pages.

**Key Characteristics:**
- Warm three-sheet paper hierarchy (Parchment, Ledger Paper, White Sheet) with Ink-tinted elevation and zero pure-black shadows.
- One semantic accent (Oxblood Seal) for active pills, primary CTAs, era-highlight overlays, search-match highlights, and viewport indicators.
- Shared timeline visual grammar (`ZebraLayer`, `YearAxis`, `LaneCaption`, round-cap period bars, point dots, tapered approximate-date tails) across Landing, Profile Pages, and Global Timeline.
- Bilingual parity (English and Russian) and first-class touch support (`44px` minimum targets on coarse pointers, responsive down to `360–390px`).

## Colors

Canonical CSS custom property definitions live in [Design tokens](../docs/design-tokens.md) and `src/app/global.css`.

### Primary
- **Oxblood Seal** (`#8a2a1a`): The sole interactive accent — active filter pill rings, primary CTA button fills, era-highlight band/banner, search-match bolding, Profile/Legend badges, minimap viewport rectangle, scrubber thumb, and search caret. Clears 6.4:1 as text on Parchment and Ledger Paper.
- **Deep Oxblood** (`#6e2013`): Keyboard focus ring (`2px` solid outline, 8.3:1+ on every ground) and primary CTA hover fill.

### Data Encoding
People use the 8-color Occupation Domain palette in its fixed color-vision-checked order (`--color-domain-*`), Milestones use two category-group hues (`--color-milestone-science-innovation` `#008255`, `--color-milestone-social-culture` `#946513`), and Conflicts share Conflict Red (`--color-conflict` `#8c2d2b`). `DOMAIN_COLORS`, `MILESTONE_CATEGORY_GROUP_COLORS`, and `CONFLICT_COLOR` all reference `:root` CSS variables directly so SVG marks and DOM swatches stay in lockstep. Keep entry labels in Ink. Round-cap lines encode periods and dots encode single-year points; every hue clears 3:1 against Parchment at resting opacity (`0.8`).

### Neutral
- **Parchment** (`#f2e9d2`): Page and timeline canvas background; close button fill.
- **Ledger Paper** (`#fbf6e9`): Top Bar, Filters Panel, Profile cards, floating cards, tooltips, Help & About modal, and pill/input hover fills.
- **White Sheet** (`#fffdf7`, ivory vellum): Interactive controls (filter pills, search input, search results dropdown, Top Bar buttons, Wikipedia button), Year Axis century tabs, and primary button label text.
- **Axis Bar** (`#ebddbd`): Year Axis ruler background painted at 82% opacity so zebra bands show through.
- **Ink** (`#241a10`): Primary text and every timeline label.
- **Faded Ink** (`#6b6046`): Dates, captions, placeholders, eyebrows, tick labels, secondary links (4.6:1+ contrast).
- **Control Border** (`#837757`): Interactive control borders and Year Axis century ticks/tabs (3.7:1 on Parchment, 4.1:1 on White Sheet). Hover steps to Faded Ink.
- **Hairline** (`#e0d3ac`) and **Strong Rule** (`#c7b383`): Structural dividers, Top Bar/Landing header underline, and decade ticks.
- **Selection Halo** (`#241a10` at 14%): Translucent ink halo drawn 8px beyond a selected, pinned, or cross-highlighted mark.
- **Scrim** (`#241a10` at 40%): Warm-ink backdrop scrim behind `ModalPanel` and the mobile Filters bottom sheet.
- **Text Selection** (`::selection`): Global Oxblood tint at 22% across all three surfaces.

**The Focus Ring Rule.** Reserve Deep Oxblood outlines for `:focus-visible` (2px solid, 1–2px offset). Never confuse focus outlines with resting or active control borders.

## Typography

**Display Font:** Brygada 1918 (600 for screen headings, panel titles, and wordmark; 400 italic for Profile taglines and directory subtitles; Georgia serif fallback).
**Body / UI / Data Font:** Golos Text (400 / 600 / 700, sans-serif fallback) with `font-variant-numeric: tabular-nums` for years, lifespans, counts, and axis ticks.

### Hierarchy
- **Fluid Page Titles:** Landing `h1` (`clamp(2rem, 3.6vw, 2.85rem)`), Profile Masthead `h1` (`clamp(2rem, 3.2vw, 2.75rem)`), and Global Timeline `FocusRange` century overview heading (`clamp(26px, 3.2vw, 44px)` desktop; `clamp(18px, 5vw, 28px)` at `<= 960px`), all in Brygada 1918 600.
- **Section Heading** (`--text-section-heading`, 24px, Brygada 1918 600, 1.18): Profile "The World Around" heading.
- **Panel Heading** (`--text-panel-heading`, 20px, Brygada 1918 600, 1.2): Filters Panel heading, Help & About modal heading, Profile card headings, zero-match empty-state heading.
- **Wordmark** (`--text-wordmark`, 18px, Brygada 1918 600, 1.2): "O Tempora" beside the 24px seal mark.
- **Lead** (`--text-lead`, 16px, Golos Text 400, 1.48): Landing pitch, overlap ledger subject names (Brygada 1918 600), prominent Search input, and coarse-pointer Search inputs (prevents iOS Safari auto-zoom).
- **Body** (`--text-body`, 14px, Golos Text 400, 1.6): Profile Key Moments & Interesting Facts prose, Landing timeline callout body & CTA, prominent Search result rows.
- **Body Small** (`--text-body-sm`, 13px, Golos Text 400, 1.5): Help & About prose, Landing overlap descriptions, peer/event names, site footer, empty-state copy, coarse-pointer filter pills.
- **Control** (`--text-control`, 12px, Golos Text 400/600, 1.4): Filter pills (600 when active), compact Search input & result rows, Top Bar buttons, language switch, Profile Masthead action buttons, era banner.
- **Caption & Lane Label** (`--text-caption`, 11px, Golos Text 400): Timeline lane labels, tooltips, source links, secondary metadata, Filters count badge.
- **Eyebrow & Lane Caption** (`--text-caption`, 11px, Golos Text 600/700, 0.06em tracking, uppercase): Filters section headings, Help & About headings, vertical `LaneCaption` strips.
- **Axis Label & Badge** (`--text-xs`, 10px, Golos Text 400/600): Year Axis ticks, Minimap/Scrubber century ticks, Search lane & Profile badges, Legend badges, portrait attribution. Nothing smaller occurs anywhere in the app.

## Layout

### Three Surfaces
1. **Landing Page (`/`, `/ru/`):** Minimal `56px` Ledger top header (`Logo` + bare typographic `EN / RU` language switch over a Hairline underline), single-column stacked hero (`980px` measure) with thesis, pitch, and prominent global Search pill, a hairline-ruled chronological ledger of five surprising historical overlaps (with two-mark SVG glyphs linking to anchored Profile passages), a full-width `PanoramicAxisBand` ("See the bigger picture") into `/timeline/`, and a compact `SiteFooter`.
2. **Curated Profile Pages (`/<slug>/`) & Overview Pages (`/entry/?s=<slug>`):** Shared `TopBar` (`Logo`, compact Search pill, language switch), editorial Masthead (`1280px` max width) with optional portrait, title + consistent `Wikipedia ↗` / `Read on Wikipedia ↗` button, dates/lifespan/tagline, domain & regions, and overview or Wikipedia description (with retry fallback). Curated Profiles display a two-column Story Band (Key Moments + Interesting Facts) above the `See era on Timeline` primary CTA and sticky `ProfileTimeline`; Overview Pages lead directly from Masthead into `See era on Timeline` + `ProfileTimeline`. Both conclude with the filterable "World Around" two-column grid (Generations & Connections + tabbed World Events) and `SiteFooter`.
3. **Global Timeline (`/timeline/`, `/ru/timeline/`):** Full-viewport (`100vh`) flex column with `TopBar` (`Logo`, compact Search pill, `Filters` button with active count badge, `?` Help & About button, language switch), `FocusRange` century overview strip (paired with the dismissible Era-highlighting lens banner when `?e=<slug>` is active), fixed-scale (~1 century/screen) pannable canvas (People above `YearAxis`, Conflicts & Milestones below, over a faint 25-year zebra wash and century seams, plus an optional era-highlight band/line and zero-match empty-state card), and desktop `Minimap` card (`> 960px`) or phone `Scrubber` strip (`<= 960px`).

### Spacing & Breakpoints
Spacing follows an 8-step ladder (`--space-1` 4px through `--space-6` 24px).
- **`<= 960px`:** Global Timeline swaps Minimap for the 24px `Scrubber` strip, converts `FiltersPanel` from a 400px desktop popover into a bottom sheet (`80vh` max) over the warm-ink scrim, and scales down `FocusRange`. Profile Pages collapse Story Band and World Around grids to one column and unstick `ProfileTimeline` (also unstuck when viewport height `<= 680px`).
- **`<= 760px`:** Landing overlap ledger rows stack description copy beneath the date/glyph/name header.
- **`<= 640px`:** `TopBar` wraps cleanly to two rows — row 1 keeps `Logo` + action buttons (`Logo` is never dropped), row 2 gives `SearchBar` full width. Landing CTA button spans full width; Profile Masthead stacks portrait and title vertically.
- **`@media (pointer: coarse)`:** Enforces `--touch-target-min: 44px` on interactive buttons, pills, links, search input (`16px` font-size), clear/close buttons, era banner actions, and footer links; suppresses hover-only peer/event tooltips.

## Elevation & Depth

Layer Parchment, Ledger Paper, and White Sheet using hairlines for inline structure and Ink-tinted (`#241a10`) shadows for floating surfaces.

### Shadow Vocabulary
- **Tooltip** (`--shadow-tooltip`: `0 2px 6px rgba(36, 26, 16, 0.15)`): `ProfileTimeline` hover tooltips, peer/event tooltips, and off-timeline edge connection pills.
- **Dropdown** (`--shadow-dropdown`: `0 4px 12px rgba(36, 26, 16, 0.16)`): `SearchBar` results dropdown.
- **Card** (`--shadow-card`: `0 4px 16px rgba(36, 26, 16, 0.12)`): Minimap card, minimap placeholder, zero-match empty-state card.
- **Popover** (`--shadow-popover`: `0 8px 24px rgba(36, 26, 16, 0.18)`): Desktop `FiltersPanel` popover.
- **Modal** (`--shadow-modal`: `0 8px 32px rgba(36, 26, 16, 0.24)`): Help & About `ModalPanel`.
- **Sticky** (`--shadow-sticky`: `0 10px 24px -6px rgba(36, 26, 16, 0.18), 0 2px 6px -2px rgba(36, 26, 16, 0.10)`): Stuck `ProfileTimeline` card.

### Layering (Z-Index Scale)
`--z-axis` (`2`) < `--z-sticky` (`20`) < `--z-tooltip` (`30`) < `--z-header` (`40`) < `--z-dropdown` (`50`) < `--z-modal` (`150`, panel `151`).

## Shapes

Round where the hand touches, gentle where it reads:
- **Fully round (`--radius-full`, `9999px`):** Filter pills, both SearchBar variants, Top Bar buttons, language switch, close buttons, era banner, color swatches, count/profile/legend badges.
- **Small (`--radius-sm`, `6px`):** Search result rows, tooltips, century axis tabs, scrubber focus ring, compact hover rows.
- **Medium (`--radius-md`, `8px`):** Rectangular buttons (`See era on Timeline`, `Wikipedia ↗`, `Explore the Timeline`, `Try again`), portraits, connected peer/event cards, mobile sheet top corners.
- **Large (`--radius-lg`, `12px`):** Cards and panels (Minimap, desktop Filters popover, Search dropdown, Profile cards, Landing panoramic band, empty-state card).
- **Extra-large (`--radius-xl`, `16px`):** Modals (`ModalPanel`).
- **Marks:** Period marks are round-cap lines (`stroke-linecap: round`), never boxes; single-year marks are dots; approximate dates use tapered dot tails.

## Components

### Pills (Filters & Profile Scope Toggles)
Consistent across `FilterPillList`, `RegionFilterGroups` (with expandable macro-region rows and circular chevron expand buttons), and Profile Page scope toggles:
- **Rest:** White Sheet fill, `1px` Control Border, `9999px` radius, `12px` Ink text, leading `10px` swatch dot for color-encoded lanes.
- **Hover:** Border steps to Faded Ink, fill to Ledger Paper.
- **Active:** Oxblood border + `inset 0 0 0 1px` Oxblood ring, Ledger Paper fill, Ink text at weight `600`. Stays Oxblood on hover. Partial macro-region selection shows a subtle 6% Oxblood tint and numeric `selected/total` count.
- **Focus:** `2px` Deep Oxblood outline (`1–2px` offset).

### Search (`SearchBar`)
Unified pill language across compact (`TopBar`) and prominent (`Landing`) variants:
- **Input:** White Sheet fill, `1px` Control Border, `9999px` radius, leading magnifying-glass SVG (`14px` compact, `18px` prominent), Oxblood caret, Faded Ink placeholder, inline `×` clear button when non-empty (returns focus to input), Ledger Paper hover, `2px` Deep Oxblood focus outline. Compact is ~30px tall (`44px` coarse); prominent is `50px` tall (`16px` text).
- **Results Dropdown:** White Sheet card (`12px` radius, Hairline border, Dropdown shadow, `--z-dropdown`), `6px`-radius rows highlighting on hover/keyboard selection in Ledger Paper, `10px` uppercase lane badge in Faded Ink, matched substring in bold Oxblood, subtle Oxblood-tinted `Profile` pill badge on curated Profiles.

### Buttons
- **Primary CTA:** Oxblood Seal fill, White Sheet (`#ffffff`) text, weight `600`, `8px` radius (`9999px` on zero-match empty-state card), hover to Deep Oxblood. Used for `Explore the Timeline`, `See era on Timeline`, and `Clear filters`.
- **Secondary / Action:** White Sheet fill, `1px` Control Border, Ink text, `8px` radius (`Wikipedia ↗` / `Read on Wikipedia ↗`) or `9999px` radius (`TopBar` Filters, `?` Help, language switch, `FiltersPanel` `Clear all`, `EraBanner` `Clear`).
- **Close:** `28px` round (`44px` coarse), Parchment fill, no border, `×` glyph.
- **Text Link:** Underlined Faded Ink (`text-underline-offset: 3px`), darkening to Ink on hover (`Source ↗`, footer links, Help & About attribution links).

### Navigation, Filters & Help Modal
- **Top Bar & Landing Header:** `56px` Ledger Paper strip with a `1px` Hairline bottom border (`--z-header`). Every surface shares the same bare typographic `EN / RU` language switch with an Oxblood active underline.
- **Filters Panel:** `420px` Ledger Paper popover (`12px` radius, Popover shadow) with a double ledger header rule (`3px double`), `20px` Brygada 1918 title, conditional Oxblood `Clear all` pill, `×` close button, and scrolling eyebrow-headed sections with wrapping Occupation and Conflicts & Milestones chips plus expandable macro-regions (5 macro-regions expanding to 22 subregions). Becomes a bottom sheet over the warm-ink scrim at `<= 960px`.
- **Help & About Modal (`HelpPanel` / `ModalPanel`):** Single combined dialog (`16px` radius, Modal shadow, `--z-modal`) opened via `?` button or `?` key on the Global Timeline, closing on Escape or backdrop click. Covers navigation, marks, colors, profiles/search, keyboard shortcuts, and Pantheon 2.0 / Wikidata / MIT attribution.

### Timeline Marks, Year Axis, Minimap & Scrubber (Signature)
- **Marks:** Round-cap lines (`0.8` resting opacity, `1` on hover/focus/selection, thickening to `9px` / `r: 7px`) and `11px` Ink labels scaling `1.15` on hover/focus. Keyboard-focusable (`tabIndex=0`, Enter/Space activates).
- **Year Axis:** Axis Bar ruler at 82% opacity with Strong Rule decade ticks, Control Border century ticks, White Sheet century tabs (`6px` radius, bold Ink), and `10px` tabular tick labels.
- **Minimap & Scrubber:** Keyboard-operable `role="slider"` controls (Arrow/Page/Home/End keys). Desktop Minimap is a floating Ledger Paper card (`12px` radius, Card shadow) with `10px` century tick strip, log-scaled People (iron-gall ink) and Events (sepia) density ridges, and draggable Oxblood viewport rect. Mobile Scrubber is a `24px` strip with `10px` century ticks and an Oxblood thumb with a `44px` upward touch hit area.

### Motion
Hover/focus feedback runs `120ms` (`--motion-duration-fast`) and modal/minimap fades run `200ms` (`--motion-duration-base`) on `cubic-bezier(0.4, 0, 0.2, 1)`. Under `prefers-reduced-motion: reduce`, both tokens collapse to `0.01ms` on `:root`.

## Do's and Don'ts

### Do:
- **Do** consume every color, type step, spacing value, radius, shadow, z-index, and motion duration from `src/app/global.css` custom properties.
- **Do** use warm Ink (`#241a10`) for all shadows and scrims, and White Sheet (`#fffdf7`) text on Oxblood Seal (`#8a2a1a`) primary buttons.
- **Do** keep active filter and scope pills in the Ledger Paper + `1px` Oxblood border + `1px` inset Oxblood ring idiom with `600` Ink text.
- **Do** verify `44px` coarse-pointer hit targets, `16px` mobile search inputs, and zero horizontal overflow in both English and Russian at `390×844`.
- **Do** keep `10px` (`--text-xs`) as the strict minimum font size and `12px` (`--text-control`) as the floor for interactive chrome.

### Don't:
- **Don't** use pure-black `rgba(0, 0, 0, ...)` shadows/scrims, gradients, or chrome imagery.
- **Don't** invent fractional half-pixel font sizes or raw hex/z-index values in CSS Modules or shared color configs.
- **Don't** drop the `Logo` at mobile breakpoints or hide keyboard focus outlines.
- **Don't** reintroduce removed V0 patterns (Detail Level switch, side detail drawer, `+`/`−` zoom buttons, or marketing copy).
