import { useMemo, useState } from 'react';
import {
  type DatasetLoader,
  defaultDatasetLoader,
  useLocaleDatasets,
} from '../../shared/api';
import {
  LANDING_HREF,
  profilePageHref,
  profilesIndexHref,
  TIMELINE_HREF,
} from '../../shared/config';
import { formatYear, formatYearRange } from '../../shared/lib/date';
import { entityColor } from '../../shared/lib/entity';
import { m } from '../../shared/paraglide/messages.js';
import { getLocale } from '../../shared/paraglide/runtime.js';
import type { Conflict, Milestone, Person } from '../../shared/types';
import { LanguageSwitch, Logo, SiteFooter } from '../../shared/ui';
import styles from './ProfilesIndexPage.module.css';

type EntryKind = 'person' | 'conflict' | 'milestone';
type FilterKind = 'all' | EntryKind;
type EraId =
  | 'antiquity'
  | 'middle-ages'
  | 'early-modern'
  | 'nineteenth'
  | 'modern';

interface DirectoryItem {
  slug: string;
  kind: EntryKind;
  name: string;
  tagline: string;
  startYear: number;
  dateLabel: string;
  color: string;
  era: EraId;
}

const ERA_ORDER: readonly EraId[] = [
  'antiquity',
  'middle-ages',
  'early-modern',
  'nineteenth',
  'modern',
];

function classifyEra(startYear: number): EraId {
  if (startYear < 500) return 'antiquity';
  if (startYear < 1500) return 'middle-ages';
  if (startYear < 1800) return 'early-modern';
  if (startYear < 1900) return 'nineteenth';
  return 'modern';
}

function eraHeading(era: EraId): string {
  switch (era) {
    case 'antiquity':
      return m.profilesEraAntiquity();
    case 'middle-ages':
      return m.profilesEraMiddleAges();
    case 'early-modern':
      return m.profilesEraEarlyModern();
    case 'nineteenth':
      return m.profilesEraNineteenth();
    case 'modern':
      return m.profilesEraModern();
  }
}

function stripTrailingYears(tagline: string): string {
  return tagline.replace(/\s*\([^)]*\d{3,4}[^)]*\)\s*$/, '').trim();
}

function formatEntryDate(
  startYear: number,
  endYear?: number,
  approxStart?: true,
  approxEnd?: true,
): string {
  if (endYear === undefined || endYear === startYear) {
    const label = formatYear(startYear);
    return approxStart ? m.circaDate({ date: label }) : label;
  }
  return formatYearRange(startYear, endYear, approxStart, approxEnd);
}

function toDirectoryItem(
  entry: Person | Conflict | Milestone,
  kind: EntryKind,
): DirectoryItem {
  let startYear: number;
  let endYear: number | undefined;
  let approxStart: true | undefined;
  let approxEnd: true | undefined;

  if ('lifespan' in entry) {
    startYear = entry.lifespan.start.year;
    endYear = entry.lifespan.end?.year;
    approxStart = entry.lifespan.start.approximate;
    approxEnd = entry.lifespan.end?.approximate;
  } else if ('period' in entry) {
    startYear = entry.period.start.year;
    endYear = entry.period.end?.year;
    approxStart = entry.period.start.approximate;
    approxEnd = entry.period.end?.approximate;
  } else {
    startYear = entry.at.year;
    approxStart = entry.at.approximate;
  }

  const timelineEntity =
    kind === 'person'
      ? { entityType: 'person' as const, entity: entry as Person }
      : kind === 'conflict'
        ? { entityType: 'conflict' as const, entity: entry as Conflict }
        : { entityType: 'milestone' as const, entity: entry as Milestone };

  return {
    slug: entry.slug,
    kind,
    name: entry.name,
    tagline: stripTrailingYears(entry.tagline),
    startYear,
    dateLabel: formatEntryDate(startYear, endYear, approxStart, approxEnd),
    color: entityColor(timelineEntity),
    era: classifyEra(startYear),
  };
}

export interface ProfilesIndexPageProps {
  datasetLoader?: DatasetLoader;
}

