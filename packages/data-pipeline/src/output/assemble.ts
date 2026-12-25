import { randomUUID } from 'node:crypto';
import {
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import path from 'node:path';
import {
  type ConflictEntry,
  DETAIL_LEVEL_FAME_SCORE_FLOORS,
  type Milestone,
  type Person,
  type ProfileLane,
} from '@o-tempora/shared-types';
import {
  type DateSpan,
  PACKAGE_DIR,
  type ProfileSubject,
  type ProfileSubjectRu,
  SUBJECT_TYPE,
  SUBJECTS_CACHE_PATH,
} from '../profile-model/index.ts';
import {
  RAW_DIR,
  type TaggedConflict,
  type TaggedMilestone,
  type TaggedPerson,
  transformConflicts,
  transformMilestones,
  transformPeople,
} from '../transform/index.ts';
import { assertNoReservedSlugs, assignSlugs } from './slugs.ts';
import {
  type BuiltEntity,
  buildConflicts,
  buildMilestones,
  buildPeople,
  capitalizeInitial,
  type DropReport,
  detailLevelOf,
} from './write-datasets.ts';

interface ProfileSource {
  qid: string;
  dateSpan?: DateSpan;
  wikipediaUrl?: string;
  tagline?: string;
  ru?: ProfileSubjectRu;
}

function russianMetadata(
  name: string | undefined,
  { taglineRu, descriptionRu }: TaggedPerson | TaggedConflict | TaggedMilestone,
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
  rows: readonly (TaggedConflict | TaggedMilestone)[],
): Map<string, ProfileSource> {
  return new Map<string, ProfileSource>(
    rows.map((row) => [
      row.id,
      {
        qid: row.id,
        wikipediaUrl: row.article,
        tagline: row.tagline,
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
  conflicts: readonly TaggedConflict[],
  milestones: readonly TaggedMilestone[],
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
    conflicts: indexEventSources(conflicts),
    milestones: indexEventSources(milestones),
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
  conflicts: BuiltEntity<ConflictEntry>[];
  conflictsRu: BuiltEntity<ConflictEntry>[];
  milestones: BuiltEntity<Milestone>[];
  milestonesRu: BuiltEntity<Milestone>[];
  reports: {
    people: DropReport;
    peopleRu: DropReport;
    conflicts: DropReport;
    conflictsRu: DropReport;
    milestones: DropReport;
    milestonesRu: DropReport;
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

  const conflictRows = transformConflicts(rawDir);
  const { entries: conflictsEn, report: conflictsReport } = buildConflicts(
    conflictRows,
    'en',
  );
  const { entries: conflictsRuBuilt, report: conflictsRuReport } =
    buildConflicts(conflictRows, 'ru');

  const milestoneRows = transformMilestones(rawDir);
  const { milestones: milestonesEn, report: milestonesReport } =
    buildMilestones(milestoneRows, 'en');
  const { milestones: milestonesRuBuilt, report: milestonesRuReport } =
    buildMilestones(milestoneRows, 'ru');

  const slugOf = assignSlugs([...peopleEn, ...conflictsEn, ...milestonesEn]);
  assertNoReservedSlugs(slugOf);

  const people = withSlugs(peopleEn, slugOf);
  const peopleRu = withSlugs(peopleRuBuilt, slugOf);
  const conflicts = withSlugs(conflictsEn, slugOf);
  const conflictsRu = withSlugs(conflictsRuBuilt, slugOf);
  const milestones = withSlugs(milestonesEn, slugOf);
  const milestonesRu = withSlugs(milestonesRuBuilt, slugOf);

  const sources = indexProfileSources(peopleRows, conflictRows, milestoneRows);
  const entriesByLane: Record<
    ProfileLane,
    readonly { id: string; slug: string; name: string; fameScore: number }[]
  > = { people, conflicts, milestones };

  const subjects = (['people', 'conflicts', 'milestones'] as const).flatMap(
    (lane) =>
      entriesByLane[lane].flatMap(
        ({ id, slug, name, fameScore }): ProfileSubject[] => {
          const source = sources[lane].get(id);
          if (!source?.dateSpan || !source.wikipediaUrl) return [];
          const { qid, dateSpan, wikipediaUrl, tagline, ru } = source;
          return [
            {
              qid,
              lane,
              slug,
              name,
              ...(tagline ? { tagline } : {}),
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
    conflicts,
    conflictsRu,
    milestones,
    milestonesRu,
    reports: {
      people: peopleReport,
      peopleRu: peopleRuReport,
      conflicts: conflictsReport,
      conflictsRu: conflictsRuReport,
      milestones: milestonesReport,
      milestonesRu: milestonesRuReport,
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

const CACHE_VERSION = 4;

export function statSubjectInputs(rawDir = RAW_DIR): InputStats {
  const rawFiles = [
    'people-pantheon.raw.csv',
    'people-taglines.raw.json',
    ...['conflicts', 'milestones'].flatMap((lane) => [
      `${lane}-curated-enriched.raw.json`,
      `${lane}-pageviews.raw.json`,
    ]),
    ...['people', 'conflicts', 'milestones'].flatMap((lane) => [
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
  const temporary = `${cachePath}.${randomUUID()}.tmp`;
  try {
    const inputs = statInputs();
    if (inputsBeforeBuild && !sameInputs(inputsBeforeBuild, inputs)) return;
    mkdirSync(path.dirname(cachePath), { recursive: true });
    writeFileSync(
      temporary,
      JSON.stringify({ schema_version: CACHE_VERSION, inputs, subjects }),
    );
    renameSync(temporary, cachePath);
  } catch {
    try {
      rmSync(temporary, { force: true });
    } catch {}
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
