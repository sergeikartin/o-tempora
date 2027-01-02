---
status: accepted
---

# Model multi-century polities and cultural eras as Backdrop Events

## Context

Previously, empires, dynasties, caliphates, and shogunates were either collapsed into single-year `"Founding of ..."` point events (such as `Founding of the Roman Empire` at `27 BCE` or `Founding of the Ottoman Empire` at `1299`) or dropped altogether (such as `Renaissance` and `Age of Enlightenment` in `be16e14`), because rendering multi-century spans in the `Events` lane caused two forms of visual and editorial pollution:

1. **Global Timeline (`EventsLane`):** High-fame multi-century polities (`fameScore` ~85–95) claimed rows 0–4 right next to the Year Axis across 5–8 desktop screens of scrolling, pushing discrete wars, treaties, and discoveries downward.
2. **Profile & Overview Pages (`World Events` & `ProfileTimeline`):** `selectCuratedEvents` ranks all overlapping events by `fameScore` and keeps the top 12. Full-duration empires alive during a person's life (e.g. Holy Roman, Ottoman, Ming, Mughal, Inca, Safavid, Joseon during Michelangelo's lifetime) would take over most of the 12 World Events slots and stack edge-to-edge bleed bars across the sticky `ProfileTimeline`, crowding out discrete events that actually occurred during that life.

At the same time, forcing polities into single-year `"Founding of ..."` points severely crippled the empire's *own* page (`Founding of the Roman Empire` opened only a 30-year window around `27 BCE`, omitting centuries of emperors, thinkers, and events) and prevented visitors from inspecting cultural eras like the `Renaissance` or `Age of Enlightenment` across their real historical sweep.

A pure duration cutoff (e.g. hiding any Event spanning >100 years) was rejected because it would accidentally hide iconic historical conflicts and movements that belong on the Global Timeline (`Crusades`, `Hundred Years' War`, `Protestant Reformation`, `Scientific Revolution`, `Viking Age`) while failing to catch shorter dynasties (`Qin`, `Sui`, `Rashidun`).

## Decision

Introduce an explicit **Backdrop Event** flag (`backdrop?: true` in `events-curated.raw.json`, emitted as `isBackdrop?: true` on `HistoricalEvent` in `@o-tempora/shared-types`):

1. **Full-duration spans with true thematic categories:**
   - Polities (empires, dynasties, caliphates, shogunates, kingdoms) and multi-century cultural/archaeological eras (`Renaissance`, `Age of Enlightenment`, `Classic Maya`, `Warring States period`, `Chavín culture`, `Nok culture`, `Teotihuacan`, `Sengoku period`, `Bronze Age`, etc.) carry their real historical period (`start`–`end`) and keep their natural `EventCategory` (`society-administration`, `culture-arts`, `philosophy-education`, `archaeology-anthropology`) alongside `backdrop: true`.
   - Discrete wars, revolutions, discoveries, and movements (`Crusades`, `Hundred Years' War`, `Protestant Reformation`, `Scientific Revolution`, `Viking Age`) remain regular Events (`isBackdrop` omitted).
2. **Global Timeline omission with `?e=<slug>` pinning:**
   - `isGlobalTimelineEligible` returns `false` whenever `entry.isBackdrop === true`, keeping multi-century polities and eras off the default Global Timeline regardless of `fameScore` or `hasProfile`.
   - Visiting `/timeline/?e=<slug>` (`See era on Timeline`) still pins a Backdrop Event visible on the Global Timeline with its full shaded era band.
   - `assignEventRows` packs `isBackdrop` entries in a tier strictly after Deep Cut regular events so a pinned backdrop never displaces regular events onto deeper rows.
3. **Profile & Overview Page filtering:**
   - In `buildProfileEnvironment`, `event.isBackdrop` entries are omitted from auto-populated `World Events` and `ProfileTimeline` unless explicitly linked in the subject's `connections`.
   - When a Backdrop Event itself is the subject of a Profile Page or Overview Page, its page frames its full historical span and displays all overlapping people and discrete World Events normally.
4. **Search & dataset tiering:**
   - Backdrop Events remain first-class searchable entities in global Search and keep normal `marks.core` / `marks.extended` fame tiering so major empires and eras resolve immediately from `marks.core`.

## Consequences

- The 15 previously curated `"Founding of ..."` empire/dynasty points (plus `Kerma kingdom`, `Tokugawa shogunate`, and `Roman Republic`) convert to full-duration spans with `backdrop: true`; the 10 committed `"Founding of ..."` EN+RU Profiles whose slugs and dates no longer match are removed (preserved in Git history) so those empires serve full-span Overview Pages until re-authored as full-empire Profiles. `Roman Republic` (`Q17167`), whose Profile already covered `509–27 BCE`, stays live with updated `meta.subjectDates`.
- `Renaissance` (`Q4692`) and `Age of Enlightenment` (`Q12539`), previously removed in `be16e14`, return cleanly as full-span Backdrop Events.
- Future curation can freely add major polities and historical eras without risking Global Timeline or Profile World Events clutter.
