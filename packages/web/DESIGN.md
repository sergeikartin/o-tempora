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
    fontSize: "clamp(1.625rem, 3.2vw, 2.75rem)"
    fontWeight: 600
    lineHeight: 1.08
  section-heading:
    fontFamily: "\"Brygada 1918\", Georgia, serif"
    fontSize: "1.5rem"
    fontWeight: 600
    lineHeight: 1.18
  panel-heading:
    fontFamily: "\"Brygada 1918\", Georgia, serif"
    fontSize: "1.25rem"
    fontWeight: 600
    lineHeight: 1.2
  wordmark:
    fontFamily: "\"Brygada 1918\", Georgia, serif"
    fontSize: "1.125rem"
    fontWeight: 600
    lineHeight: 1.2
  lead:
    fontFamily: "\"Golos Text\", sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.48
  body:
    fontFamily: "\"Golos Text\", sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.6
  body-sm:
    fontFamily: "\"Golos Text\", sans-serif"
    fontSize: "0.8125rem"
    fontWeight: 400
    lineHeight: 1.5
  control:
    fontFamily: "\"Golos Text\", sans-serif"
    fontSize: "0.75rem"
    fontWeight: 400
    lineHeight: 1.4
  caption:
    fontFamily: "\"Golos Text\", sans-serif"
    fontSize: "0.6875rem"
    fontWeight: 400
    lineHeight: 1.4
  lane-label:
    fontFamily: "\"Golos Text\", sans-serif"
    fontSize: "11px"
    fontWeight: 400
    lineHeight: 1
  eyebrow:
    fontFamily: "\"Golos Text\", sans-serif"
    fontSize: "0.6875rem"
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
  xs: "3px"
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

<!-- impeccable:design-map -->
Name: O Tempora
Colors: primary: oxblood #8a2a1a; secondary: conflict-red #8c2d2b; neutral: parchment #f2e9d2; primary: oxblood-deep #6e2013; secondary: domain-sports #9a5c73; secondary: domain-business-law #347830 (+18 more in the sidecar)
Fonts: Brygada 1918 (focus-range, section-heading, panel-heading, wordmark); Golos Text (lead, body, body-sm, control, caption, lane-label, eyebrow, axis-label, badge)
Spacing: space-1 4px, space-1-5 6px, space-2 8px, space-2-5 10px, space-3 12px, space-4 16px, space-5 20px, space-6 24px
Radius: xs 3px, sm 6px, md 8px, lg 12px, xl 16px, full 9999px
Elevation:
- Tooltip: 0 2px 6px rgba(36, 26, 16, 0.15)
- Dropdown: 0 4px 12px rgba(36, 26, 16, 0.16)
- Card: 0 4px 16px rgba(36, 26, 16, 0.12)
- Popover: 0 8px 24px rgba(36, 26, 16, 0.18)
- Modal: 0 8px 32px rgba(36, 26, 16, 0.24)
- Sticky: 0 10px 24px -6px rgba(36, 26, 16, 0.18), 0 2px 6px -2px rgba(36, 26, 16, 0.10)
Map: docs/design-tokens.md
Full: .impeccable/design-full.md (read a section when you need its detail)
