import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { type TestContext, test } from 'node:test';
import {
  fetchConflictsEnrichment,
  fetchMilestonesEnrichment,
  resolveDate,
  validateEnrichedConflictsFile,
  validateEnrichedMilestonesFile,
} from './fetch-curated-enrichment.ts';
import type { SparqlBinding } from './sparql-result-shape.ts';
import { createWikimediaClient } from './wikimedia-client.ts';

async function createTempRawDir(t: TestContext): Promise<string> {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'ot-enrichment-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  return dir;
}

function createSparqlClient(
  bindings: SparqlBinding[],
  capturedQueries: string[] = [],
) {
  return createWikimediaClient({
    fetchImpl: (async (_url: string | URL, init?: RequestInit) => {
      const body = init?.body;
      if (body instanceof URLSearchParams) {
        capturedQueries.push(body.get('query') ?? '');
      }
      return new Response(
        JSON.stringify({
          head: { vars: ['event'] },
          results: { bindings },
        }),
        { status: 200 },
      );
    }) as typeof fetch,
    sleep: async () => {},
  });
}

const wikidata = { year: 1620, month: 7, endYear: 1620, endMonth: 11 };

test('resolveDate keeps the Wikidata date when there is no override', () => {
  assert.deepEqual(resolveDate(undefined, wikidata), wikidata);
});

test('resolveDate supplies a date the Wikidata item lacks', () => {
  assert.deepEqual(resolveDate({ year: 1854, month: 3 }, undefined), {
    year: 1854,
    month: 3,
    endYear: undefined,
    endMonth: undefined,
  });
});

test('resolveDate replaces every field, so an override without an end is point-shaped', () => {
  assert.deepEqual(resolveDate({ year: 1621 }, wikidata), {
    year: 1621,
    month: undefined,
    endYear: undefined,
    endMonth: undefined,
  });
});

test('resolveDate flags an approximate override', () => {
  assert.deepEqual(resolveDate({ year: -138, approximate: true }, wikidata), {
    year: -138,
    month: undefined,
    endYear: undefined,
    endMonth: undefined,
    approximateDate: true,
  });
});

test('uses the selected Wikidata endpoint qualifiers unless a curator replaces the date', () => {
  const estimated = { ...wikidata, endApproximateDate: true as const };
  assert.deepEqual(resolveDate(undefined, estimated), estimated);
  assert.equal(
    resolveDate({ year: 1700 }, estimated).endApproximateDate,
    undefined,
  );
});

