import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import {
  computeInputsHash,
  isBuildFresh,
  writeBuildStamp,
} from './freshness.ts';

async function createMinimalOutputs(dataDir: string): Promise<void> {
  await mkdir(path.join(dataDir, 'details', 'en'), { recursive: true });
  await mkdir(path.join(dataDir, 'details', 'ru'), { recursive: true });
  await mkdir(path.join(dataDir, 'profiles', 'en'), { recursive: true });
  await mkdir(path.join(dataDir, 'profiles', 'ru'), { recursive: true });
  for (const file of [
    'marks.core.json',
    'marks.core.ru.json',
    'marks.extended.json',
    'marks.extended.ru.json',
  ]) {
    await writeFile(path.join(dataDir, file), '{}');
  }
}

test('isBuildFresh returns true when stamp and outputs match, and false on input changes or missing outputs', async () => {
  const tmp = await mkdtemp(path.join(os.tmpdir(), 'o-tempora-freshness-'));
  try {
    const rawDir = path.join(tmp, 'raw');
    const dataDir = path.join(tmp, 'dist', 'data');
    const stampPath = path.join(tmp, 'dist', '.build-stamp.json');

    await mkdir(rawDir, { recursive: true });
    await writeFile(path.join(rawDir, 'a.json'), '{"v":1}');

    const hash1 = await computeInputsHash([rawDir], tmp);
    assert.equal(await isBuildFresh(dataDir, stampPath, hash1), false);

    await createMinimalOutputs(dataDir);
    await writeBuildStamp(stampPath, hash1);
    assert.equal(await isBuildFresh(dataDir, stampPath, hash1), true);

    // Adding a file invalidates the hash.
    await writeFile(path.join(rawDir, 'b.json'), '{"v":2}');
    const hash2 = await computeInputsHash([rawDir], tmp);
    assert.notEqual(hash2, hash1);
    assert.equal(await isBuildFresh(dataDir, stampPath, hash2), false);

    // Deleting a file invalidates the hash.
    await writeBuildStamp(stampPath, hash2);
    assert.equal(await isBuildFresh(dataDir, stampPath, hash2), true);
    await rm(path.join(rawDir, 'b.json'));
    const hash3 = await computeInputsHash([rawDir], tmp);
    assert.notEqual(hash3, hash2);
    assert.equal(await isBuildFresh(dataDir, stampPath, hash3), false);

    // Missing required output invalidates freshness even with matching stamp.
    await writeBuildStamp(stampPath, hash3);
    await rm(path.join(dataDir, 'marks.core.json'));
    assert.equal(await isBuildFresh(dataDir, stampPath, hash3), false);
  } finally {
    await rm(tmp, { recursive: true, force: true });
  }
});
