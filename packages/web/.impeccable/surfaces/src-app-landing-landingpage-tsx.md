---
version: 1
slug: "src-app-landing-landingpage-tsx"
primary_target: "src/app/landing/LandingPage.tsx"
related_targets: ["src/app/landing/LandingPage.module.css"]
---

# Landing page (/ and /ru/)

Mode: Persuade. A visitor arriving from a shared link can open the selected story’s passage on its Profile Page. Dates come from the published dataset and each historical connection is documented in the linked Profile.

## Direction contract

A Fraunces sentence introduces one of seven Curiosities. The figure places the people and events on a common axis, and a caption explains the connection. Visitors choose which story to read next.

The page uses Ledger & Ink parchment, ink text and one oxblood call to action. People appear above the ruler and events below. Dates use tabular figures. Periods use round-capped bars in the timeline palette, cut square where the window clips them. A single date appears as a dot.

The headline and pitch introduce the picker, which stays in place as stories change. At 760px and wider the story and its action sit beside the figure. The figure shares the parchment surface, `ZebraLayer`, and `YearAxis` primitives with the timeline and Profile Pages. Below 640px and in short viewports, previous and next buttons replace the chips. Short landscape phones keep the figure beside the story. The action stays above the fold at 360×640. The selected story travels in the URL hash and across the language switch.

FORM: Quiet Folio with a case switcher; user-chosen over a scroll of curiosities and an auto-rotating hero (seed:d12fb562934fb476, reroll 3, assigned form kept).

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
