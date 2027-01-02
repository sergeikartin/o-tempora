---
status: accepted
supersedes:
  - 0002-milestone-category-group-conflicts-blanket-toggle.md
  - ../packages/data-pipeline/docs/adr/0013-rename-lanes-to-conflicts-and-milestones.md
---

# Unify Conflicts and Milestones into a single Events lane with three category groups

## Context

Conflicts and Milestones already shared nearly every structural property across the stack:

- On the Global Timeline they occupied one combined visual band (`ConflictsMilestonesLane`), shared one offline row-packing space and one Minimap ridge, and already shared one flat 3-pill filter list (`Conflicts` + `Science & Innovation` + `Society & Culture`, added via a UI-only sentinel in ADR 0002's addendum).
- Both lanes could be either period-shaped (`period`) or point-shaped (`at`), shared the same Wikidata sitelink + Wikimedia pageview Fame Score formula, the same curated enrichment pipeline, and the same Profile Page layout (`People Alive Then` grouped by Occupation Domain + filtered World Events).
- Maintaining `Conflicts` and `Milestones` as separate top-level lanes forced duplicate raw snapshot files (12 files instead of 6), duplicate dataset arrays (`conflicts` + `milestones`), separate TypeScript interfaces (`Conflict` + `Milestone`), a third entity type and profile directory (`profiles/conflicts/` + `profiles/milestones/`), and artificial curation boundaries for political/geopolitical events that straddle conflict and social history (revolutions, coups, treaties, partitions, collapses of states).

## Decision

Consolidate on **two lanes everywhere**: **People** (`people` / `person`) and **Events** (`events` / `event`).

1. **Shared data model (`@o-tempora/shared-types`):**
   - Replace `Conflict`, `Milestone`, `MilestoneCategoryGroup`, and `MILESTONE_CATEGORY_GROUPS` with `HistoricalEvent` (avoiding collision with the DOM `Event` interface), `EventCategoryGroup = 'conflicts' | 'science-innovation' | 'social-culture'`, and `EVENT_CATEGORY_GROUPS`.
   - `MarkDataset` becomes `{ people: Person[]; events: HistoricalEvent[] }`, `PROFILE_LANES = ['people', 'events']`, and `DETAIL_LEVEL_FAME_SCORE_FLOORS.events = [87, 82, 76, 55]` (unifying the previous `conflicts`/`milestones` floors while preserving the `82` Global Timeline L2 eligibility bar).
2. **Pipeline (`packages/data-pipeline`):**
   - Merge the 6 pairs of `conflicts-*.raw.json` + `milestones-*.raw.json` into 6 `events-*.raw.json` files and move committed profiles from `data/raw/profiles/{conflicts,milestones}/` to `data/raw/profiles/events/`.
   - Keep all 28 curated leaf categories (`EVENT_CATEGORIES`) mapped cleanly to the 3 `EventCategoryGroup` values via `EVENT_CATEGORY_TO_GROUP` (`war`, `battle`, `rebellion`, `coup-detat`, `conquest`, `terrorist-attack` → `'conflicts'`; existing 7 science categories → `'science-innovation'`; existing 15 society/culture categories → `'social-culture'`).
   - Preserve conflict-specific SPARQL date priority (`['P580', 'P585']`) when `categoryGroup === 'conflicts'` and the broader 10-property `EVENT_DATE_PROPERTIES` `COALESCE` list for other events; support both `tagline` and `fameSource` overrides on any `CuratedEvent`.
   - Include `categoryGroup` on `ProfileSubject` and `en.brief.json` so `prompts/profile-writer.md` keeps conflict-specific Overview framing keyed off `categoryGroup: "conflicts"`.
   - Narrow CLI `--lane` to `people | events`.
3. **Web UI, SEO & Analytics (`packages/web`):**
   - Rename the lower Global Timeline lane (`EventsLane`) and Filters Panel section to **Events** (`События`) with its 3 color/filter pills (`Conflicts`, `Science & Innovation`, `Society & Culture`) backed by CSS tokens `--color-event-conflicts` (`#8e252c`), `--color-event-science-innovation` (`#236347`), and `--color-event-social-culture` (`#86531c`).
   - Use lane-level badges (`Person` / `Event`, `Человек` / `Событие`) in Search and 3 tabs (`All | People | Events`) on `/profiles/`, while keeping the 3 category-group labels + dots on Profile/Overview Mastheads, `ProfileTimeline`, and directory cards (`domainAffinityBonus` maps directly to `EventCategoryGroup`).
   - Standardize SEO metadata (`profile-shells.ts`) to uniform Event `<title>`/`<meta description>` templates and JSON-LD `@type: "Event"` (with `startDate` and optional `endDate`), and standardize `data-entity-type` and analytics `entityType` to `'person' | 'event'` (filter analytics key `'event_category'`).
   - **Zero URL changes:** canonical `/<slug>/`, `/entry/?s=<slug>`, and `/timeline/?e=<slug>` routes remain identical.

## Consequences

- Every pre-existing ADR predating this decision is preserved verbatim as historical record; `docs/adr/0002-milestone-category-group-conflicts-blanket-toggle.md` and `packages/data-pipeline/docs/adr/0013-rename-lanes-to-conflicts-and-milestones.md` are marked `status: superseded`.
- Curating geopolitical, constitutional, diplomatic, and military events now lives in one `events-curated.raw.json` list without forcing an up-front lane split, while the `Conflicts` color group and filter pill remain first-class for visitors.
- This is a breaking internal change to `@o-tempora/shared-types`, `marks.*.json` (`{ people, events }`), and the pipeline `--lane` CLI; all monorepo consumers were updated in the same change.
