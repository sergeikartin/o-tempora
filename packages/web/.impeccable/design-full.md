# Design System: O Tempora (Prussian Codex)

## Overview

**Creative North Star: "Prussian Codex — An Unfolding Chronicle"**

O Tempora sets world history as a single-theme cotton-rag codex: clean Cotton Rag Folio (`#f8f2e6`) for editorial reading, Recessed Margin (`#efe6d6`) for structural tracks and timeline scrolls, crisp Vellum Slips (`#fdfaf3`) for floating overlays and interactive controls, Iron-Gall Ink (`#21170f`) typography, archival Oxford double rules (`--rule-ledger`), cut-sheet bookbinder radii (`0px / 2px / 3px / 4px`), Prussian Fountain Ink (`#1d4a6e`) as the reader's annotation & navigation accent, and a single Cinnabar Wax Seal (`#972a28`) reserved for the O Tempora emblem.

**Key Characteristics:**
- **Folio forward, margins recessed:** Reading surfaces open onto clean Cotton Rag Folio (`#f8f2e6`); Top Bar, Global Timeline canvas, `ProfileTimeline`, Landing panoramic strip & mini-timeline, and Profile Interesting Facts marginalia step down into Recessed Margin (`#efe6d6`); transient overlays lift onto Vellum Slips (`#fdfaf3`).
- **Two-ink separation:** Prussian Fountain Ink (`#1d4a6e`) owns reader focus, active chips, links, era-highlight lens, minimap viewport, and primary CTAs; Cinnabar (`#972a28`) stays strictly on the wax seal mark; Madder Crimson (`#8e252c`) owns Conflicts without colliding with UI chrome or Politics & Religion (Tyrian Plum `#7a3566`).
- **Book prose vs. tabular apparatus:** `Literata` sets display headings, italic taglines, Profile narrative prose (`17.5px` Overview, `16.5px` Key Moments, `15px` Interesting Facts, `62ch` measure), and italic marginalia dates, while `Golos Text` with `tabular-nums` stays on timeline marks, axis ticks, search, and dense controls.
- **Cut-sheet geometry:** Square-cut `0px` folios/portraits, `2px–4px` letterpress controls and tipped-in slips; `9999px` reserved strictly for geometric data marks (dots, round-cap bars, pigment swatches).
- **Bilingual & touch parity:** Full English and Russian support (including Cyrillic `Literata` 400/400i/600 and `Golos Text`) and `44px` minimum touch targets under `@media (pointer: coarse)`.

## Colors

Canonical CSS custom property definitions and OKLCH coordinates live in [Design tokens](../docs/design-tokens.md) and `src/app/global.css`.

- **Surfaces:** Cotton Rag Folio (`#f8f2e6`), Recessed Margin (`#efe6d6`), Vellum Slip (`#fdfaf3`), Engraved Axis (`#e5dac7`).
- **Inks:** Iron-Gall Ink (`#21170f`, 15.8:1), Secondary Ink (`#5e5145`, 6.9:1), Marginalia Ink (`#716557`, 5.1:1).
- **Borders & Rules:** Hairline (`#d3c7b4`), Ledger Rule (`#b3a48d`, `3px double` via `--rule-ledger`), Control Border (`#7b6e5c`, 4.5:1 on Folio / 4.0:1 on Margin).
- **Reader Accent & Seal:** Prussian Fountain Ink (`#1d4a6e`, 8.4:1), Deep Prussian (`#0a3151`, 12.0:1 for `:focus-visible` & CTA hover), Cinnabar Seal (`#972a28`) & Deep Cinnabar (`#6a0d14`) for the `Logo` mark.
- **Calibrated Mineral Data Pigments:** Madder Crimson (`#8e252c`) for Conflicts; 8 uniform-lightness Occupation Domain pigments (Venetian Rose `#8b4655`, Terre Verte `#4a6729`, Lapis Indigo `#4b4a8e`, Tyrian Plum `#7a3566`, Azurite Blue `#236481`, Burnt Sienna `#934524`, Verdigris Teal `#23685b`, Raw Ochre `#805c1b`); Malachite (`#236347`) and Antique Amber (`#86531c`) for Milestone groups. All clear `≥ 3.67:1` against Margin paper at `0.85` resting opacity.

## Typography, Elevation & Motion

- **Prose:** `Literata` 400/600 at `1.09375rem` (`17.5px`, `1.64` line-height, `62ch`) on Profile Overview, `1.03125rem` (`16.5px`, `1.68` line-height, `62ch`) on Key Moments, `0.9375rem` (`15px`, `1.64` line-height) on Interesting Facts, and `Literata` 400 italic for Key Moment marginalia dates.
- **Apparatus:** `Golos Text` (`10px` axis/badges floor, `11px` timeline labels, `12px` controls, `tabular-nums`).
- **Elevation:** Static editorial sections rely on Oxford double rules and paper-tone stepping. Floating slips use two-tier warm Iron-Gall (`#21170f`) shadows (`--shadow-tooltip` through `--shadow-modal`, `--shadow-sticky`).
- **Motion:** `110ms` pen-on-paper hover/focus (`--motion-duration-fast`), `240ms` damped scroll-unfold (`--motion-duration-base`) on `cubic-bezier(0.22, 1, 0.36, 1)`; reduced motion collapses `--motion-duration-base` to `0ms`.
