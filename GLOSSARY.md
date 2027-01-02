# O Tempora

An interactive timeline of world history — People and Events lanes, built as a static dataset.

## Language

**Event Category**:
A curator-assigned leaf classification for an entry in the **Events** lane (e.g., `war`, `battle`, `medicine-health`, `commerce-finance`), validated in the pipeline. Each belongs to one **Event Category Group**.
_Avoid_: Category (bare — ambiguous with **Occupation Domain**), Conflict Category, Milestone Category, Discovery Category

**Event Category Group**:
One of three groupings of **Event Category** values — Conflicts, Science & Innovation, and Society & Culture — used for the Events palette, Profile/Overview Masthead labels, and Events filter pills.
_Avoid_: Category Group (bare), Milestone Category Group, Milestone Group

**Backdrop Event**:
A multi-century polity (empire, dynasty, caliphate, shogunate, kingdom) or cultural/archaeological era marked `backdrop: true` in `events-curated.raw.json` (`isBackdrop: true` on `HistoricalEvent`). Stays searchable and renders its full historical span on its own page and when pinned via `/timeline/?e=<slug>`, but is omitted from the default Global Timeline and from auto-populated Profile/Overview **World Events** unless explicitly linked in **Connections** ([ADR 0018](docs/adr/0018-backdrop-polities-and-eras.md)).
_Avoid_: hidden event, era-only entity, polity lane

**Tagline**:
A short Wikidata description shown below an entity’s name, such as “American physicist”.
_Avoid_: Description (a different field), subtitle, blurb

**Description**:
The Wikipedia lead paragraph shown on an **Overview Page** when an entity has no **Profile** in the visitor’s **Locale**.
_Avoid_: Summary, extract, blurb (bare — ambiguous with Tagline)

**Occupation Domain**:
A Pantheon occupation grouping for People, such as Arts or Sports, used for mark colors and the Occupation filter.
_Avoid_: Category, occupation category, event category (for this specific field), Legend (the pills are a filter, not a color key)

**Region** (filter):
A UN M49 subregion used to tag and filter entities across both **Lane**s. People are tagged by birthplace and place of death, while Events are tagged by the present-day regions associated with their countries.
_Avoid_: geography filter, area filter, macro-region/sub-region

