---
name: O Tempora
description: An interactive timeline of world history set as a Prussian Codex — cotton-rag folio, iron-gall ink, Prussian Fountain Ink reader voice, Cinnabar wax seal, and calibrated mineral pigments.
colors:
  cotton-rag-folio: "#f8f2e6"
  recessed-margin: "#efe6d6"
  vellum-slip: "#fdfaf3"
  axis-bar: "#e5dac7"
  hairline: "#d3c7b4"
  rule-strong: "#b3a48d"
  control-border: "#7b6e5c"
  ink: "#21170f"
  faded-ink: "#5e5145"
  marginalia-ink: "#716557"
  prussian-ink: "#1d4a6e"
  prussian-deep: "#0a3151"
  cinnabar-seal: "#972a28"
  cinnabar-deep: "#6a0d14"
  selection-halo: "#21170f24"
  scrim: "#21170f66"
  conflict-madder: "#8e252c"
  domain-sports: "#8b4655"
  domain-business-law: "#4a6729"
  domain-humanities: "#4b4a8e"
  domain-institutions: "#7a3566"
  domain-exploration: "#236481"
  domain-arts: "#934524"
  domain-science-technology: "#23685b"
  domain-public-figure: "#805c1b"
  milestone-science-innovation: "#236347"
  milestone-social-culture: "#86531c"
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
  prose:
    fontFamily: "\"Brygada 1918\", Georgia, serif"
    fontSize: "1.0625rem"
    fontWeight: 400
    lineHeight: 1.66
  prose-sm:
    fontFamily: "\"Brygada 1918\", Georgia, serif"
    fontSize: "0.96875rem"
    fontWeight: 400
    lineHeight: 1.62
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
  folio: "0px"
  xs: "2px"
  sm: "2px"
  md: "3px"
  lg: "4px"
  xl: "4px"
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
  chip:
    backgroundColor: "{colors.vellum-slip}"
    textColor: "{colors.ink}"
    typography: "{typography.control}"
    rounded: "{rounded.sm}"
    padding: "4px 10px"
  chip-hover:
    backgroundColor: "{colors.cotton-rag-folio}"
  chip-active:
    backgroundColor: "{colors.cotton-rag-folio}"
    textColor: "{colors.ink}"
  search-input:
    backgroundColor: "{colors.vellum-slip}"
    textColor: "{colors.ink}"
    typography: "{typography.control}"
    rounded: "{rounded.sm}"
    padding: "6px 10px 6px 30px"
  search-input-prominent:
    backgroundColor: "{colors.vellum-slip}"
    textColor: "{colors.ink}"
    typography: "{typography.lead}"
    rounded: "{rounded.lg}"
    padding: "12px 16px 12px 40px"
    height: "50px"
  button-primary:
    backgroundColor: "{colors.prussian-ink}"
    textColor: "{colors.vellum-slip}"
    typography: "{typography.body}"
    rounded: "{rounded.md}"
    padding: "11px 22px"
  button-primary-hover:
    backgroundColor: "{colors.prussian-deep}"
  button-secondary:
    backgroundColor: "{colors.vellum-slip}"
    textColor: "{colors.ink}"
    typography: "{typography.control}"
    rounded: "{rounded.md}"
    padding: "5px 12px"
  close-button:
    backgroundColor: "{colors.recessed-margin}"
    textColor: "{colors.ink}"
    rounded: "{rounded.sm}"
    size: "28px"
  marginalia-panel:
    backgroundColor: "{colors.recessed-margin}"
    textColor: "{colors.ink}"
    rounded: "{rounded.folio}"
    padding: "20px 24px"
  era-banner:
    backgroundColor: "{colors.cotton-rag-folio}"
    textColor: "{colors.ink}"
    typography: "{typography.control}"
    rounded: "{rounded.sm}"
    padding: "6px 12px"
  year-axis:
    backgroundColor: "{colors.axis-bar}"
    textColor: "{colors.faded-ink}"
    typography: "{typography.axis-label}"
---

# Design System: O Tempora

<!-- impeccable:design-map -->
Name: O Tempora
Colors: primary: prussian-ink #1d4a6e; primary-deep: prussian-deep #0a3151; seal: cinnabar-seal #972a28; conflict: conflict-madder #8e252c; neutral-folio: cotton-rag-folio #f8f2e6; neutral-margin: recessed-margin #efe6d6 (+21 more in the sidecar)
Fonts: Brygada 1918 (focus-range, section-heading, panel-heading, wordmark, prose, prose-sm); Golos Text (lead, body, body-sm, control, caption, lane-label, eyebrow, axis-label, badge)
Spacing: space-1 4px, space-1-5 6px, space-2 8px, space-2-5 10px, space-3 12px, space-4 16px, space-5 20px, space-6 24px
Radius: folio 0px, xs 2px, sm 2px, md 3px, lg 4px, xl 4px, full 9999px (marks/dots only)
Elevation:
- Tooltip: 0 1px 2px rgba(33, 23, 15, 0.10), 0 4px 12px -2px rgba(33, 23, 15, 0.13)
- Dropdown: 0 1px 2px rgba(33, 23, 15, 0.10), 0 6px 18px -4px rgba(33, 23, 15, 0.15)
- Card: 0 1px 2px rgba(33, 23, 15, 0.10), 0 6px 18px -4px rgba(33, 23, 15, 0.13)
- Popover: 0 2px 4px rgba(33, 23, 15, 0.12), 0 12px 28px -6px rgba(33, 23, 15, 0.18)
- Modal: 0 2px 6px rgba(33, 23, 15, 0.14), 0 16px 36px -8px rgba(33, 23, 15, 0.24)
- Sticky: 0 8px 20px -6px rgba(33, 23, 15, 0.16), 0 2px 6px -2px rgba(33, 23, 15, 0.10)
Map: docs/design-tokens.md
Full: .impeccable/design-full.md (read a section when you need its detail)
