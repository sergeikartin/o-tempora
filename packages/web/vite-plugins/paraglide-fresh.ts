import { existsSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';

const SENTINEL_FILES = [
  'runtime.js',
  'runtime.d.ts',
  'messages.js',
  'messages.d.ts',
];

function maxMtimeMs(paths: string[]): number {
  let max = 0;
  for (const file of paths) {
    if (!existsSync(file)) continue;
    const mtime = statSync(file).mtimeMs;
    if (mtime > max) max = mtime;
  }
  return max;
}

function minMtimeMs(paths: string[]): number {
  let min = Number.POSITIVE_INFINITY;
  for (const file of paths) {
    if (!existsSync(file)) return 0;
    const mtime = statSync(file).mtimeMs;
    if (mtime < min) min = mtime;
  }
  return min === Number.POSITIVE_INFINITY ? 0 : min;
}

export function isParaglideFresh(root: string): boolean {
  const messagesDir = path.join(root, 'messages');
  const outDir = path.join(root, 'src', 'shared', 'paraglide');
  const settingsPath = path.join(root, 'project.inlang', 'settings.json');

  const inputPaths = [settingsPath];
  if (existsSync(messagesDir)) {
    for (const entry of readdirSync(messagesDir)) {
      if (entry.endsWith('.json')) {
        inputPaths.push(path.join(messagesDir, entry));
      }
    }
  }

  const outputPaths = SENTINEL_FILES.map((file) => path.join(outDir, file));
  const oldestOutput = minMtimeMs(outputPaths);
  if (oldestOutput === 0) return false;
  return oldestOutput >= maxMtimeMs(inputPaths);
}
