---
version: 1
slug: "src-app-landing-landingpage-tsx"
primary_target: "src/app/landing/LandingPage.tsx"
related_targets:
  [
    "src/app/landing/LandingPage.module.css",
    "src/app/landing/PanoramicAxisBand.tsx",
    "src/app/landing/curiosities.ts",
    "src/features/search-timeline-entities/ui/SearchBar.tsx",
    "src/features/search-timeline-entities/ui/SearchBar.module.css",
  ]
---

# Landing page (/ and /ru/)

Mode: Persuade. Cold visitors arriving from a shared link immediately see what O Tempora does, can search ~4,600 figures and events from a prominent hero input, can jump into five surprising historical overlaps, or step into the 2,800-year Global Timeline — all above the desktop fold in one calm Ledger & Ink broadsheet.

## Direction contract

- **THESIS:** O Tempora distills its landing page to three non-overlapping paths above the desktop fold — prominent search, five surprising historical overlap hooks, and one spacious 2,800-year panoramic timeline band — refusing both redundant entry lists and competing miniature charts.
- **OWN-WORLD:** Established Ledger & Ink system: warm parchment ground (`#f2e9d2`), ledger paper (`#fbf6e9`), ivory vellum raised controls (`#fffdf7`), axis-bar tint (`#ebddbd`), iron-gall ink (`#241a10`), faded ink (`#6b6046`), one oxblood primary seal (`#8a2a1a` / `#6e2013`) reserved for the Explore the Timeline CTA, domain/conflict/milestone mark colors, Brygada 1918 display (600) and Golos Text body/tabular numerals, hairline & double ledger rules, and real engraved `YearAxis` / `ZebraLayer` primitives.
- **STORY:** The visitor reads the one-line thesis, searches any person, conflict, or milestone directly in the hero, clicks one of five surprising chronological overlap hooks into a curated Profile Page passage, or opens the full 2,800-year Global Timeline from the spacious panoramic band below.
- **FIRST VIEWPORT:** Minimal single-row top bar (`Logo` left, `Language` right); below it, a single-column stacked broadsheet leading with the Brygada 1918 headline, one-line pitch, and full-measure prominent search input, followed by an asymmetric Ledger Folio ("Start with a profile") pairing one lead two-life overlap (with a real proportional mini-timeline and direct "Read profile" cue) alongside four chronological profile hooks across antiquity to the 21st century (spanning People, Milestones, and Conflicts; each cross-highlighting its mark on the panoramic strip on hover/focus), anchored above a full-width, generously spaced "See the bigger picture" panoramic `YearAxis` band with the single oxblood primary CTA — fitting cleanly inside 1440×900 desktop in both EN and RU.
- **FORM:** Single-column Stacked Search & Overlap Ledger over Panoramic Band (seed: none (pinned) — user-directed shape brief + pivot: "now i dont like 2 column hero, lets make it single column and stacked", "5 hooks", "Keep the current sparse marks on the strip, just give the band generous height and padding", "Minimal utility bar: only Logo on the left and Language switcher on the right").
- **FINISH:** "unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance"
