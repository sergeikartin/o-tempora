import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import {
  type DetailBucket,
  detailBucketForSlug,
  type MarkDataset,
  type Profile,
} from '@o-tempora/shared-types';
import {
  computeEnglishSourceHash,
  type StoredProfile,
} from '../profile-model/index.ts';
import { loadSubjects } from '../transform/assemble.ts';
import { buildDataset } from './index.ts';

const PANTHEON_HEADER =
  '"id","wd_id","wp_id","slug","name","occupation","prob_ratio","gender","twitter","alive","l","hpi_raw","bplace_name","bplace_lat","bplace_lon","bplace_geonameid","bplace_country","birthdate","birthyear","dplace_name","dplace_lat","dplace_lon","dplace_geonameid","dplace_country","deathdate","deathyear","bplace_geacron_name","dplace_geacron_name","is_group","l_","age","non_en_page_views","coefficient_of_variation","hpi"';

function pantheonRow(fields: {
  id: number;
  wdId: string;
  slug: string;
  name: string;
  birthyear: number;
  deathyear: number;
  hpi: number;
}): string {
  return [
    fields.id,
    `"${fields.wdId}"`,
    fields.id,
    `"${fields.slug}"`,
    `"${fields.name}"`,
    '"PHYSICIST"',
    0,
    '"M"',
    '',
    'FALSE',
    100,
    30,
    '"London"',
    51.5,
    -0.1,
    1,
    '"United Kingdom"',
    `"${fields.birthyear}-01-01"`,
    fields.birthyear,
    '"London"',
    51.5,
    -0.1,
    1,
    '"United Kingdom"',
    `"${fields.deathyear}-01-01"`,
    fields.deathyear,
    '"london"',
    '"london"',
    'FALSE',
    20,
    70,
    100000,
    1,
    fields.hpi,
  ].join(',');
}