**Mark**:
One entity’s visual representation on the timeline. A rounded line represents a period and a dot represents a point in time.
_Avoid_: Lifespan (that is `Person.lifespan`'s field name, not the rendered shape), marker, item (too generic)

**Fame Score**:
A numeric measure that determines pipeline tiering (`marks.core` vs `marks.extended`), Search ranking tie-breaks, and places higher-scoring marks nearer the Year Axis. People use Pantheon HPI, and Events use a score based on Wikidata sitelinks and Wikimedia pageviews.
_Avoid_: Importance score, significance score, popularity score

**Lane**:
One of the two content divisions, People or Events. Events span three **Event Category Group**s (Conflicts, Science & Innovation, Society & Culture).
_Avoid_: track, Conflicts lane, Milestones lane, Wars & Conflicts, Events & Inventions, wars, discoveries

**Minimap**:
The overview and navigation control for the full pannable timeline. It shows **Row Depth** for People above the center line and Events below it, with a rectangle for the **Viewport Range**.
_Avoid_: Mountain Profile, density chart, sparkline (bare)

**Scrubber**:
The phone-width navigation strip with century ticks and a thumb showing the **Viewport Range**.
_Avoid_: mini-minimap, timeline bar, slider

**Top Bar**:
The strip above the Global Timeline, **Profile Page**s, and **Overview Page**s. On the Global Timeline it holds `Logo`, **Search**, the **Filters Panel** button, **Help**, and the language switch. On **Profile Page**s and **Overview Page**s it holds `Logo`, **Search**, and the language switch.
_Avoid_: header, toolbar, navbar, sidebar

**Filters Panel**:
The panel for applying Occupation, Region, and Events filters. It opens from the **Top Bar** as a popover on desktop and a bottom sheet on phones.
_Avoid_: filter drawer, sidebar, filter menu

**Row Depth**:
The number of rows needed at a given time to fit the marks without overlap, measured from the Year Axis to the outermost occupied row.
_Avoid_: lane height (the pixel consequence), row count, stack depth

**Reference Scale**:
The fixed horizontal scale (~1 century per desktop viewport) used by the Global Timeline, the **Minimap**, and the pipeline’s offline row assignment.
_Avoid_: default zoom, base scale

**Viewport Range**:
The span of years visible between the left and right edges of the timeline.
_Avoid_: current year, center year, hero year

**Focus Range**:
The localized century or century-span overview heading above the Global Timeline derived from the **Viewport Range** (e.g. `18th – 19th century`, `XVIII – XIX века`).
_Avoid_: Viewport Range (the numeric year window behind it), selection span, hero year, title

**Locale**:
The language of the current page and its dataset, English or Russian, determined by the page URL.
_Avoid_: language build, language mode, translation (bare)

**Field Fallback**:
The rule that fills a missing Russian name, **Tagline** or **Description** with the English value for that field.
_Avoid_: translation fallback, default language, English fallback (as the primary term — the mechanism is per-field and general)

**Detail Level**:
The pipeline’s four-tier fame-score thresholds (`Legendary`, `Mainstream`, `Specialized`, `Deep Cut`) used to pack permanent rows, cap the Global Timeline to `Legendary` + `Mainstream` curated **Profile**s ([ADR 0016](docs/adr/0016-cap-global-timeline-to-mainstream-profiles.md)), and split `marks.core` (Legendary + Mainstream + all profiled entities) from `marks.extended` (remaining unprofiled entities). Retired as a live Timeline UI control in [ADR 0015](docs/adr/0015-overview-pages-profiles-only-timeline-and-era-lens.md).
_Avoid_: Data Depth, Payload Tier, Fame Tier, Fame Level

**Search**:
A global case-insensitive substring search of entity names and **Tagline**s across all ~4,600 entities (`marks.core` + `marks.extended`) and both **Lane**s in the active **Locale**, independent of active Timeline filters. Curated **Profile**s rank ahead of unprofiled entries of comparable match quality and carry a subtle Profile badge; selecting a result navigates directly to its **Profile Page** (`/<slug>/`) or **Overview Page** (`/entry/?s=<slug>`).
_Avoid_: filter, lookup, autocomplete

**Landing Page**:
The introductory page at the root of each **Locale** (`/`, `/ru/`). Its header holds `Logo` and the language switch. It opens with switchable **Curiosity** cards linking to lead **Profile Page** passages, followed by global **Search**, a curated Featured Profiles grid, and a dedicated “Explore the Timeline” callout.
_Avoid_: home page (ambiguous with the language switcher), splash, intro, onboarding

**Slug**:
The readable entity identifier in a **Profile Page** URL, **Overview Page** query (`?s=<slug>`), or timeline **Entity Link** (`?e=<slug>`), such as `cnut-the-great`. It is unique across both **Lane**s and shared across **Locale**s.
_Avoid_: permalink, handle, key (bare — ambiguous with `id`)

**Entity Link**:
A timeline URL (`/timeline/?e=<slug>` or `/ru/timeline/?e=<slug>`) that activates the era-highlighting lens for any entity (profiled or unprofiled): centering the timeline on `<slug>`, drawing a shaded vertical band with two dashed boundary lines across all lanes for periods (or a crisp vertical line for single-year Events), pinning `<slug>`’s mark visible, and showing a dismissible era banner with a link back to the entity’s page.
_Avoid_: deep link, permalink, share link, shareable state

**Profile Anchor**:
An optional URL fragment (`#moment-<n>` or `#fact-<n>`) on a **Profile Page** URL that scrolls to and accents one **Key Moment** or **Interesting Fact**.
_Avoid_: Entity Link (the timeline URL), Curiosity hash (a different landing-page state)

**Curiosity**:
A documented historical connection shown on the **Landing Page** as a sentence and dated marks. Its lead mark opens the **Profile** passage that tells the story.
_Avoid_: starting point, example, demo, tour (curated narrated tours are out of scope), fun fact

**Profile**:
A curated editorial piece about one Person or Event, with an overview, **Key Moments**, **Interesting Facts** and **Connections** (plus precomputed incoming backlinks). Presented on a dedicated **Profile Page**.
_Avoid_: Description (a different field — Wikipedia's lead paragraph), bio, extract, summary, page

**Profile Page**:
The dedicated canonical reading view for any curated entity (Person or Event) at `/<slug>/` (English) or `/ru/<slug>/` (Russian). It pairs a Masthead, **Key Moments**, **Interesting Facts**, a sticky contextual timeline (`ProfileTimeline`), contemporaries and **Connections** (5-band Generational Arc for People; People Alive Then grouped by Occupation Domain for Events), filtered World Events, and a compact attribution footer.
_Avoid_: bio page, person drawer, detail view

**Overview Page**:
The auto-generated `noindex` contextual page for any unprofiled entity at `/entry/?s=<slug>` (English) or `/ru/entry/?s=<slug>` (Russian). Reuses the **Profile Page** layout (Masthead, sticky `ProfileTimeline` without Key Moments, Wikipedia lead **Description** + “Read on Wikipedia ↗”, full Contemporaries and World Events, and attribution footer). Redirects to `/<slug>/` when a curated **Profile** exists in the active **Locale**.
_Avoid_: detail panel, sidebar drawer, stub page

**Key Moment**:
A dated episode in a **Profile**, presented with a short title and paragraph.
_Avoid_: milestone (bare), highlight, chapter

**Interesting Fact**:
A documented, fascinating, memorable detail (well-known or little-known) in a **Profile** that helps visitors remember the subject. Legends carry a label.
_Avoid_: Deep Fact (previous name), fun fact, trivia (as a term for this section), Curiosity (a different thing — a Landing Page story)

**Connection**:
A reference from a **Profile** to another entity, with a one-sentence reason it matters. Shown on **Profile Page**s, linking directly to the target’s **Profile Page** (`/<slug>/`) or **Overview Page** (`/entry/?s=<slug>`).
_Avoid_: link (bare — ambiguous with **Entity Link**), relation, related, reference

**Help**:
The combined **Help & About** modal on the Global Timeline (opened from the Top Bar `?` button or the `?` shortcut) that explains how to read and navigate the timeline alongside About & data/code license attribution.
_Avoid_: tutorial, onboarding, tour, coach marks, FAQ

**Empty Lane**:
A **Lane** with no visible **Mark**s in the **Viewport Range**. Its empty state explains whether active filters limit what is shown.
_Avoid_: no results (that is **Search**'s own empty state), blank lane