test('fetchConflictsEnrichment reduces multi-row SPARQL bindings into conflicts-curated-enriched.raw.json', async (t) => {
  t.mock.method(console, 'log', () => {});
  const rawDir = await createTempRawDir(t);
  await writeFile(
    path.join(rawDir, 'conflicts-curated.raw.json'),
    JSON.stringify({
      conflicts: [
        { id: 'Q362', name: 'WWII', category: 'war' },
        {
          id: 'Q189266',
          name: 'Eastern Front',
          category: 'war',
        },
      ],
    }),
  );

  const queries: string[] = [];
  const client = createSparqlClient(
    [
      {
        event: { type: 'uri', value: 'http://www.wikidata.org/entity/Q362' },
        sitelinks: { type: 'literal', value: '250' },
        articleEn: {
          type: 'uri',
          value: 'https://en.wikipedia.org/wiki/World_War_II',
        },
        articleRu: {
          type: 'uri',
          value: 'https://ru.wikipedia.org/wiki/Вторая_мировая_война',
        },
        country: { type: 'uri', value: 'http://www.wikidata.org/entity/Q183' },
        image: {
          type: 'uri',
          value: 'http://commons.wikimedia.org/wiki/Special:FilePath/WW2.jpg',
        },
        nameEn: { type: 'literal', value: 'World War II' },
        nameRu: { type: 'literal', value: 'Вторая мировая война' },
        tagline: { type: 'literal', value: 'Global war (1939–1945)' },
        taglineRu: { type: 'literal', value: 'Война двух коалиций' },
        date: { type: 'literal', value: '1939-09-01T00:00:00Z' },
        datePrecision: { type: 'literal', value: '11' },
        dateCirca: { type: 'literal', value: 'false' },
        endDate: { type: 'literal', value: '1945-09-02T00:00:00Z' },
        endDatePrecision: { type: 'literal', value: '10' },
        endDateCirca: { type: 'literal', value: 'true' },
      },
      // Second row for the same QID: adds a second country, ignores duplicate country and later date.
      {
        event: { type: 'uri', value: 'http://www.wikidata.org/entity/Q362' },
        country: { type: 'uri', value: 'http://www.wikidata.org/entity/Q142' },
        date: { type: 'literal', value: '1940-01-01T00:00:00Z' },
        datePrecision: { type: 'literal', value: '9' },
      },
      {
        event: { type: 'uri', value: 'http://www.wikidata.org/entity/Q362' },
        country: { type: 'uri', value: 'http://www.wikidata.org/entity/Q183' },
      },
      {
        event: {
          type: 'uri',
          value: 'http://www.wikidata.org/entity/Q189266',
        },
        sitelinks: { type: 'literal', value: '90' },
        nameEn: { type: 'literal', value: 'Eastern Front' },
        date: { type: 'literal', value: '1941-06-22T00:00:00Z' },
        datePrecision: { type: 'literal', value: '9' },
        dateCirca: { type: 'literal', value: 'true' },
      },
    ],
    queries,
  );

  await fetchConflictsEnrichment(undefined, { rawDir, client });

  assert.equal(queries.length, 1);
  assert.match(queries[0] ?? '', /VALUES \?event \{ wd:Q362 wd:Q189266 \}/);

  const written = validateEnrichedConflictsFile(
    JSON.parse(
      await readFile(
        path.join(rawDir, 'conflicts-curated-enriched.raw.json'),
        'utf8',
      ),
    ),
  );
  assert.deepEqual(written.conflicts, [
    {
      id: 'Q362',
      name: 'World War II',
      nameRu: 'Вторая мировая война',
      category: 'war',
      sitelinks: 250,
      wikipediaUrl: 'https://en.wikipedia.org/wiki/World_War_II',
      articleUrls: {
        en: 'https://en.wikipedia.org/wiki/World_War_II',
        ru: 'https://ru.wikipedia.org/wiki/Вторая_мировая_война',
      },
      countries: ['Q183', 'Q142'],
      image: 'http://commons.wikimedia.org/wiki/Special:FilePath/WW2.jpg',
      tagline: 'Global war (1939–1945)',
      taglineRu: 'Война двух коалиций',
      endApproximateDate: true,
      year: 1939,
      month: 9,
      endYear: 1945,
      endMonth: 9,
    },
    {
      id: 'Q189266',
      name: 'Eastern Front',
      category: 'war',
      sitelinks: 90,
      articleUrls: {},
      countries: [],
      approximateDate: true,
      year: 1941,
    },
  ]);
});

test('fetchConflictsEnrichment with QID filter merges only requested ids in curated order and skips when unmatched', async (t) => {
  t.mock.method(console, 'log', () => {});
  const rawDir = await createTempRawDir(t);
  await writeFile(
    path.join(rawDir, 'conflicts-curated.raw.json'),
    JSON.stringify({
      conflicts: [
        { id: 'Q1', name: 'First', category: 'war' },
        { id: 'Q2', name: 'Second', category: 'military-operation' },
      ],
    }),
  );
  await writeFile(
    path.join(rawDir, 'conflicts-curated-enriched.raw.json'),
    JSON.stringify({
      conflicts: [
        {
          id: 'Q1',
          name: 'Existing First',
          category: 'war',
          articleUrls: {},
          countries: [],
        },
        {
          id: 'Q2',
          name: 'Stale Second',
          category: 'military-operation',
          articleUrls: {},
          countries: [],
        },
      ],
    }),
  );

  const queries: string[] = [];
  const client = createSparqlClient(
    [
      {
        event: { type: 'uri', value: 'http://www.wikidata.org/entity/Q2' },
        nameEn: { type: 'literal', value: 'Fresh Second' },
        sitelinks: { type: 'literal', value: '42' },
      },
    ],
    queries,
  );

  await fetchConflictsEnrichment(new Set(['Q2']), { rawDir, client });
  assert.equal(queries.length, 1);
  assert.match(queries[0] ?? '', /VALUES \?event \{ wd:Q2 \}/);

  const written = validateEnrichedConflictsFile(
    JSON.parse(
      await readFile(
        path.join(rawDir, 'conflicts-curated-enriched.raw.json'),
        'utf8',
      ),
    ),
  );
  assert.deepEqual(
    written.conflicts.map((c) => ({ id: c.id, name: c.name })),
    [
      { id: 'Q1', name: 'Existing First' },
      { id: 'Q2', name: 'Fresh Second' },
    ],
  );

  // Unmatched QID filter makes no SPARQL call.
  await fetchConflictsEnrichment(new Set(['Q999']), { rawDir, client });
  assert.equal(queries.length, 1);
});

