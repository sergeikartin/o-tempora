import { randomUUID } from 'node:crypto';
import { mkdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import {
  mkdir,
  readdir,
  readFile,
  rename,
  rm,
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

export const SUBJECTS_CACHE_FILENAME = 'profile-subjects.cache.json';
export const SUBJECTS_CACHE_PATH = path.join(
  PACKAGE_DIR,
  'dist',
  SUBJECTS_CACHE_FILENAME,
);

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

export async function writeFileAtomic(
  filePath: string,
  content: string,
): Promise<void> {
  await mkdir(path.dirname(filePath), { recursive: true });
  const tmpPath = `${filePath}.${process.pid}.${randomUUID()}.tmp`;
  try {
    await writeFile(tmpPath, content, 'utf8');
    await rename(tmpPath, filePath);
  } catch (error) {
    await rm(tmpPath, { force: true }).catch(() => {});
    throw error;
  }
}

export function writeFileAtomicSync(filePath: string, content: string): void {
  mkdirSync(path.dirname(filePath), { recursive: true });
  const tmpPath = `${filePath}.${process.pid}.${randomUUID()}.tmp`;
  try {
    writeFileSync(tmpPath, content, 'utf8');
    renameSync(tmpPath, filePath);
  } catch (error) {
    try {
      rmSync(tmpPath, { force: true });
    } catch {}
    throw error;
  }
}

export async function writeJsonFile(
  filePath: string,
  value: unknown,
): Promise<void> {
  await writeFileAtomic(filePath, `${JSON.stringify(value, null, 2)}\n`);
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