export function ProfilesIndexPage({
  datasetLoader = defaultDatasetLoader,
}: ProfilesIndexPageProps = {}) {
  const { datasets } = useLocaleDatasets(datasetLoader);
  const [kindFilter, setKindFilter] = useState<FilterKind>('all');
  const [query, setQuery] = useState('');

  const allItems = useMemo(() => {
    const items: DirectoryItem[] = [
      ...datasets.people
        .filter((p) => p.hasProfile)
        .map((p) => toDirectoryItem(p, 'person')),
      ...datasets.conflicts
        .filter((c) => c.hasProfile)
        .map((c) => toDirectoryItem(c, 'conflict')),
      ...datasets.milestones
        .filter((ms) => ms.hasProfile)
        .map((ms) => toDirectoryItem(ms, 'milestone')),
    ];
    items.sort(
      (a, b) => a.startYear - b.startYear || a.name.localeCompare(b.name),
    );
    return items;
  }, [datasets]);

  const counts = useMemo(() => {
    let people = 0;
    let conflicts = 0;
    let milestones = 0;
    for (const item of allItems) {
      if (item.kind === 'person') people++;
      else if (item.kind === 'conflict') conflicts++;
      else milestones++;
    }
    return { total: allItems.length, people, conflicts, milestones };
  }, [allItems]);

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allItems.filter((item) => {
      if (kindFilter !== 'all' && item.kind !== kindFilter) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.tagline.toLowerCase().includes(q)
      );
    });
  }, [allItems, kindFilter, query]);

  const groupedByEra = useMemo(() => {
    const map = new Map<EraId, DirectoryItem[]>();
    for (const era of ERA_ORDER) map.set(era, []);
    for (const item of filteredItems) {
      map.get(item.era)?.push(item);
    }
    return ERA_ORDER.map((era) => ({
      era,
      heading: eraHeading(era),
      items: map.get(era) ?? [],
    })).filter((group) => group.items.length > 0);
  }, [filteredItems]);

  const siblingHref = profilesIndexHref(getLocale() === 'ru' ? 'en' : 'ru');

  return (
    <div className={styles.page}>
      <header className={styles.topBar}>
        <div className={styles.topBarInner}>
          <a className={styles.logoLink} href={LANDING_HREF}>
            <Logo />
          </a>
          <div className={styles.topBarActions}>
            <a className={styles.navLink} href={TIMELINE_HREF}>
              {m.timelineNavLabel()}
            </a>
            <LanguageSwitch href={siblingHref} />
          </div>
        </div>
      </header>

      <main className={styles.main}>
        <header className={styles.hero}>
          <h1 className={styles.heading}>{m.profilesIndexHeading()}</h1>
          <p className={styles.subtitle}>
            {m.profilesIndexSubtitle({ count: counts.total })}
          </p>
        </header>

        <div className={styles.controls}>
          <div className={styles.filterPills}>
            {(
              [
                ['all', m.profilesIndexFilterAll({ count: counts.total })],
                [
                  'person',
                  m.profilesIndexFilterPeople({ count: counts.people }),
                ],
                [
                  'conflict',
                  m.profilesIndexFilterConflicts({ count: counts.conflicts }),
                ],
                [
                  'milestone',
                  m.profilesIndexFilterMilestones({ count: counts.milestones }),
                ],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                className={kindFilter === key ? styles.pillActive : styles.pill}
                aria-pressed={kindFilter === key}
                onClick={() => setKindFilter(key)}
              >
                {label}
              </button>
            ))}
          </div>

          <input
            type="search"
            className={styles.filterInput}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={m.profilesIndexFilterPlaceholder()}
            aria-label={m.profilesIndexFilterAriaLabel()}
          />
        </div>

        {groupedByEra.length > 1 && (
          <nav
            className={styles.eraNav}
            aria-label={m.profilesEraNavAriaLabel()}
          >
            {groupedByEra.map((group) => (
              <a
                key={group.era}
                className={styles.eraLink}
                href={`#${group.era}`}
              >
                {group.heading}
              </a>
            ))}
          </nav>
        )}

        {groupedByEra.length === 0 ? (
          <p className={styles.empty}>{m.profilesIndexEmpty()}</p>
        ) : (
          <div className={styles.sections}>
            {groupedByEra.map((group) => (
              <section
                key={group.era}
                id={group.era}
                className={styles.eraSection}
                aria-labelledby={`era-heading-${group.era}`}
              >
                <div className={styles.eraHeader}>
                  <h2
                    id={`era-heading-${group.era}`}
                    className={styles.eraHeading}
                  >
                    {group.heading}
                  </h2>
                  <span className={styles.eraCount}>{group.items.length}</span>
                </div>

                <ul className={styles.grid}>
                  {group.items.map((item) => (
                    <li key={item.slug} className={styles.cardItem}>
                      <a
                        className={styles.card}
                        href={profilePageHref(item.slug)}
                      >
                        <div className={styles.cardTop}>
                          <span
                            className={styles.dot}
                            style={{ backgroundColor: item.color }}
                            aria-hidden="true"
                          />
                          <span className={styles.cardName}>{item.name}</span>
                          <span className={styles.cardDate}>
                            {item.dateLabel}
                          </span>
                        </div>
                        {item.tagline && (
                          <p className={styles.cardTagline}>{item.tagline}</p>
                        )}
                      </a>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        )}
      </main>

      <SiteFooter />
    </div>
  );
}