async function seedRawFixture(root: string): Promise<{
  rawDir: string;
  rawProfilesDir: string;
  outputDir: string;
  stampPath: string;
  subjectsCachePath: string;
}> {
  const rawDir = path.join(root, 'raw');
  const rawProfilesDir = path.join(root, 'raw', 'profiles');
  const outputDir = path.join(root, 'dist', 'data');
  const stampPath = path.join(root, 'dist', '.build-stamp.json');
  const subjectsCachePath = path.join(
    root,
    'dist',
    'profile-subjects.cache.json',
  );
  await mkdir(path.join(rawProfilesDir, 'people'), { recursive: true });
  await mkdir(path.join(rawProfilesDir, 'milestones'), { recursive: true });

  // Use synthetic QIDs so person-date-corrections.ts passes them through cleanly.
  await writeFile(
    path.join(rawDir, 'people-pantheon.raw.csv'),
    `${PANTHEON_HEADER}\n${pantheonRow({
      id: 1,
      wdId: 'Q990001',
      slug: 'Ada_Example',
      name: 'Ada Example',
      birthyear: 1815,
      deathyear: 1852,
      hpi: 95,
    })}\n${pantheonRow({
      id: 2,
      wdId: 'Q990002',
      slug: 'Charles_Example',
      name: 'Charles Example',
      birthyear: 1791,
      deathyear: 1871,
      hpi: 82,
    })}\n`,
  );

  await writeFile(
    path.join(rawDir, 'people-taglines.raw.json'),
    JSON.stringify({
      head: {
        vars: ['person', 'nameEn', 'nameRu', 'tagline', 'taglineRu', 'image'],
      },
      results: {
        bindings: [
          {
            person: {
              type: 'uri',
              value: 'http://www.wikidata.org/entity/Q990001',
            },
            nameEn: { type: 'literal', value: 'Ada Example' },
            nameRu: { type: 'literal', value: 'ада пример' },
            tagline: { type: 'literal', value: 'English mathematician' },
            taglineRu: { type: 'literal', value: 'английский математик' },
            image: {
              type: 'uri',
              value:
                'http://commons.wikimedia.org/wiki/Special:FilePath/Ada.jpg',
            },
          },
          {
            person: {
              type: 'uri',
              value: 'http://www.wikidata.org/entity/Q990002',
            },
            nameEn: { type: 'literal', value: 'Charles Example' },
            tagline: { type: 'literal', value: 'English inventor' },
          },
        ],
      },
    }),
  );

  await writeFile(
    path.join(rawDir, 'conflicts-curated-enriched.raw.json'),
    JSON.stringify({
      conflicts: [
        {
          id: 'Q990010',
          name: 'Sample War',
          nameRu: 'примерная война',
          category: 'war',
          sitelinks: 120,
          wikipediaUrl: 'https://en.wikipedia.org/wiki/Sample_War',
          articleUrls: { en: 'https://en.wikipedia.org/wiki/Sample_War' },
          countries: ['Q142'],
          tagline: 'Nineteenth-century conflict',
          taglineRu: 'конфликт XIX века',
          year: 1848,
          endYear: 1849,
        },
      ],
    }),
  );

  await writeFile(
    path.join(rawDir, 'milestones-curated-enriched.raw.json'),
    JSON.stringify({
      milestones: [
        {
          id: 'Q990020',
          name: 'Analytical Engine',
          nameRu: 'аналитическая машина',
          category: 'science-theory',
          sitelinks: 140,
          wikipediaUrl: 'https://en.wikipedia.org/wiki/Analytical_Engine',
          articleUrls: {
            en: 'https://en.wikipedia.org/wiki/Analytical_Engine',
          },
          countries: ['Q145'],
          tagline: 'Mechanical general-purpose computer design',
          taglineRu: 'проект механического компьютера',
          year: 1837,
        },
      ],
    }),
  );

  for (const lane of ['people', 'conflicts', 'milestones']) {
    await writeFile(
      path.join(rawDir, `${lane}-image-attribution.raw.json`),
      JSON.stringify(lane === 'people' ? { Q990001: 'Public domain' } : {}),
    );
    await writeFile(
      path.join(rawDir, `${lane}-wikipedia-extracts.raw.json`),
      JSON.stringify(
        lane === 'people'
          ? {
              Q990001: 'Ada lead paragraph.',
              Q990002: 'Charles lead paragraph.',
            }
          : {},
      ),
    );
    await writeFile(
      path.join(rawDir, `${lane}-wikipedia-extracts.ru.raw.json`),
      JSON.stringify({}),
    );
  }
  await writeFile(
    path.join(rawDir, 'conflicts-pageviews.raw.json'),
    JSON.stringify({ Q990010: 50000 }),
  );
  await writeFile(
    path.join(rawDir, 'milestones-pageviews.raw.json'),
    JSON.stringify({ Q990020: 90000 }),
  );

  // Committed Profiles: Ada (EN + RU) connected to Analytical Engine (EN + RU),
  // plus a stale EN Profile on Charles that should warn-and-skip.
  const adaEn: StoredProfile = {
    overview: 'Ada wrote the **first algorithm**.',
    keyMoments: [
      {
        date: '1843',
        at: { year: 1843 },
        title: 'Published notes',
        text: 'Published notes on the **Analytical Engine**.',
        sourceUrl: 'https://en.wikipedia.org/wiki/Ada_Example',
      },
    ],
    interestingFacts: [{ text: 'Daughter of a poet.', isLegend: false }],
    connections: [{ qid: 'Q990020', reason: 'Designed an algorithm for it.' }],
    meta: {
      qid: 'Q990001',
      locale: 'en',
      subjectDates: '1815–1852',
      approvedAt: '2026-12-25T00:00:00.000Z',
    },
  };
  const adaRu: StoredProfile = {
    overview: 'Ада написала **первый алгоритм**.',
    keyMoments: [
      {
        date: '1843 год',
        title: 'Публикация заметок',
        text: 'Опубликовала заметки об **Аналитической машине**.',
      },
    ],
    interestingFacts: [{ text: 'Дочь поэта.', isLegend: true }],
    connections: [{ qid: 'Q990020', reason: 'Написала для неё алгоритм.' }],
    meta: {
      qid: 'Q990001',
      locale: 'ru',
      subjectDates: '1815–1852',
      approvedAt: '2026-12-25T00:00:00.000Z',
      sourceHash: computeEnglishSourceHash(adaEn),
    },
  };
  const engineEn: StoredProfile = {
    overview: 'Mechanical **computer** design.',
    keyMoments: [
      {
        date: '1837',
        title: 'First description',
        text: 'Described in **1837**.',
        sourceUrl: 'https://en.wikipedia.org/wiki/Analytical_Engine',
      },
    ],
    interestingFacts: [],
    connections: [{ qid: 'Q990001', reason: 'Subject of Ada’s algorithm.' }],
    meta: {
      qid: 'Q990020',
      locale: 'en',
      subjectDates: '1837',
      approvedAt: '2026-12-25T00:00:00.000Z',
    },
  };
  const engineRu: StoredProfile = {
    overview: 'Проект механического **компьютера**.',
    keyMoments: [
      {
        date: '1837 год',
        title: 'Первое описание',
        text: 'Описана в **1837** году.',
      },
    ],
    interestingFacts: [],
    connections: [{ qid: 'Q990001', reason: 'Предмет алгоритма Ады.' }],
    meta: {
      qid: 'Q990020',
      locale: 'ru',
      subjectDates: '1837',
      approvedAt: '2026-12-25T00:00:00.000Z',
      sourceHash: computeEnglishSourceHash(engineEn),
    },
  };
  const charlesStale: StoredProfile = {
    overview: 'Stale dates should skip.',
    keyMoments: [{ date: '1837', title: 'Design', text: 'Designed engine.' }],
    interestingFacts: [],
    connections: [],
    meta: {
      qid: 'Q990002',
      locale: 'en',
      subjectDates: '1791–1870',
      approvedAt: '2026-12-25T00:00:00.000Z',
    },
  };

  await writeFile(
    path.join(rawProfilesDir, 'people', 'Q990001-ada-example.en.json'),
    JSON.stringify(adaEn),
  );
  await writeFile(
    path.join(rawProfilesDir, 'people', 'Q990001-ada-example.ru.json'),
    JSON.stringify(adaRu),
  );
  await writeFile(
    path.join(rawProfilesDir, 'people', 'Q990002-charles-example.en.json'),
    JSON.stringify(charlesStale),
  );
  await writeFile(
    path.join(
      rawProfilesDir,
      'milestones',
      'Q990020-analytical-engine.en.json',
    ),
    JSON.stringify(engineEn),
  );
  await writeFile(
    path.join(
      rawProfilesDir,
      'milestones',
      'Q990020-analytical-engine.ru.json',
    ),
    JSON.stringify(engineRu),
  );

  return { rawDir, rawProfilesDir, outputDir, stampPath, subjectsCachePath };
}

