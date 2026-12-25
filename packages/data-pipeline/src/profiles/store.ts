import path from 'node:path';
import { PACKAGE_DIR } from '../profile-model/index.ts';

export const PROMPTS_DIR = path.join(PACKAGE_DIR, 'prompts');

// Gitignored working directory at the root of packages/data-pipeline.
export const WORK_DIR = path.join(PACKAGE_DIR, '.work');
export const SOURCES_DIR = path.join(WORK_DIR, 'sources');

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
