import { createHash } from 'node:crypto';
import {
  access,
  mkdir,
  readdir,
  readFile,
  stat,
  writeFile,
} from 'node:fs/promises';
import path from 'node:path';

const STAMP_VERSION = 1;
const REQUIRED_OUTPUTS = [
  'marks.core.json',
  'marks.core.ru.json',
  'marks.extended.json',
  'marks.extended.ru.json',
  'details/en',
  'details/ru',
  'profiles/en',
  'profiles/ru',
] as const;

export interface BuildStamp {
  version: number;
  inputsHash: string;
}

async function collectEntries(
  targetPath: string,
  baseDir: string,
  out: string[],
): Promise<void> {
  const info = await stat(targetPath);
  if (info.isFile()) {
    const rel = path.relative(baseDir, targetPath).replaceAll('\\', '/');
    out.push(`${rel}:${info.size}:${Math.trunc(info.mtimeMs)}`);
    return;
  }
  if (!info.isDirectory()) return;
  const entries = await readdir(targetPath, { withFileTypes: true });
  entries.sort((a, b) => a.name.localeCompare(b.name));
  for (const entry of entries) {
    await collectEntries(path.join(targetPath, entry.name), baseDir, out);
  }
}

export async function computeInputsHash(
  inputPaths: readonly string[],
  baseDir: string,
): Promise<string> {
  const entries: string[] = [];
  for (const inputPath of inputPaths) {
    await collectEntries(inputPath, baseDir, entries);
  }
  entries.sort();
  const hash = createHash('sha256');
  for (const line of entries) {
    hash.update(line);
    hash.update('\n');
  }
  return hash.digest('hex');
}

async function outputsExist(dataDir: string): Promise<boolean> {
  for (const rel of REQUIRED_OUTPUTS) {
    try {
      await access(path.join(dataDir, rel));
    } catch {
      return false;
    }
  }
  return true;
}

export async function isBuildFresh(
  dataDir: string,
  stampPath: string,
  inputsHash: string,
): Promise<boolean> {
  if (!(await outputsExist(dataDir))) return false;
  try {
    const raw = await readFile(stampPath, 'utf8');
    const stamp = JSON.parse(raw) as Partial<BuildStamp>;
    return stamp.version === STAMP_VERSION && stamp.inputsHash === inputsHash;
  } catch {
    return false;
  }
}

export async function writeBuildStamp(
  stampPath: string,
  inputsHash: string,
): Promise<void> {
  await mkdir(path.dirname(stampPath), { recursive: true });
  const stamp: BuildStamp = { version: STAMP_VERSION, inputsHash };
  await writeFile(stampPath, `${JSON.stringify(stamp, null, 2)}\n`);
}
