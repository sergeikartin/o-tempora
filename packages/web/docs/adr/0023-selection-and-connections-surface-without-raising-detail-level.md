---
status: superseded
superseded-by: 0027-unprofiled-entity-opens-raise-detail-level.md
supersedes: 0022-search-index-spans-detail-levels.md
---

# Selection and Connections surface on the timeline without raising Detail Level

## Context

Previously, opening any entity below the active **Detail Level** — via a **Landing Page** **Curiosity** (such as Mary Shelley at Deep Cut), an **Entity Link**, a **Search** pick, or a **Connection** — raised the global **Detail Level**, and both **Search** results and **Profile** **Connections** displayed level badges to warn the visitor. That forced visitors to reason about **Detail Level** during normal reading and flooded the timeline with ~4,600 marks on a single click from the Landing Page. Meanwhile, opening a Profiled Level 4 entity also downloaded the full ~3.4 MB `people.detail4.json` delta chunk just to render one person and a handful of Connections.

## Decision

**Detail Level** remains in the **Top Bar** with its four presets (`Legendary`, `Mainstream`, `Specialized`, `Deep Cut`), but governs only baseline timeline density:

- **Search**, **Connections**, and **Entity Links** never show **Detail Level** badges and never change the active **Detail Level**.
- Opening any entity temporarily surfaces both the **Selection**’s **Mark** and its **Profile** **Connections**’ **Marks** on the timeline even when they fall below the active **Detail Level**. Surfaced **Marks** are tied to the active **Selection**, disappear when the panel closes or another entity is selected, render as ordinary **Marks** (the **Selection** keeps its ink selection halo), and still obey explicit Occupation, Region, and Conflicts & Milestones filters.
- Each shipped `profiles/<locale>/<slug>.json` embeds the subject’s own timeline record and mark-only data for its **Connections** (`id`, `fameScore`, `row`, `regionTags`, dates, and `occupationDomain` / `category` — omitting `tagline`, `description`, `image`, and `wikipediaUrl`), alongside a small `profile-slugs` manifest (`profile-slugs.json` / `profile-slugs.ru.json`) bundled with `web`. Cold **Entity Links** and **Search** picks to Profiled entities fetch only that Profile JSON without 404-probing or downloading `detail3`/`detail4`, and surface their **Connections**’ marks immediately. Opening a non-Profile Level 3/4 entity (via **Search**, **Entity Link**, or clicking a non-Profile **Connection**) fetches the needed delta chunk on demand without changing the active **Detail Level**.

## Considered Options

- **Drop Detail Level from the UI altogether**: Rejected; visitors browsing a dense era or a filtered **Region** / **Occupation Domain** still benefit from an explicit density control in the **Top Bar**.
- **Per-entity static JSON files for all ~4,600 entities**: Rejected; emitting ~9,200 files across two locales adds GitHub Pages deploy overhead when enriching the 134 existing **Profile** JSONs already eliminates the delta-chunk fetch on the **Landing Page** and every **Profile** hop.
- **Keep fetching `detail3`/`detail4` for all off-level opens**: Rejected; opening Mary Shelley from the **Landing Page** would still download ~3.4 MB uncompressed just to draw two marks.

## Consequences

- `SearchBar` and `ProfileView` remove all **Detail Level** badges and level-pip indicators; `ProfileConnection` drops its `detailLevel` field.
- `docs/adr/0010-deep-cut-includes-curated-people.md`’s curated Deep Cut inclusion still holds, except opening Mary Shelley’s **Entity Link** no longer raises **Detail Level**.
- `packages/web/docs/adr/0018-profiles-are-fetched-at-runtime-as-static-json.md`’s rule against probing still holds via the bundled `profile-slugs` manifest.