test('fetchMilestonesEnrichment applies displayName, date overrides, and fameSource borrowing', async (t) => {
  t.mock.method(console, 'log', () => {});
  const rawDir = await createTempRawDir(t);
  await writeFile(
    path.join(rawDir, 'milestones-curated.raw.json'),
    JSON.stringify({
      milestones: [
        {
          id: 'Q100',
          name: 'Printing press',
          category: 'communication',
          displayName: { en: 'Movable-Type Printing', ru: 'Книгопечатание' },
          fameSource: 'Q200',
          date: { year: 1440, approximate: true },
        },
        {
          id: 'Q300',
          name: 'Penicillin',
          category: 'medicine-health',
        },
      ],
    }),
  );

  const queries: string[] = [];
  const client = createSparqlClient(
    [
      {
        event: { type: 'uri', value: 'http://www.wikidata.org/entity/Q100' },
        nameEn: { type: 'literal', value: 'Gutenberg Press' },
        nameRu: { type: 'literal', value: 'Станок Гутенберга' },
        sitelinks: { type: 'literal', value: '30' },
        articleEn: {
          type: 'uri',
          value: 'https://en.wikipedia.org/wiki/Gutenberg_Press',
        },
        date: { type: 'literal', value: '1450-01-01T00:00:00Z' },
        datePrecision: { type: 'literal', value: '9' },
        endDate: { type: 'literal', value: '1455-01-01T00:00:00Z' },
        endDatePrecision: { type: 'literal', value: '9' },
        endDateCirca: { type: 'literal', value: 'true' },
      },
      {
        event: { type: 'uri', value: 'http://www.wikidata.org/entity/Q200' },
        sitelinks: { type: 'literal', value: '180' },
        articleEn: {
          type: 'uri',
          value: 'https://en.wikipedia.org/wiki/Printing',
        },
      },
      {
        event: { type: 'uri', value: 'http://www.wikidata.org/entity/Q300' },
        nameEn: { type: 'literal', value: 'Penicillin' },
        sitelinks: { type: 'literal', value: '110' },
        articleEn: {
          type: 'uri',
          value: 'https://en.wikipedia.org/wiki/Penicillin',
        },
        date: { type: 'literal', value: '1928-09-28T00:00:00Z' },
        datePrecision: { type: 'literal', value: '11' },
      },
    ],
    queries,
  );

  await fetchMilestonesEnrichment(undefined, { rawDir, client });

  assert.equal(queries.length, 1);
  assert.match(
    queries[0] ?? '',
    /VALUES \?event \{ wd:Q100 wd:Q300 wd:Q200 \}/,
  );

  const written = validateEnrichedMilestonesFile(
    JSON.parse(
      await readFile(
        path.join(rawDir, 'milestones-curated-enriched.raw.json'),
        'utf8',
      ),
    ),
  );
  assert.deepEqual(written.milestones, [
    {
      id: 'Q100',
      name: 'Movable-Type Printing',
      nameRu: 'Книгопечатание',
      category: 'communication',
      year: 1440,
      approximateDate: true,
      sitelinks: 30,
      wikipediaUrl: 'https://en.wikipedia.org/wiki/Gutenberg_Press',
      articleUrls: { en: 'https://en.wikipedia.org/wiki/Gutenberg_Press' },
      fameSitelinks: 180,
      fameArticleUrls: { en: 'https://en.wikipedia.org/wiki/Printing' },
      countries: [],
    },
    {
      id: 'Q300',
      name: 'Penicillin',
      category: 'medicine-health',
      year: 1928,
      month: 9,
      sitelinks: 110,
      wikipediaUrl: 'https://en.wikipedia.org/wiki/Penicillin',
      articleUrls: { en: 'https://en.wikipedia.org/wiki/Penicillin' },
      countries: [],
    },
  ]);
});

