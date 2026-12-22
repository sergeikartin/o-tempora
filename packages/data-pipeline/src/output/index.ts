import { mkdir, readdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import {
  DETAIL_LEVEL_FAME_SCORE_FLOORS,
  type DetailBucket,
  type MarkDataset,
  type ProfileLane,
} from '@o-tempora/shared-types';
import { BUILT_DATA_DIR } from '../data-dir.ts';
import { PACKAGE_DIR, RAW_PROFILES_DIR } from '../profiles/store.ts';
import {
  buildProfileSubjects,
  formatDates,
  indexProfileSources,
  statSubjectInputs,
  writeSubjectsCache,
} from '../profiles/subjects.ts';
import {
  transformConflicts,
  transformMilestones,
  transformPeople,
} from '../transform/index.ts';
import {
  computeInputsHash,
  isBuildFresh,
  writeBuildStamp,
} from './freshness.ts';
import {
  enrichProfilesWithDetails,
  formatProfilesByDetailLevel,
  type ProfileTarget,
  readRawProfiles,
  shipProfiles,
  verifyBuiltProfiles,
  withProfileFlags,
  writeProfiles,
} from './profiles.ts';
import {
  assignConflictsMilestonesRows,
  assignPersonRows,
} from './row-assignment.ts';
import { assertNoReservedSlugs, assignSlugs } from './slugs.ts';
import {
  buildConflicts,
  buildDetailBuckets,
  buildMilestones,
  buildPeople,
  type DropReport,
  splitCoreAndExtended,
  stripDetailFields,
} from './write-datasets.ts';

// The pipeline owns its gitignored build output at dist/data/, exposed to
// consumers via package.json exports.
const DATA_DIR = BUILT_DATA_DIR;
const STAMP_PATH = path.join(PACKAGE_DIR, 'dist', '.build-stamp.json');
const FRESHNESS_INPUTS = [
  path.join(PACKAGE_DIR, 'data', 'raw'),
  path.join(PACKAGE_DIR, 'src'),
  path.join(PACKAGE_DIR, '..', 'shared-types', 'src', 'index.ts'),
] as const;

function logReport(label: string, kept: number, report: DropReport): void {
  console.log(`${label}: kept ${kept}, dropped ${report.dropped}`);
  for (const [reason, count] of Object.entries(report.reasons)) {
    console.log(`    ${reason}: ${count}`);
  }
}

async function writeDataset(fileName: string, data: unknown): Promise<void> {
  await mkdir(DATA_DIR, { recursive: true });
  await writeFile(path.join(DATA_DIR, fileName), JSON.stringify(data, null, 2));
}

async function cleanStaleTopLevelDatasets(dir: string): Promise<void> {
  let entries: string[];
  try {
    entries = await readdir(dir);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return;
    throw error;
  }
  for (const name of entries) {
    if (!name.endsWith('.json')) continue;
    await rm(path.join(dir, name), { force: true });
  }
}

async function writeDetailBucketsDir(
  outputDir: string,
  enBuckets: ReadonlyMap<string, DetailBucket>,
  ruBuckets: ReadonlyMap<string, DetailBucket>,
): Promise<void> {
  const detailsDir = path.join(outputDir, 'details');
  await rm(detailsDir, { recursive: true, force: true });
  for (const [locale, buckets] of [
    ['en', enBuckets],
    ['ru', ruBuckets],
  ] as const) {
    const localeDir = path.join(detailsDir, locale);
    await mkdir(localeDir, { recursive: true });
    for (const [bucketId, bucket] of buckets) {
      await writeFile(
        path.join(localeDir, `${bucketId}.json`),
        JSON.stringify(bucket),
      );
    }
  }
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

// Assign rows before splitting tiers so loading extended marks cannot move existing marks.
function withRows<T extends { id: string }>(
  entries: T[],
  rowOf: ReadonlyMap<string, number>,
): (T & { row: number })[] {
  return entries.map((entry) => ({ ...entry, row: rowOf.get(entry.id) ?? 0 }));
}

async function writeMarkDatasets(
  suffix: '' | '.ru',
  datasets: MarkDataset,
): Promise<void> {
  const people = splitCoreAndExtended(
    datasets.people,
    DETAIL_LEVEL_FAME_SCORE_FLOORS.people[1],
  );
  const conflicts = splitCoreAndExtended(
    datasets.conflicts,
    DETAIL_LEVEL_FAME_SCORE_FLOORS.conflicts[1],
  );
  const milestones = splitCoreAndExtended(
    datasets.milestones,
    DETAIL_LEVEL_FAME_SCORE_FLOORS.milestones[1],
  );
  const core: MarkDataset = {
    people: people.core,
    conflicts: conflicts.core,
    milestones: milestones.core,
  };
  const extended: MarkDataset = {
    people: people.extended,
    conflicts: conflicts.extended,
    milestones: milestones.extended,
  };
  await writeDataset(`marks.core${suffix}.json`, core);
  await writeDataset(`marks.extended${suffix}.json`, extended);
  console.log(
    `  -> marks.core${suffix}.json: ${core.people.length}p/${core.conflicts.length}c/${core.milestones.length}m, ` +
      `marks.extended${suffix}.json: ${extended.people.length}p/${extended.conflicts.length}c/${extended.milestones.length}m`,
  );
}

async function main(): Promise<void> {
  const ifStale = process.argv.includes('--if-stale');
  const inputsHash = await computeInputsHash(
    FRESHNESS_INPUTS,
    path.join(PACKAGE_DIR, '..'),
  );
  if (ifStale && (await isBuildFresh(DATA_DIR, STAMP_PATH, inputsHash))) {
    return;
  }

  // Every lane is built in both languages first: slugs are unique across
  // lanes, so they can only be assigned once all three are built. Both
  // language builds resolve from the same rows and decide inclusion off
  // English fields regardless of `lang` (write-datasets.ts's Lang doc
  // comment), which is what keeps the two files' entity sets identical.
  const subjectInputs = statSubjectInputs();
  const peopleRows = transformPeople();
  const { people: peopleEn, report: peopleReport } = buildPeople(
    peopleRows,
    'en',
  );
  logReport('people.json', peopleEn.length, peopleReport);
  const { people: peopleRuBuilt, report: peopleRuReport } = buildPeople(
    peopleRows,
    'ru',
  );
  logReport('people.ru.json', peopleRuBuilt.length, peopleRuReport);

  const conflictRows = transformConflicts();
  const { entries: conflictsEn, report: conflictsReport } = buildConflicts(
    conflictRows,
    'en',
  );
  logReport('conflicts.json', conflictsEn.length, conflictsReport);
  const { entries: conflictsRuBuilt, report: conflictsRuReport } =
    buildConflicts(conflictRows, 'ru');
  logReport('conflicts.ru.json', conflictsRuBuilt.length, conflictsRuReport);

  const milestoneRows = transformMilestones();
  const { milestones: milestonesEn, report: milestonesReport } =
    buildMilestones(milestoneRows, 'en');
  logReport('milestones.json', milestonesEn.length, milestonesReport);
  const { milestones: milestonesRuBuilt, report: milestonesRuReport } =
    buildMilestones(milestoneRows, 'ru');
  logReport('milestones.ru.json', milestonesRuBuilt.length, milestonesRuReport);

  const slugOf = assignSlugs([...peopleEn, ...conflictsEn, ...milestonesEn]);
  assertNoReservedSlugs(slugOf);
  const people = withSlugs(peopleEn, slugOf);
  const peopleRu = withSlugs(peopleRuBuilt, slugOf);
  const conflicts = withSlugs(conflictsEn, slugOf);
  const conflictsRu = withSlugs(conflictsRuBuilt, slugOf);
  const milestones = withSlugs(milestonesEn, slugOf);
  const milestonesRu = withSlugs(milestonesRuBuilt, slugOf);

  // The English build supplies the same Connection targets to both Locales.
  const profileSources = indexProfileSources(
    peopleRows,
    conflictRows,
    milestoneRows,
  );
  writeSubjectsCache(
    buildProfileSubjects(profileSources, {
      people: peopleEn,
      conflicts: conflictsEn,
      milestones: milestonesEn,
    }),
    {},
    subjectInputs,
  );
  function profileTargetsFor(
    lane: ProfileLane,
    entries: readonly {
      id: string;
      slug: string;
      name: string;
      fameScore: number;
    }[],
  ): ProfileTarget[] {
    return entries.map((entry) => {
      const source = profileSources[lane].get(entry.id);
      return {
        ...entry,
        qid: source?.qid ?? entry.id,
        dates: source?.dateSpan ? formatDates(source.dateSpan) : '',
        ...(source?.dateSpan ? { dateSpan: source.dateSpan } : {}),
        lane,
      };
    });
  }
  const profileTargets = [
    ...profileTargetsFor('people', people),
    ...profileTargetsFor('conflicts', conflicts),
    ...profileTargetsFor('milestones', milestones),
  ];
  const russianNames = new Map(
    [...peopleRu, ...conflictsRu, ...milestonesRu].map((entry) => [
      entry.slug,
      entry.name,
    ]),
  );
  for (const target of profileTargets)
    target.nameRu = russianNames.get(target.slug);
  const rawProfiles = await readRawProfiles(RAW_PROFILES_DIR);
  const profiles = shipProfiles(rawProfiles, profileTargets);
  const profilesRu = shipProfiles(rawProfiles, profileTargets, 'ru');

  const personRowOf = assignPersonRows(people, peopleRu);
  const peopleWithRows = withProfileFlags(
    withRows(people, personRowOf),
    profiles,
  );
  const peopleRuWithRows = withProfileFlags(
    withRows(peopleRu, personRowOf),
    profilesRu,
  );

  // Conflicts and Milestones share the same row space. Reserve room for the widest
  // label across locales so row identities can stay shared.
  const eventsRowOf = assignConflictsMilestonesRows(
    conflicts,
    milestones,
    conflictsRu,
    milestonesRu,
  );
  const conflictsWithRows = withProfileFlags(
    withRows(conflicts, eventsRowOf),
    profiles,
  );
  const conflictsRuWithRows = withProfileFlags(
    withRows(conflictsRu, eventsRowOf),
    profilesRu,
  );
  const milestonesWithRows = withProfileFlags(
    withRows(milestones, eventsRowOf),
    profiles,
  );
  const milestonesRuWithRows = withProfileFlags(
    withRows(milestonesRu, eventsRowOf),
    profilesRu,
  );

  await cleanStaleTopLevelDatasets(DATA_DIR);

  const allEn = [
    ...peopleWithRows,
    ...conflictsWithRows,
    ...milestonesWithRows,
  ];
  const allRu = [
    ...peopleRuWithRows,
    ...conflictsRuWithRows,
    ...milestonesRuWithRows,
  ];

  const enrichedProfiles = enrichProfilesWithDetails(profiles, allEn);
  const enrichedProfilesRu = enrichProfilesWithDetails(profilesRu, allRu);
  await writeProfiles(DATA_DIR, enrichedProfiles, enrichedProfilesRu);
  console.log(
    `profiles: shipped ${enrichedProfiles.size} en, ${enrichedProfilesRu.size} ru`,
  );
  for (const line of formatProfilesByDetailLevel(
    profileTargets,
    enrichedProfiles,
    enrichedProfilesRu,
  )) {
    console.log(line);
  }

  await writeDetailBucketsDir(
    DATA_DIR,
    buildDetailBuckets(allEn),
    buildDetailBuckets(allRu),
  );
  console.log('details: wrote 16 buckets per locale (en + ru)');

  await writeMarkDatasets('', {
    people: peopleWithRows.map(stripDetailFields),
    conflicts: conflictsWithRows.map(stripDetailFields),
    milestones: milestonesWithRows.map(stripDetailFields),
  });
  await writeMarkDatasets('.ru', {
    people: peopleRuWithRows.map(stripDetailFields),
    conflicts: conflictsRuWithRows.map(stripDetailFields),
    milestones: milestonesRuWithRows.map(stripDetailFields),
  });

  await verifyBuiltProfiles(DATA_DIR);
  await writeBuildStamp(STAMP_PATH, inputsHash);
  console.log(
    `Wrote core/extended Mark datasets, Detail buckets, and Profiles (en + ru) to ${DATA_DIR}`,
  );
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
