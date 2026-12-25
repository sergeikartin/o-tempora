import assert from 'node:assert/strict';
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { type TestContext, test } from 'node:test';
import {
  buildAttributionDisplayString,
  extractCommonsFileTitle,
  fetchImageAttribution,
} from './fetch-image-attribution.ts';
import { createWikimediaClient } from './wikimedia-client.ts';

async function createTempRawDir(t: TestContext): Promise<string> {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'ot-images-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  return dir;
}

function createCommonsClient(
  artistByTitle: Record<string, string>,
  requestedTitleBatches: string[][] = [],
) {
  return createWikimediaClient({
    fetchImpl: (async (url: string | URL) => {
      const titles = new URL(url).searchParams.get('titles')?.split('|') ?? [];
      requestedTitleBatches.push(titles);
      const pages = titles.map((title) => {
        const artist = artistByTitle[title];
        return {
          title,
          imageinfo: [
            artist
              ? {
                  extmetadata: {
                    AttributionRequired: { value: 'true' },
                    Artist: { value: artist },
                  },
                }
              : { extmetadata: { AttributionRequired: { value: 'false' } } },
          ],
        };
      });
      return new Response(JSON.stringify({ query: { pages } }), {
        status: 200,
      });
    }) as typeof fetch,
    sleep: async () => {},
  });
}

test('extractCommonsFileTitle recovers a File: title from a Special:FilePath URI, decoding %20', () => {
  const title = extractCommonsFileTitle(
    'http://commons.wikimedia.org/wiki/Special:FilePath/Jacques-Louis%20David.jpg',
  );
  assert.equal(title, 'File:Jacques-Louis David.jpg');
});

test('extractCommonsFileTitle returns undefined for an unparseable URI', () => {
  assert.equal(extractCommonsFileTitle('not a url'), undefined);
});

test('buildAttributionDisplayString returns undefined when AttributionRequired is not "true"', () => {
  const display = buildAttributionDisplayString({
    extmetadata: {
      AttributionRequired: { value: 'false' },
      Artist: { value: 'Someone' },
    },
  });
  assert.equal(display, undefined);
});

test('buildAttributionDisplayString strips HTML from Artist and appends the Commons credit', () => {
  const display = buildAttributionDisplayString({
    extmetadata: {
      AttributionRequired: { value: 'true' },
      Artist: {
        value:
          '<a href="//commons.wikimedia.org/wiki/User:X">Jacques-Louis David</a>',
      },
    },
  });
  assert.equal(display, 'Jacques-Louis David, via Wikimedia Commons');
});

test('buildAttributionDisplayString falls back to Credit when Artist is absent', () => {
  const display = buildAttributionDisplayString({
    extmetadata: {
      AttributionRequired: { value: 'true' },
      Credit: { value: 'Official portrait' },
    },
  });
  assert.equal(display, 'Official portrait, via Wikimedia Commons');
});

test('buildAttributionDisplayString returns undefined when attribution is required but neither Artist nor Credit is present', () => {
  const display = buildAttributionDisplayString({
    extmetadata: { AttributionRequired: { value: 'true' } },
  });
  assert.equal(display, undefined);
});

test('fetchImageAttribution("conflicts") writes only conflicts-image-attribution.raw.json, filtering attribution-required and deduping shared files', async (t) => {
  t.mock.method(console, 'log', () => {});
  const rawDir = await createTempRawDir(t);
  await writeFile(
    path.join(rawDir, 'conflicts-curated-enriched.raw.json'),
    JSON.stringify({
      conflicts: [
        {
          id: 'Q1',
          name: 'Public Domain War',
          category: 'war',
          articleUrls: {},
          countries: [],
          image:
            'http://commons.wikimedia.org/wiki/Special:FilePath/PublicDomain.jpg',
        },
        {
          id: 'Q2',
          name: 'Peloponnesian War',
          category: 'war',
          articleUrls: {},
          countries: [],
          image: 'http://commons.wikimedia.org/wiki/Special:FilePath/War.jpg',
        },
        {
          id: 'Q3',
          name: 'Shared Image War',
          category: 'war',
          articleUrls: {},
          countries: [],
          image: 'http://commons.wikimedia.org/wiki/Special:FilePath/War.jpg',
        },
      ],
    }),
  );

  const batches: string[][] = [];
  const client = createCommonsClient({ 'File:War.jpg': 'Jane Doe' }, batches);

  await fetchImageAttribution('conflicts', undefined, { rawDir, client });

  const files = await readdir(rawDir);
  assert.deepEqual(
    files.filter((f) => f.endsWith('-image-attribution.raw.json')),
    ['conflicts-image-attribution.raw.json'],
  );
  assert.deepEqual(batches, [['File:PublicDomain.jpg', 'File:War.jpg']]);
  assert.deepEqual(
    JSON.parse(
      await readFile(
        path.join(rawDir, 'conflicts-image-attribution.raw.json'),
        'utf8',
      ),
    ),
    {
      Q2: 'Jane Doe, via Wikimedia Commons',
      Q3: 'Jane Doe, via Wikimedia Commons',
    },
  );
});

test("fetchImageAttribution() with no lane writes all three lanes' files", async (t) => {
  t.mock.method(console, 'log', () => {});
  const rawDir = await createTempRawDir(t);
  await writeFile(
    path.join(rawDir, 'people-taglines.raw.json'),
    JSON.stringify({
      head: { vars: ['person', 'tagline', 'image'] },
      results: {
        bindings: [
          {
            person: {
              type: 'uri',
              value: 'http://www.wikidata.org/entity/Q935',
            },
            image: {
              type: 'uri',
              value:
                'http://commons.wikimedia.org/wiki/Special:FilePath/Newton.jpg',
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

  const client = createCommonsClient({ 'File:Newton.jpg': 'Godfrey Kneller' });

  await fetchImageAttribution(undefined, undefined, { rawDir, client });

  const files = await readdir(rawDir);
  assert.deepEqual(
    new Set(files.filter((f) => f.endsWith('-image-attribution.raw.json'))),
    new Set([
      'people-image-attribution.raw.json',
      'conflicts-image-attribution.raw.json',
      'milestones-image-attribution.raw.json',
    ]),
  );
  assert.deepEqual(
    JSON.parse(
      await readFile(
        path.join(rawDir, 'people-image-attribution.raw.json'),
        'utf8',
      ),
    ),
    { Q935: 'Godfrey Kneller, via Wikimedia Commons' },
  );
});