test('fetchConflictsEnrichment supports date overrides and marks precision < 9 as approximate', async (t) => {
  t.mock.method(console, 'log', () => {});
  const rawDir = await createTempRawDir(t);
  await writeFile(
    path.join(rawDir, 'conflicts-curated.raw.json'),
    JSON.stringify({
      conflicts: [
        {
          id: 'Q190882',
          name: 'Phoney War',
          category: 'military-operation',
          date: { year: 1939, month: 9, endYear: 1940, endMonth: 5 },
        },
        {
          id: 'Q8275',
          name: 'Ancient Conflict',
          category: 'war',
        },
      ],
    }),
  );

  const client = createSparqlClient([
    {
      event: { type: 'uri', value: 'http://www.wikidata.org/entity/Q190882' },
      nameEn: { type: 'literal', value: 'Phoney War' },
      sitelinks: { type: 'literal', value: '59' },
      date: { type: 'literal', value: '1939-10-01T00:00:00Z' },
      datePrecision: { type: 'literal', value: '10' },
      endDate: { type: 'literal', value: '1958-04-01T00:00:00Z' },
      endDatePrecision: { type: 'literal', value: '10' },
    },
    {
      event: { type: 'uri', value: 'http://www.wikidata.org/entity/Q8275' },
      nameEn: { type: 'literal', value: 'Ancient Conflict' },
      sitelinks: { type: 'literal', value: '40' },
      date: { type: 'literal', value: '-0800-01-01T00:00:00Z' },
      datePrecision: { type: 'literal', value: '7' },
      dateCirca: { type: 'literal', value: 'false' },
      endDate: { type: 'literal', value: '-0750-01-01T00:00:00Z' },
      endDatePrecision: { type: 'literal', value: '8' },
      endDateCirca: { type: 'literal', value: 'false' },
    },
  ]);

  await fetchConflictsEnrichment(undefined, { rawDir, client });

  const written = validateEnrichedConflictsFile(
    JSON.parse(
      await readFile(
        path.join(rawDir, 'conflicts-curated-enriched.raw.json'),
        'utf8',
      ),
    ),
  );
  assert.deepEqual(written.conflicts, [
    {
      id: 'Q190882',
      name: 'Phoney War',
      category: 'military-operation',
      sitelinks: 59,
      articleUrls: {},
      countries: [],
      year: 1939,
      month: 9,
      endYear: 1940,
      endMonth: 5,
    },
    {
      id: 'Q8275',
      name: 'Ancient Conflict',
      category: 'war',
      sitelinks: 40,
      articleUrls: {},
      countries: [],
      approximateDate: true,
      endApproximateDate: true,
      year: -800,
      endYear: -750,
    },
  ]);
});

test('fetchConflictsEnrichment applies displayName and tagline overrides over Wikidata values', async (t) => {
  t.mock.method(console, 'log', () => {});
  const rawDir = await createTempRawDir(t);
  await writeFile(
    path.join(rawDir, 'conflicts-curated.raw.json'),
    JSON.stringify({
      conflicts: [
        {
          id: 'Q100',
          name: 'Example conflict',
          category: 'war',
          displayName: {
            en: 'Example conflict',
            ru: 'Примерный конфликт',
          },
          tagline: {
            en: 'curated English tagline',
            ru: 'кураторский русский теглайн',
          },
        },
      ],
    }),
  );

  const client = createSparqlClient([
    {
      event: { type: 'uri', value: 'http://www.wikidata.org/entity/Q100' },
      nameEn: { type: 'literal', value: 'Wikidata English Label' },
      nameRu: { type: 'literal', value: 'Викиданные русское название' },
      tagline: { type: 'literal', value: 'Wikidata English tagline' },
      taglineRu: { type: 'literal', value: 'Викиданные русский теглайн' },
      sitelinks: { type: 'literal', value: '50' },
      date: { type: 'literal', value: '2022-02-24T00:00:00Z' },
      datePrecision: { type: 'literal', value: '11' },
    },
  ]);

  await fetchConflictsEnrichment(undefined, { rawDir, client });

  const written = validateEnrichedConflictsFile(
    JSON.parse(
      await readFile(
        path.join(rawDir, 'conflicts-curated-enriched.raw.json'),
        'utf8',
      ),
    ),
  );
  assert.deepEqual(written.conflicts, [
    {
      id: 'Q100',
      name: 'Example conflict',
      nameRu: 'Примерный конфликт',
      category: 'war',
      sitelinks: 50,
      articleUrls: {},
      countries: [],
      tagline: 'curated English tagline',
      taglineRu: 'кураторский русский теглайн',
      year: 2022,
      month: 2,
    },
  ]);
});
