import { readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import {
  DETAIL_LEVEL_FAME_SCORE_FLOORS,
  EVENT_CATEGORY_GROUPS,
  type EventCategoryGroup,
  type HistoricalEvent,
  type Person,
  type ProfileLane,
} from '@o-tempora/shared-types';
import { EVENT_CATEGORY_TO_GROUP } from '../curated-categories.ts';
import {
  type DateSpan,
  PACKAGE_DIR,
  type ProfileSubject,
  type ProfileSubjectRu,
  SUBJECT_TYPE,
  SUBJECTS_CACHE_PATH,
  writeFileAtomicSync,
} from '../profile-model/index.ts';
import {
  type BuiltEntity,
  buildEvents,
  buildPeople,
  capitalizeInitial,
  type DropReport,
  detailLevelOf,
} from './build-entities.ts';
import {
  RAW_DIR,
  type TaggedEvent,
  type TaggedPerson,
  transformEvents,
  transformPeople,
} from './index.ts';
import { assertNoReservedSlugs, assignSlugs } from './slugs.ts';

interface ProfileSource {
  qid: string;
  dateSpan?: DateSpan;
  wikipediaUrl?: string;
  tagline?: string;
  categoryGroup?: EventCategoryGroup;
  ru?: ProfileSubjectRu;
}

function russianMetadata(
  name: string | undefined,
  { taglineRu, descriptionRu }: TaggedPerson | TaggedEvent,
): ProfileSubjectRu | undefined {
  const normalizedName = name ? capitalizeInitial(name) : undefined;
  if (!normalizedName && !taglineRu && !descriptionRu) return;
  return {
    ...(normalizedName ? { name: normalizedName } : {}),
    ...(taglineRu ? { tagline: taglineRu } : {}),
    ...(descriptionRu ? { description: descriptionRu } : {}),
  };
}

function indexEventSources(
  rows: readonly TaggedEvent[],
): Map<string, ProfileSource> {
  return new Map<string, ProfileSource>(
    rows.map((row) => [
      row.id,
      {
        qid: row.id,
        wikipediaUrl: row.article,
        tagline: row.tagline,
        categoryGroup: EVENT_CATEGORY_TO_GROUP[row.category],
        ru: russianMetadata(row.labelRu, row),
        dateSpan:
          row.year === undefined
            ? undefined
            : {
                startYear: row.year,
                ...(row.endYear === undefined ? {} : { endYear: row.endYear }),
                ...(row.approximateDate ? { approximate: true } : {}),
                ...(row.endApproximateDate ? { endApproximate: true } : {}),
              },
      },
    ]),
  );
}

function indexProfileSources(
  people: readonly TaggedPerson[],
  events: readonly TaggedEvent[],
): Record<ProfileLane, ReadonlyMap<string, ProfileSource>> {
  return {
    people: new Map(
      people.map((row) => [
        row.id,
        {
          qid: row.wdId,
          wikipediaUrl: row.wikipediaUrl,
          tagline: row.tagline,
          ru: russianMetadata(row.nameRu, row),
          dateSpan:
            row.birthyear === undefined
              ? undefined
              : {
                  startYear: row.birthyear,
                  ...(row.deathyear === undefined
                    ? {}
                    : { endYear: row.deathyear }),
                  ongoing: row.alive,
                },
        },
      ]),
    ),
    events: indexEventSources(events),
  };
}

function withSlugs<T extends { id: string }>(
  entries: T[],
  slugOf: ReadonlyMap<string, string>,
): (T & { slug: string })[] {
  return entries.map((entry) => ({
    ...entry,
    slug: slugOf.get(entry.id) ?? entry.id,
  }));
}

export interface AssembledEntities {
  people: BuiltEntity<Person>[];
  peopleRu: BuiltEntity<Person>[];
  events: BuiltEntity<HistoricalEvent>[];
  eventsRu: BuiltEntity<HistoricalEvent>[];
  reports: {
    people: DropReport;
    peopleRu: DropReport;
    events: DropReport;
    eventsRu: DropReport;
  };
  subjects: ProfileSubject[];
}

// Single authoritative entity assembly pass: transforms raw snapshots, builds
// both locales from the same rows, assigns cross-lane Slugs once, and projects
// the canonical ProfileSubject list shared by Output and Profiles CLI.
export function assembleEntities({
  rawDir = RAW_DIR,
}: {
  rawDir?: string;
} = {}): AssembledEntities {
  const peopleRows = transformPeople(rawDir);
  const { people: peopleEn, report: peopleReport } = buildPeople(
    peopleRows,
    'en',
  );
  const { people: peopleRuBuilt, report: peopleRuReport } = buildPeople(
    peopleRows,
    'ru',
  );

  const eventRows = transformEvents(rawDir);
  const { events: eventsEn, report: eventsReport } = buildEvents(
    eventRows,
    'en',
  );
  const { events: eventsRuBuilt, report: eventsRuReport } = buildEvents(
    eventRows,
    'ru',
  );

  const slugOf = assignSlugs([...peopleEn, ...eventsEn]);
  assertNoReservedSlugs(slugOf);

  const people = withSlugs(peopleEn, slugOf);
  const peopleRu = withSlugs(peopleRuBuilt, slugOf);
  const events = withSlugs(eventsEn, slugOf);
  const eventsRu = withSlugs(eventsRuBuilt, slugOf);

  const sources = indexProfileSources(peopleRows, eventRows);
  const entriesByLane: Record<
    ProfileLane,
    readonly { id: string; slug: string; name: string; fameScore: number }[]
  > = { people, events };

  const subjects = (['people', 'events'] as const).flatMap((lane) =>
    entriesByLane[lane].flatMap(
      ({ id, slug, name, fameScore }): ProfileSubject[] => {
        const source = sources[lane].get(id);
        if (!source?.dateSpan || !source.wikipediaUrl) return [];
        const { qid, dateSpan, wikipediaUrl, tagline, categoryGroup, ru } =
          source;
        return [
          {
            qid,
            lane,
            slug,
            name,
            ...(tagline ? { tagline } : {}),
            ...(categoryGroup ? { categoryGroup } : {}),
            dateSpan,
            wikipediaUrl,
            fameScore,
            detailLevel: detailLevelOf(
              fameScore,
              DETAIL_LEVEL_FAME_SCORE_FLOORS[lane],
            ),
            ...(ru ? { ru } : {}),
          },
        ];
      },
    ),
  );

  return {
    people,
    peopleRu,
    events,
    eventsRu,
    reports: {
      people: peopleReport,
      peopleRu: peopleRuReport,
      events: eventsReport,
      eventsRu: eventsRuReport,
    },
    subjects,
  };
}

export type InputStats = Record<string, { size: number; mtimeMs: number }>;

export interface SubjectsCacheOptions {
  cachePath?: string;
  rawDir?: string;
  statInputs?: () => InputStats;
}

const CACHE_VERSION = 5;

export function statSubjectInputs(rawDir = RAW_DIR): InputStats {
  const rawFiles = [
    'people-pantheon.raw.csv',
    'people-taglines.raw.json',
    'events-curated-enriched.raw.json',
    'events-pageviews.raw.json',
    ...['people', 'events'].flatMap((lane) => [
      `${lane}-image-attribution.raw.json`,
      `${lane}-wikipedia-extracts.raw.json`,
      `${lane}-wikipedia-extracts.ru.raw.json`,
    ]),
  ];
  const stats: InputStats = {};
  for (const file of rawFiles) {
    const { size, mtimeMs } = statSync(path.join(rawDir, file));
    stats[`data/raw/${file}`] = { size, mtimeMs };
  }
  const correctionsRel = 'src/transform/person-date-corrections.ts';
  const correctionsStat = statSync(path.join(PACKAGE_DIR, correctionsRel));
  stats[correctionsRel] = {
    size: correctionsStat.size,
    mtimeMs: correctionsStat.mtimeMs,
  };
  return stats;
}

function sameInputs(
  saved: InputStats | undefined,
  current: InputStats,
): boolean {
  return (
    !!saved &&
    Object.keys(saved).length === Object.keys(current).length &&
    Object.entries(current).every(
      ([file, stat]) =>
        saved[file]?.size === stat.size &&
        saved[file]?.mtimeMs === stat.mtimeMs,
    )
  );
}

export function writeSubjectsCache(
  subjects: ProfileSubject[],
  {
    cachePath = SUBJECTS_CACHE_PATH,
    rawDir = RAW_DIR,
    statInputs = () => statSubjectInputs(rawDir),
  }: SubjectsCacheOptions = {},
  inputsBeforeBuild?: InputStats,
): void {
  try {
    const inputs = statInputs();
    if (inputsBeforeBuild && !sameInputs(inputsBeforeBuild, inputs)) return;
    writeFileAtomicSync(
      cachePath,
      JSON.stringify({ schema_version: CACHE_VERSION, inputs, subjects }),
    );
  } catch {
    // Cache writes are best-effort.
  }
}

function isCachedSubject(subject: ProfileSubject | null): boolean {
  return (
    !!subject &&
    typeof subject.qid === 'string' &&
    typeof subject.slug === 'string' &&
    Object.hasOwn(SUBJECT_TYPE, subject.lane) &&
    typeof subject.name === 'string' &&
    typeof subject.wikipediaUrl === 'string' &&
    typeof subject.fameScore === 'number' &&
    (subject.categoryGroup === undefined ||
      (EVENT_CATEGORY_GROUPS as readonly string[]).includes(
        subject.categoryGroup,
      )) &&
    (subject.detailLevel === 1 ||
      subject.detailLevel === 2 ||
      subject.detailLevel === 3 ||
      subject.detailLevel === 4) &&
    Number.isFinite(subject.dateSpan?.startYear) &&
    (subject.dateSpan.endYear === undefined ||
      Number.isFinite(subject.dateSpan.endYear))
  );
}

export function loadSubjects({
  cachePath = SUBJECTS_CACHE_PATH,
  rawDir = RAW_DIR,
  bypassCache = false,
  compute = () => assembleEntities({ rawDir }).subjects,
  readOnly = false,
  statInputs = () => statSubjectInputs(rawDir),
}: SubjectsCacheOptions & {
  bypassCache?: boolean;
  readOnly?: boolean;
  compute?: () => ProfileSubject[];
} = {}): ProfileSubject[] {
  if (bypassCache) return compute();
  let inputs: InputStats | undefined;
  try {
    inputs = statInputs();
    const cache = JSON.parse(readFileSync(cachePath, 'utf8'));
    if (
      cache?.schema_version === CACHE_VERSION &&
      sameInputs(cache.inputs, inputs) &&
      Array.isArray(cache.subjects) &&
      cache.subjects.every(isCachedSubject)
    )
      return cache.subjects;
  } catch {
    // Missing or stale cache rebuilds below.
  }
  const subjects = compute();
  if (inputs && !readOnly)
    writeSubjectsCache(subjects, { cachePath, rawDir, statInputs }, inputs);
  return subjects;
}
