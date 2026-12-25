import { mkdir, readdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  DETAIL_LEVEL_FAME_SCORE_FLOORS,
  type DetailBucket,
  type MarkDataset,
} from '@o-tempora/shared-types';
import { BUILT_DATA_DIR } from '../data-dir.ts';
import {
  PACKAGE_DIR,
  RAW_PROFILES_DIR,
  readCommittedProfiles,
  SUBJECTS_CACHE_PATH,
} from '../profile-model/index.ts';
import {
  assembleEntities,
  statSubjectInputs,
  writeSubjectsCache,
} from '../transform/assemble.ts';
import type { DropReport } from '../transform/build-entities.ts';
import { RAW_DIR } from '../transform/index.ts';
import {
  computeInputsHash,
  isBuildFresh,
  writeBuildStamp,
} from './freshness.ts';
import {
  enrichProfilesWithDetails,
  formatProfilesByDetailLevel,
  shipProfiles,
  verifyBuiltProfiles,
  withProfileFlags,
  writeProfiles,
} from './profiles.ts';
import {
  assignConflictsMilestonesRows,
  assignPersonRows,
} from './row-assignment.ts';
import {
  buildDetailBuckets,
  splitCoreAndExtended,
  stripDetailFields,
} from './write-datasets.ts';

// The pipeline owns its gitignored build output at dist/data/, exposed to
// consumers via package.json exports.
const DEFAULT_STAMP_PATH = path.join(PACKAGE_DIR, 'dist', '.build-stamp.json');
const DEFAULT_FRESHNESS_INPUTS = [
  path.join(PACKAGE_DIR, 'data', 'raw'),
  path.join(PACKAGE_DIR, 'src'),
  path.join(PACKAGE_DIR, '..', 'shared-types', 'src', 'index.ts'),
] as const;

export interface BuildDatasetOptions {
  rawDir?: string;
  rawProfilesDir?: string;
  outputDir?: string;
  stampPath?: string;
  subjectsCachePath?: string;
  freshnessInputs?: readonly string[];
  freshnessBaseDir?: string;
  ifStale?: boolean;
  log?: (message: string) => void;
  warn?: (message: string) => void;
}

export interface BuildDatasetResult {
  skipped: boolean;
  counts?: {
    people: number;
    conflicts: number;
    milestones: number;
    profilesEn: number;
    profilesRu: number;
  };
}

function logReport(
  log: (message: string) => void,
  label: string,
  kept: number,
  report: DropReport,
): void {
  log(`${label}: kept ${kept}, dropped ${report.dropped}`);
  for (const [reason, count] of Object.entries(report.reasons)) {
    log(`    ${reason}: ${count}`);
  }
}

