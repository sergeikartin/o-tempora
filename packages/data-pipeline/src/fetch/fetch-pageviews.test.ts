import assert from 'node:assert/strict';
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { type TestContext, test } from 'node:test';
import { fetchPageviews, trailingFourYearWindow } from './fetch-pageviews.ts';
import { createWikimediaClient } from './wikimedia-client.ts';

async function createTempRawDir(t: TestContext): Promise<string> {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'ot-pageviews-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  return dir;
}

const FIXED_WINDOW = { startYYYYMM01: '20220101', endYYYYMM01: '20251201' };

test('trailingFourYearWindow excludes the current partial year, covering the 4 most recently completed calendar years', () => {
  const window = trailingFourYearWindow(new Date(Date.UTC(2026, 7, 9)));
  assert.equal(window.startYYYYMM01, '20220101');
  assert.equal(window.endYYYYMM01, '20251201');
});

test('fetchPageviews("milestones") sums languages, prefers fameArticleUrls, skips missing languages, and writes only milestones', async (t) => {
  t.mock.method(console, 'log', () => {});
  const rawDir = await createTempRawDir(t);
  await writeFile(
    path.join(rawDir, 'milestones-curated-enriched.raw.json'),
    JSON.stringify({
      milestones: [
        {
          id: 'Q5',
          name: 'Penicillin',
          year: 1928,
          category: 'medicine-health',
          articleUrls: {
            en: 'https://en.wikipedia.org/wiki/Penicillin',
            fr: 'https://fr.wikipedia.org/wiki/P%C3%A9nicilline',
          },
          countries: [],
        },
        {
          id: 'Q6',
          name: 'Gutenberg Press',
          year: 1440,
          category: 'communication',
          articleUrls: { en: 'https://en.wikipedia.org/wiki/Gutenberg' },
          fameArticleUrls: { en: 'https://en.wikipedia.org/wiki/Printing' },
          countries: [],
        },
      ],
    }),
  );

  const requestedUrls: string[] = [];
  const client = createWikimediaClient({
    fetchImpl: (async (url: string | URL) => {
      const s = url.toString();
      requestedUrls.push(s);
      const views = s.includes('/en.wikipedia/') ? 100 : 20;
      return new Response(JSON.stringify({ items: [{ views }] }), {
        status: 200,
      });
    }) as typeof fetch,
    sleep: async () => {},
  });

  await fetchPageviews('milestones', undefined, {
    rawDir,
    client,
    window: FIXED_WINDOW,
  });

  const files = await readdir(rawDir);
  assert.deepEqual(
    files.filter((f) => f.endsWith('-pageviews.raw.json')),
    ['milestones-pageviews.raw.json'],
  );
  assert.equal(requestedUrls.length, 3);
  assert.ok(requestedUrls.some((u) => u.includes('/Printing/')));
  assert.ok(!requestedUrls.some((u) => u.includes('/Gutenberg/')));
  assert.deepEqual(
    JSON.parse(
      await readFile(
        path.join(rawDir, 'milestones-pageviews.raw.json'),
        'utf8',
      ),
    ),
    { Q5: 120, Q6: 100 },
  );
});

test('fetchPageviews treats a failed individual call as 0 without aborting the batch', async (t) => {
  t.mock.method(console, 'log', () => {});
  t.mock.method(console, 'warn', () => {});
  const rawDir = await createTempRawDir(t);
  await writeFile(
    path.join(rawDir, 'conflicts-curated-enriched.raw.json'),
    JSON.stringify({
      conflicts: [
        {
          id: 'Q1',
          name: 'Test War',
          category: 'war',
          articleUrls: {
            en: 'https://en.wikipedia.org/wiki/X',
            fr: 'https://fr.wikipedia.org/wiki/X',
          },
          countries: [],
        },
      ],
    }),
  );

  const client = createWikimediaClient({
    fetchImpl: (async (url: string | URL) => {
      if (url.toString().includes('/en.wikipedia/'))
        throw new Error('network error');
      return new Response(JSON.stringify({ items: [{ views: 30 }] }), {
        status: 200,
      });
    }) as typeof fetch,
    sleep: async () => {},
  });

  await fetchPageviews('conflicts', undefined, {
    rawDir,
    client,
    window: FIXED_WINDOW,
  });

  assert.deepEqual(
    JSON.parse(
      await readFile(path.join(rawDir, 'conflicts-pageviews.raw.json'), 'utf8'),
    ),
    { Q1: 30 },
  );
});

test('fetchPageviews() with no lane writes both conflicts and milestones files', async (t) => {
  t.mock.method(console, 'log', () => {});
  const rawDir = await createTempRawDir(t);
  await writeFile(
    path.join(rawDir, 'conflicts-curated-enriched.raw.json'),
    JSON.stringify({ conflicts: [] }),
  );
  await writeFile(
    path.join(rawDir, 'milestones-curated-enriched.raw.json'),
    JSON.stringify({ milestones: [] }),
  );

  const client = createWikimediaClient({
    fetchImpl: (async () =>
      new Response(JSON.stringify({ items: [{ views: 0 }] }), {
        status: 200,
      })) as typeof fetch,
    sleep: async () => {},
  });

  await fetchPageviews(undefined, undefined, {
    rawDir,
    client,
    window: FIXED_WINDOW,
  });

  const files = await readdir(rawDir);
  assert.deepEqual(
    new Set(files.filter((f) => f.endsWith('-pageviews.raw.json'))),
    new Set(['conflicts-pageviews.raw.json', 'milestones-pageviews.raw.json']),
  );
});
