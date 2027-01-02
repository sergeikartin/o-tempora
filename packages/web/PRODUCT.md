# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Curious, history-minded visitors arriving cold from a shared link (HN, Reddit, social) who decide within about ten seconds whether to stay. Their job: see who lived at the same time as whom, and what else was happening. Recruiters and portfolio viewers are a side effect, not a design driver. Phone visitors (~360–390 px, both orientations) are first-class.

## Product Purpose

O Tempora (otempora.info) pairs curated **Profile Pages** (and auto-generated **Overview Pages** for ~4,300 additional figures and events) with a panoramic, fixed-scale **Global Timeline** spanning roughly 800 BCE to the present. Profiles & Overview Pages answer *“what was happening when this person or event was alive?”*; the Global Timeline answers *“what was happening in this era in general?”*. Success is a cold visitor understanding the timeline within seconds and exploring without instruction.

## Positioning

People and historical events (conflicts, science & innovation, society & culture) on one shared, pannable ~1-century-per-screen axis displaying curated Profiles, paired with dedicated Profile Pages (`/<slug>/`), auto-generated Overview Pages (`/entry/?s=<slug>`), global Search across all ~4,600 entities backed by real Pantheon 2.0 / Wikidata / Wikipedia data, and an era-highlighting lens (`/timeline/?e=<slug>`). The site serves static datasets and loads published Profiles and Detail buckets on demand. Visitors can browse without an account.

## Operating Context

See the [visitor flow and supported locales](../../docs/product-scope.md). The site is a static, read-only experience.

## Capabilities and Constraints

- Out of scope are accounts, editing, live external data, share cards, dark mode, “on this day,” embeds and PWA features. [V1 boundaries](../../docs/product-scope.md)
- Public copy says “conflicts” and keeps internal terms such as Lane and Fame Score out of labels. [Glossary](../../GLOSSARY.md)
- Use astronomical year numbering internally and BCE/CE labels for visitors.

## Brand Commitments

Keep the O Tempora name and the Prussian Codex cotton-rag identity (iron-gall ink, Prussian Fountain Ink reader voice, Cinnabar wax seal, mineral pigments). [Design tokens](docs/design-tokens.md)

## Evidence on Hand

- Real datasets from Pantheon 2.0, Wikidata and Wikipedia (CC BY-SA 4.0, attributed in the site footer and the Timeline Help & About modal).
- No testimonials, user numbers, press or usage metrics exist; do not fabricate any.

## Product Principles

1. The "aha" comes first: every cue serves seeing who lived together and what else was happening.
2. Explain by showing the real timeline, not about it; no onboarding pop-ups or coach marks, and Help is only ever opened by the visitor.
3. Plain language over domain jargon in everything the visitor reads.
4. Trust through restraint: accurate attribution, no fabricated claims, a working link on every shared state.
5. Static and fast: no feature that needs a backend or live data.

## Accessibility & Inclusion

Launch bar: axe with no serious or moderate violations across 1440×900, 768×1024 and 390×844 touch in both locales; usable touch-target sizes on phone; keyboard operable (`?` opens Help & About on the Timeline, Escape closes). Russian string lengths must be checked wherever copy is added.