async function writeDataset(
  outputDir: string,
  fileName: string,
  data: unknown,
): Promise<void> {
  await mkdir(outputDir, { recursive: true });
  await writeFile(
    path.join(outputDir, fileName),
    JSON.stringify(data, null, 2),
  );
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

// Assign rows before splitting tiers so loading extended marks cannot move existing marks.
function withRows<T extends { id: string }>(
  entries: T[],
  rowOf: ReadonlyMap<string, number>,
): (T & { row: number })[] {
  return entries.map((entry) => ({ ...entry, row: rowOf.get(entry.id) ?? 0 }));
}

async function writeMarkDatasets(
  outputDir: string,
  suffix: '' | '.ru',
  datasets: MarkDataset,
  log: (message: string) => void,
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
  await writeDataset(outputDir, `marks.core${suffix}.json`, core);
  await writeDataset(outputDir, `marks.extended${suffix}.json`, extended);
  log(
    `  -> marks.core${suffix}.json: ${core.people.length}p/${core.conflicts.length}c/${core.milestones.length}m, ` +
      `marks.extended${suffix}.json: ${extended.people.length}p/${extended.conflicts.length}c/${extended.milestones.length}m`,
  );
}

export async function buildDataset({
  rawDir = RAW_DIR,
  rawProfilesDir = RAW_PROFILES_DIR,
  outputDir = BUILT_DATA_DIR,
  stampPath = DEFAULT_STAMP_PATH,
  subjectsCachePath = SUBJECTS_CACHE_PATH,
  freshnessInputs,
  freshnessBaseDir,
  ifStale = false,
  log = console.log,
  warn = console.warn,
}: BuildDatasetOptions = {}): Promise<BuildDatasetResult> {
  const resolvedFreshnessInputs =
    freshnessInputs ??
    (rawDir === RAW_DIR && rawProfilesDir === RAW_PROFILES_DIR
      ? DEFAULT_FRESHNESS_INPUTS
      : [rawDir, rawProfilesDir]);
  const resolvedFreshnessBaseDir =
    freshnessBaseDir ??
    (rawDir === RAW_DIR && rawProfilesDir === RAW_PROFILES_DIR
      ? path.join(PACKAGE_DIR, '..')
      : path.dirname(rawDir));

  const inputsHash = await computeInputsHash(
    resolvedFreshnessInputs,
    resolvedFreshnessBaseDir,
  );
  if (ifStale && (await isBuildFresh(outputDir, stampPath, inputsHash))) {
    return { skipped: true };
  }

  const subjectInputs = statSubjectInputs(rawDir);
  const {
    people,
    peopleRu,
    conflicts,
    conflictsRu,
    milestones,
    milestonesRu,
    reports,
    subjects,
  } = assembleEntities({ rawDir });

  logReport(log, 'people (en)', people.length, reports.people);
  logReport(log, 'people (ru)', peopleRu.length, reports.peopleRu);
  logReport(log, 'conflicts (en)', conflicts.length, reports.conflicts);
  logReport(log, 'conflicts (ru)', conflictsRu.length, reports.conflictsRu);
  logReport(log, 'milestones (en)', milestones.length, reports.milestones);
  logReport(log, 'milestones (ru)', milestonesRu.length, reports.milestonesRu);

  writeSubjectsCache(
    subjects,
    { cachePath: subjectsCachePath, rawDir },
    subjectInputs,
  );

  const committedProfiles = await readCommittedProfiles(rawProfilesDir);
  const profiles = shipProfiles(committedProfiles, subjects, 'en', { warn });
  const profilesRu = shipProfiles(committedProfiles, subjects, 'ru', { warn });

  const peopleFlagged = withProfileFlags(people, profiles);
  const peopleRuFlagged = withProfileFlags(peopleRu, profilesRu);
  const personRowOf = assignPersonRows(peopleFlagged, peopleRuFlagged);
  const peopleWithRows = withRows(peopleFlagged, personRowOf);
  const peopleRuWithRows = withRows(peopleRuFlagged, personRowOf);

  // Conflicts and Milestones share the same row space. Reserve room for the widest
  // label across locales so row identities can stay shared.
  const conflictsFlagged = withProfileFlags(conflicts, profiles);
  const conflictsRuFlagged = withProfileFlags(conflictsRu, profilesRu);
  const milestonesFlagged = withProfileFlags(milestones, profiles);
  const milestonesRuFlagged = withProfileFlags(milestonesRu, profilesRu);
  const eventsRowOf = assignConflictsMilestonesRows(
    conflictsFlagged,
    milestonesFlagged,
    conflictsRuFlagged,
    milestonesRuFlagged,
  );
  const conflictsWithRows = withRows(conflictsFlagged, eventsRowOf);
  const conflictsRuWithRows = withRows(conflictsRuFlagged, eventsRowOf);
  const milestonesWithRows = withRows(milestonesFlagged, eventsRowOf);
  const milestonesRuWithRows = withRows(milestonesRuFlagged, eventsRowOf);

  await cleanStaleTopLevelDatasets(outputDir);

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
  await writeProfiles(outputDir, enrichedProfiles, enrichedProfilesRu);
  log(
    `profiles: shipped ${enrichedProfiles.size} en, ${enrichedProfilesRu.size} ru`,
  );
  for (const line of formatProfilesByDetailLevel(
    subjects,
    enrichedProfiles,
    enrichedProfilesRu,
  )) {
    log(line);
  }

  await writeDetailBucketsDir(
    outputDir,
    buildDetailBuckets(allEn),
    buildDetailBuckets(allRu),
  );
  log('details: wrote 16 buckets per locale (en + ru)');

  await writeMarkDatasets(
    outputDir,
    '',
    {
      people: peopleWithRows.map(stripDetailFields),
      conflicts: conflictsWithRows.map(stripDetailFields),
      milestones: milestonesWithRows.map(stripDetailFields),
    },
    log,
  );
  await writeMarkDatasets(
    outputDir,
    '.ru',
    {
      people: peopleRuWithRows.map(stripDetailFields),
      conflicts: conflictsRuWithRows.map(stripDetailFields),
      milestones: milestonesRuWithRows.map(stripDetailFields),
    },
    log,
  );

  await verifyBuiltProfiles(outputDir);
  await writeBuildStamp(stampPath, inputsHash);
  log(
    `Wrote core/extended Mark datasets, Detail buckets, and Profiles (en + ru) to ${outputDir}`,
  );

  return {
    skipped: false,
    counts: {
      people: people.length,
      conflicts: conflicts.length,
      milestones: milestones.length,
      profilesEn: enrichedProfiles.size,
      profilesRu: enrichedProfilesRu.size,
    },
  };
}

if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  buildDataset({ ifStale: process.argv.includes('--if-stale') }).catch(
    (error: unknown) => {
      console.error(error);
      process.exitCode = 1;
    },
  );
}