test('buildDataset assembles Marks, Detail buckets, Profiles, backlinks, and subjects cache end-to-end', async (t) => {
  const root = await mkdtemp(path.join(tmpdir(), 'build-dataset-e2e-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const dirs = await seedRawFixture(root);

  const warnings: string[] = [];
  const result = await buildDataset({
    ...dirs,
    log: () => {},
    warn: (message) => warnings.push(message),
  });

  assert.equal(result.skipped, false);
  assert.deepEqual(result.counts, {
    people: 2,
    conflicts: 1,
    milestones: 1,
    profilesEn: 2,
    profilesRu: 2,
  });
  assert.equal(warnings.length, 1);
  assert.match(warnings[0] ?? '', /stale en Profile.*Q990002/);

  // Core vs extended marks and hasProfile flags
  const coreEn = JSON.parse(
    await readFile(path.join(dirs.outputDir, 'marks.core.json'), 'utf8'),
  ) as MarkDataset;
  const extendedEn = JSON.parse(
    await readFile(path.join(dirs.outputDir, 'marks.extended.json'), 'utf8'),
  ) as MarkDataset;
  assert.equal(coreEn.people.length, 1);
  assert.equal(coreEn.people[0]?.slug, 'ada-example');
  assert.equal(coreEn.people[0]?.hasProfile, true);
  assert.equal(extendedEn.people.length, 1);
  assert.equal(extendedEn.people[0]?.slug, 'charles-example');
  assert.equal(extendedEn.people[0]?.hasProfile, undefined);

  // Enriched Russian Profile inherits English metadata, parsed years, and capitalized Russian names
  const adaRuBuilt = JSON.parse(
    await readFile(
      path.join(dirs.outputDir, 'profiles', 'ru', 'ada-example.json'),
      'utf8',
    ),
  ) as Profile;
  assert.equal(
    adaRuBuilt.wikipediaUrl,
    'https://en.wikipedia.org/wiki/Ada_Example',
  );
  assert.equal(
    adaRuBuilt.image,
    'https://commons.wikimedia.org/wiki/Special:Redirect/file/Ada.jpg',
  );
  assert.deepEqual(adaRuBuilt.keyMoments[0]?.at, { year: 1843 });
  assert.equal(adaRuBuilt.interestingFacts[0]?.isLegend, false);
  assert.equal(adaRuBuilt.connections[0]?.name, 'Аналитическая машина');
  assert.equal(adaRuBuilt.backlinks?.[0]?.slug, 'analytical-engine');
  assert.equal(adaRuBuilt.backlinks?.[0]?.name, 'Аналитическая машина');

  // Detail buckets exclude Profiled entities and keep non-Profiled entities
  const adaBucket = JSON.parse(
    await readFile(
      path.join(
        dirs.outputDir,
        'details',
        'en',
        `${detailBucketForSlug('ada-example')}.json`,
      ),
      'utf8',
    ),
  ) as DetailBucket;
  assert.equal('ada-example' in adaBucket, false);

  const charlesBucket = JSON.parse(
    await readFile(
      path.join(
        dirs.outputDir,
        'details',
        'en',
        `${detailBucketForSlug('charles-example')}.json`,
      ),
      'utf8',
    ),
  ) as DetailBucket;
  assert.equal(
    charlesBucket['charles-example']?.description,
    'Charles lead paragraph.',
  );

  // Subjects cache written by buildDataset is a cache hit on loadSubjects
  const cachedSubjects = loadSubjects({
    cachePath: dirs.subjectsCachePath,
    rawDir: dirs.rawDir,
    compute: () => {
      throw new Error('Expected subjects cache hit');
    },
  });
  const adaSubject = cachedSubjects.find((s) => s.qid === 'Q990001');
  const charlesSubject = cachedSubjects.find((s) => s.qid === 'Q990002');
  assert.equal(adaSubject?.ru?.name, 'Ада пример');
  assert.equal(charlesSubject?.ru, undefined);

  // Cold-cache fallback calls assembleEntities automatically when cache is removed
  await rm(dirs.subjectsCachePath);
  const coldSubjects = loadSubjects({
    cachePath: dirs.subjectsCachePath,
    rawDir: dirs.rawDir,
  });
  assert.equal(coldSubjects.length, 4);

  // ifStale skips when inputs are unchanged and rebuilds after a raw file changes
  const skipped = await buildDataset({
    ...dirs,
    ifStale: true,
    log: () => {},
    warn: () => {},
  });
  assert.deepEqual(skipped, { skipped: true });

  await writeFile(
    path.join(dirs.rawDir, 'conflicts-pageviews.raw.json'),
    JSON.stringify({ Q990010: 55000 }),
  );
  const rebuilt = await buildDataset({
    ...dirs,
    ifStale: true,
    log: () => {},
    warn: () => {},
  });
  assert.equal(rebuilt.skipped, false);
});
