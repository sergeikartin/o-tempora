import { randomBytes } from 'node:crypto';
import {
  mkdir,
  readdir,
  readFile,
  rename,
  unlink,
  writeFile,
} from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PROFILE_LANES, type ProfileLane } from '@o-tempora/shared-types';
import {
  formatZodIssues,
  type ProfileLocale,
  type StoredProfile,
  StoredProfileSchema,
} from './schemas.ts';

export const PACKAGE_DIR = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  '..',
  '..',
);

export const RAW_PROFILES_DIR = path.join(
  PACKAGE_DIR,
  'data',
  'raw',
  'profiles',
);

export const PROMPTS_DIR = path.join(PACKAGE_DIR, 'prompts');

// Gitignored working directory at the root of packages/data-pipeline.
export const WORK_DIR = path.join(PACKAGE_DIR, '.work');
export const SOURCES_DIR = path.join(WORK_DIR, 'sources');

export const SUBJECTS_CACHE_FILENAME = 'profile-subjects.cache.json';
export const SUBJECTS_CACHE_PATH = path.join(
  PACKAGE_DIR,
  'data',
  'output',
  SUBJECTS_CACHE_FILENAME,
);

export function workQidDir(qid: string, workDir = WORK_DIR): string {
  return path.join(workDir, qid);
}

export function workFile(
  qid: string,
  fileName: string,
  workDir = WORK_DIR,
): string {
  return path.join(workQidDir(qid, workDir), fileName);
}

export interface CommittedProfileRecord {
  filePath: string;
  fileName: string;
  lane: ProfileLane;
  profile: StoredProfile;
}

export function committedProfilePath(
  lane: ProfileLane,
  qid: string,
  slug: string,
  locale: ProfileLocale,
  rawProfilesDir = RAW_PROFILES_DIR,
): string {
  return path.join(rawProfilesDir, lane, `${qid}-${slug}.${locale}.json`);
}

async function readCommittedProfileFile(
  lane: ProfileLane,
  laneDir: string,
  fileName: string,
): Promise<CommittedProfileRecord> {
  const filePath = path.join(laneDir, fileName);
  const raw: unknown = JSON.parse(await readFile(filePath, 'utf8'));
  const parsed = StoredProfileSchema.safeParse(raw);
  if (!parsed.success) {
    throw new Error(
      `${lane}/${fileName}: ${formatZodIssues(parsed.error).join('; ')}`,
    );
  }
  return {
    filePath,
    fileName: `${lane}/${fileName}`,
    lane,
    profile: parsed.data,
  };
}

export async function readCommittedProfiles(
  rawProfilesDir = RAW_PROFILES_DIR,
): Promise<CommittedProfileRecord[]> {
  const records: CommittedProfileRecord[] = [];
  for (const lane of PROFILE_LANES) {
    const laneDir = path.join(rawProfilesDir, lane);
    let fileNames: string[];
    try {
      fileNames = await readdir(laneDir);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') continue;
      throw error;
    }
    for (const fileName of fileNames.sort()) {
      if (!fileName.endsWith('.en.json') && !fileName.endsWith('.ru.json'))
        continue;
      records.push(await readCommittedProfileFile(lane, laneDir, fileName));
    }
  }
  return records;
}

export async function findCommittedProfile(
  qid: string,
  locale: ProfileLocale,
  rawProfilesDir = RAW_PROFILES_DIR,
): Promise<CommittedProfileRecord | undefined> {
  const prefix = `${qid}-`;
  const suffix = `.${locale}.json`;
  for (const lane of PROFILE_LANES) {
    const laneDir = path.join(rawProfilesDir, lane);
    let fileNames: string[];
    try {
      fileNames = await readdir(laneDir);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') continue;
      throw error;
    }
    for (const fileName of fileNames.sort()) {
      if (!fileName.startsWith(prefix) || !fileName.endsWith(suffix)) continue;
      const record = await readCommittedProfileFile(lane, laneDir, fileName);
      if (
        record.profile.meta.qid === qid &&
        record.profile.meta.locale === locale
      ) {
        return record;
      }
    }
  }
  return undefined;
}

export async function writeJsonFile(
  filePath: string,
  value: unknown,
): Promise<void> {
  const dir = path.dirname(filePath);
  await mkdir(dir, { recursive: true });
  const tmpPath = `${filePath}.${process.pid}.${randomBytes(4).toString('hex')}.tmp`;
  try {
    await writeFile(tmpPath, `${JSON.stringify(value, null, 2)}\n`, 'utf8');
    await rename(tmpPath, filePath);
  } catch (error) {
    await unlink(tmpPath).catch(() => {});
    throw error;
  }
}

export async function readJsonIfExists(
  filePath: string,
): Promise<unknown | undefined> {
  try {
    return JSON.parse(await readFile(filePath, 'utf8'));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return undefined;
    throw error;
  }
}
