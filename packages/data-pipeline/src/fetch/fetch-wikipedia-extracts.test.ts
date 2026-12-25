import assert from 'node:assert/strict';
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { type TestContext, test } from 'node:test';
import {
  cleanExtract,
  fetchWikipediaExtracts,
} from './fetch-wikipedia-extracts.ts';
import { createWikimediaClient } from './wikimedia-client.ts';

async function createTempRawDir(t: TestContext): Promise<string> {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'ot-extracts-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  return dir;
}

function createWikipediaClient(
  responsesByTitle: Record<
    string,
    { status?: number; type?: string; extract?: string }
  >,
  requestedTitles: string[] = [],
) {
  return createWikimediaClient({
    fetchImpl: (async (url: string | URL) => {
      const title = decodeURIComponent(
        new URL(url).pathname.split('/').pop() ?? '',
      );
      requestedTitles.push(title);
      const entry = responsesByTitle[title];
      if (!entry) return new Response(JSON.stringify({}), { status: 404 });
      return new Response(
        JSON.stringify({
          type: entry.type ?? 'standard',
          extract: entry.extract,
        }),
        { status: entry.status ?? 200 },
      );
    }) as typeof fetch,
    sleep: async () => {},
  });
}

const PANTHEON_HEADER =
  '"id","wd_id","wp_id","slug","name","occupation","prob_ratio","gender","twitter","alive","l","hpi_raw","bplace_name","bplace_lat","bplace_lon","bplace_geonameid","bplace_country","birthdate","birthyear","dplace_name","dplace_lat","dplace_lon","dplace_geonameid","dplace_country","deathdate","deathyear","bplace_geacron_name","dplace_geacron_name","is_group","l_","age","non_en_page_views","coefficient_of_variation","hpi"';

test('cleanExtract returns the trimmed extract for a standard article', () => {
  assert.equal(
    cleanExtract({ type: 'standard', extract: '  French mathematician.  ' }),
    'French mathematician.',
  );
});

test("cleanExtract strips stray control/format characters a plain trim wouldn't catch", () => {
  const withMark = 'Born\u200E 1815, English mathematician.';
  assert.equal(
    cleanExtract({ type: 'standard', extract: withMark }),
    'Born 1815, English mathematician.',
  );
});

test('cleanExtract treats a disambiguation page, missing/empty extract, or undefined summary as absent', () => {
  assert.equal(
    cleanExtract({ type: 'disambiguation', extract: 'Mercury may refer to:' }),
    undefined,
  );
  assert.equal(cleanExtract({ type: 'standard' }), undefined);
  assert.equal(cleanExtract({ type: 'standard', extract: '' }), undefined);
  assert.equal(
    cleanExtract({ type: 'standard', extract: '   \u200E  ' }),
    undefined,
  );
  assert.equal(cleanExtract(undefined), undefined);
});

test('fetchWikipediaExtracts("milestones") writes only milestones en/ru files, dedupes titles, skips failures, and omits disambiguation pages', async (t) => {
  t.mock.method(console, 'log', () => {});
  t.mock.method(console, 'warn', () => {});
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
          articleUrls: { ru: 'https://ru.wikipedia.org/wiki/Пенициллин' },
          countries: [],
          wikipediaUrl: 'https://en.wikipedia.org/wiki/Penicillin',
        },
        {
          id: 'Q6',
          name: 'Penicillin Duplicate Title',
          year: 1928,
          category: 'medicine-health',
          articleUrls: {},
          countries: [],
          wikipediaUrl: 'https://en.wikipedia.org/wiki/Penicillin',
        },
        {
          id: 'Q7',
          name: 'Broken',
          year: 1900,
          category: 'communication',
          articleUrls: {},
          countries: [],
          wikipediaUrl: 'https://en.wikipedia.org/wiki/Broken_Title',
        },
        {
          id: 'Q308',
          name: 'Mercury',
          year: 1600,
          category: 'science-theory',
          articleUrls: {},
          countries: [],
          wikipediaUrl: 'https://en.wikipedia.org/wiki/Mercury',
        },
      ],
    }),
  );

  const requested: string[] = [];
  const client = createWikipediaClient(
    {
      Penicillin: { extract: 'An antibiotic.' },
      Пенициллин: { extract: 'Антибиотик.' },
      Broken_Title: { status: 500 },
      Mercury: { type: 'disambiguation', extract: 'Mercury may refer to:' },
    },
    requested,
  );

  await fetchWikipediaExtracts('milestones', undefined, { rawDir, client });

  const files = await readdir(rawDir);
  assert.deepEqual(
    new Set(files.filter((f) => f.includes('-wikipedia-extracts'))),
    new Set([
      'milestones-wikipedia-extracts.raw.json',
      'milestones-wikipedia-extracts.ru.raw.json',
    ]),
  );
  // Penicillin shared by Q5 and Q6 is fetched once.
  assert.equal(requested.filter((title) => title === 'Penicillin').length, 1);

  assert.deepEqual(
    JSON.parse(
      await readFile(
        path.join(rawDir, 'milestones-wikipedia-extracts.raw.json'),
        'utf8',
      ),
    ),
    { Q5: 'An antibiotic.', Q6: 'An antibiotic.' },
  );
  assert.deepEqual(
    JSON.parse(
      await readFile(
        path.join(rawDir, 'milestones-wikipedia-extracts.ru.raw.json'),
        'utf8',
      ),
    ),
    { Q5: 'Антибиотик.' },
  );
});

test("fetchWikipediaExtracts() with no lane writes all three lanes' en/ru files and sources person Russian titles from people-taglines.raw.json", async (t) => {
  t.mock.method(console, 'log', () => {});
  const rawDir = await createTempRawDir(t);
  await writeFile(
    path.join(rawDir, 'people-pantheon.raw.csv'),
    `${PANTHEON_HEADER}\n`,
  );
  await writeFile(
    path.join(rawDir, 'people-taglines.raw.json'),
    JSON.stringify({
      head: { vars: ['person', 'articleRu'] },
      results: {
        bindings: [
          {
            person: {
              type: 'uri',
              value: 'http://www.wikidata.org/entity/Q935',
            },
            articleRu: {
              type: 'uri',
              value: 'https://ru.wikipedia.org/wiki/Ньютон,_Исаак',
            },
          },
        ],
      },
    }),
  );
  await writeFile(
    path.join(rawDir, 'conflicts-curated-enriched.raw.json'),
    JSON.stringify({ conflicts: [] }),
  );
  await writeFile(
    path.join(rawDir, 'milestones-curated-enriched.raw.json'),
    JSON.stringify({ milestones: [] }),
  );

  const client = createWikipediaClient({
    'Ньютон,_Исаак': { extract: 'Английский физик и математик.' },
  });

  await fetchWikipediaExtracts(undefined, undefined, { rawDir, client });

  const files = await readdir(rawDir);
  assert.deepEqual(
    new Set(files.filter((f) => f.includes('-wikipedia-extracts'))),
    new Set([
      'people-wikipedia-extracts.raw.json',
      'people-wikipedia-extracts.ru.raw.json',
      'conflicts-wikipedia-extracts.raw.json',
      'conflicts-wikipedia-extracts.ru.raw.json',
      'milestones-wikipedia-extracts.raw.json',
      'milestones-wikipedia-extracts.ru.raw.json',
    ]),
  );
  assert.deepEqual(
    JSON.parse(
      await readFile(
        path.join(rawDir, 'people-wikipedia-extracts.ru.raw.json'),
        'utf8',
      ),
    ),
    { Q935: 'Английский физик и математик.' },
  );
});
