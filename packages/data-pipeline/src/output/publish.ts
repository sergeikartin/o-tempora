import { copyFile, mkdir, readdir, rm } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SUBJECTS_CACHE_FILENAME } from '../profiles/paths.ts';

import { verifyBuiltProfiles } from './profiles.ts';

const SOURCE_DIR = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  '..',
  '..',
  'data',
  'output',
);
const DEST_DIR = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  '..',
  '..',
  '..',
  'shared-types',
  'src',
  'data',
);

// Copies `sourceDir` into `destDir`, returning the published paths relative to
// `destDir`. Subdirectories (`profiles/`, `details/`) and top-level `.json`
// files replace their counterparts wholesale so retired datasets do not linger.
export async function publishFiles(
  sourceDir: string,
  destDir: string,
): Promise<string[]> {
  const entries = await readdir(sourceDir, { withFileTypes: true });
  await mkdir(destDir, { recursive: true });

  const sourceNames = new Set(entries.map((entry) => entry.name));
  const existingDest = await readdir(destDir, { withFileTypes: true });
  for (const existing of existingDest) {
    if (
      !existing.isDirectory() &&
      existing.name.endsWith('.json') &&
      !sourceNames.has(existing.name)
    ) {
      await rm(path.join(destDir, existing.name), { force: true });
    }
  }

  const published: string[] = [];
  for (const entry of entries) {
    if (
      entry.name === SUBJECTS_CACHE_FILENAME ||
      (entry.name.startsWith(`${SUBJECTS_CACHE_FILENAME}.`) &&
        entry.name.endsWith('.tmp'))
    )
      continue;
    const source = path.join(sourceDir, entry.name);
    const dest = path.join(destDir, entry.name);
    if (entry.isDirectory()) {
      await rm(dest, { recursive: true, force: true });
      const nested = await publishFiles(source, dest);
      published.push(
        ...nested.map((nestedPath) => path.posix.join(entry.name, nestedPath)),
      );
    } else {
      await copyFile(source, dest);
      published.push(entry.name);
    }
  }

  return published;
}

export async function publishBuiltData(
  sourceDir: string,
  destDir: string,
): Promise<string[]> {
  await verifyBuiltProfiles(sourceDir);
  const fileNames = await publishFiles(sourceDir, destDir);
  await verifyBuiltProfiles(destDir);
  return fileNames;
}

function countByLocale(
  fileNames: readonly string[],
  prefix: string,
): { en: number; ru: number; other: number } {
  let en = 0;
  let ru = 0;
  let other = 0;
  for (const name of fileNames) {
    if (!name.startsWith(prefix)) continue;
    const rest = name.slice(prefix.length);
    if (rest.startsWith('en/')) en += 1;
    else if (rest.startsWith('ru/')) ru += 1;
    else other += 1;
  }
  return { en, ru, other };
}

export function formatPublishSummary(
  fileNames: readonly string[],
  destDir: string,
): string[] {
  const topLevel = fileNames.filter((name) => !name.includes('/')).sort();
  const details = countByLocale(fileNames, 'details/');
  const profiles = countByLocale(fileNames, 'profiles/');
  return [
    `Published ${fileNames.length} files to ${destDir}:`,
    `    datasets: ${topLevel.length}${topLevel.length > 0 ? ` (${topLevel.join(', ')})` : ''}`,
    `    details: ${details.en} en, ${details.ru} ru${details.other > 0 ? `, ${details.other} other` : ''}`,
    `    profiles: ${profiles.en} en, ${profiles.ru} ru${profiles.other > 0 ? `, ${profiles.other} other` : ''}`,
  ];
}

async function main(): Promise<void> {
  const fileNames = await publishBuiltData(SOURCE_DIR, DEST_DIR);
  for (const line of formatPublishSummary(fileNames, DEST_DIR)) {
    console.log(line);
  }
}

if (fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  });
}
