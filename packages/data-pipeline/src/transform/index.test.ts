import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { type TestContext, test } from 'node:test';
import { transformEvents, transformPeople } from './index.ts';
import { computeFameScore } from './score.ts';

function stubRawFiles(
  t: TestContext,
  filesByBasename: Record<string, unknown>,
): void {
  t.mock.method(fs, 'readFileSync', (filePath: string, ..._rest: unknown[]) => {
    const basename = path.basename(filePath);
    if (basename in filesByBasename) {
      const fixture = filesByBasename[basename];
      return typeof fixture === 'string' ? fixture : JSON.stringify(fixture);
    }
    throw new Error(`stubRawFiles: no fixture registered for ${basename}`);
  });
}

const PANTHEON_HEADER =
  '"id","wd_id","wp_id","slug","name","occupation","prob_ratio","gender","twitter","alive","l","hpi_raw","bplace_name","bplace_lat","bplace_lon","bplace_geonameid","bplace_country","birthdate","birthyear","dplace_name","dplace_lat","dplace_lon","dplace_geonameid","dplace_country","deathdate","deathyear","bplace_geacron_name","dplace_geacron_name","is_group","l_","age","non_en_page_views","coefficient_of_variation","hpi"';

function pantheonRow(overrides: Partial<Record<string, string>> = {}): string {
  const defaults: Record<string, string> = {
    id: '14627',
    wd_id: '"Q935"',
    wp_id: '14627',
    slug: '"Isaac_Newton"',
    name: '"Isaac Newton"',
    occupation: '"PHYSICIST"',
    prob_ratio: '0',
    gender: '"M"',
    twitter: '',
    alive: 'FALSE',
    l: '235',
    hpi_raw: '99.439201',
    bplace_name: '"Woolsthorpe-by-Colsterworth"',
    bplace_lat: '52.809863',
    bplace_lon: '-0.62877',
    bplace_geonameid: '201088',
    bplace_country: '"United Kingdom"',
    birthdate: '"1643-01-04"',
    birthyear: '1643',
    dplace_name: '"Kensington"',
    dplace_lat: '51.5',
    dplace_lon: '-0.19',
    dplace_geonameid: '54732',
    dplace_country: '"United Kingdom"',
    deathdate: '"1727-03-31"',
    deathyear: '1726',
    bplace_geacron_name: '"woolsthorpe-by-colsterworth"',
    dplace_geacron_name: '"kensington"',
    is_group: 'FALSE',
    l_: '30.988774869925628',
    age: '83',
    non_en_page_views: '2508822',
    coefficient_of_variation: '3.7821597382938283',
    hpi: '99.439201',
  };
  const fields = { ...defaults, ...overrides };
  return [
    fields.id,
    fields.wd_id,
    fields.wp_id,
    fields.slug,
    fields.name,
    fields.occupation,
    fields.prob_ratio,
    fields.gender,
    fields.twitter,
    fields.alive,
    fields.l,
    fields.hpi_raw,
    fields.bplace_name,
    fields.bplace_lat,
    fields.bplace_lon,
    fields.bplace_geonameid,
    fields.bplace_country,
    fields.birthdate,
    fields.birthyear,
    fields.dplace_name,
    fields.dplace_lat,
    fields.dplace_lon,
    fields.dplace_geonameid,
    fields.dplace_country,
    fields.deathdate,
    fields.deathyear,
    fields.bplace_geacron_name,
    fields.dplace_geacron_name,
    fields.is_group,
    fields.l_,
    fields.age,
    fields.non_en_page_views,
    fields.coefficient_of_variation,
    fields.hpi,
  ].join(',');
}

function pantheonCsv(...rows: string[]): string {
  return [PANTHEON_HEADER, ...rows].join('\n');
}

test("transformEvents computes fameScore via the blend function from the row's sitelinks and the pageviews raw file", (t) => {
  stubRawFiles(t, {
    'events-curated-enriched.raw.json': {
      events: [
        {
          id: 'Q2',
          name: 'Peloponnesian War',
          category: 'war',
          sitelinks: 80,
          wikipediaUrl: 'https://en.wikipedia.org/wiki/Peloponnesian_War',
          articleUrls: {},
          countries: [],
          year: -431,
          endYear: -404,
        },
      ],
    },
    'events-image-attribution.raw.json': {},
    'events-pageviews.raw.json': { Q2: 4_000_000 },
    'events-wikipedia-extracts.raw.json': {},
    'events-wikipedia-extracts.ru.raw.json': {},
  });

  const [event] = transformEvents();

  assert.equal(
    event?.fameScore,
    computeFameScore({ sitelinks: 80, pageviews: 4_000_000 }),
  );
});

test('transformEvents degrades to a sitelinks-only score when the id is absent from the pageviews raw file', (t) => {
  stubRawFiles(t, {
    'events-curated-enriched.raw.json': {
      events: [
        {
          id: 'Q2',
          name: 'Peloponnesian War',
          category: 'war',
          sitelinks: 80,
          wikipediaUrl: 'https://en.wikipedia.org/wiki/Peloponnesian_War',
          articleUrls: {},
          countries: [],
          year: -431,
          endYear: -404,
        },
      ],
    },
    'events-image-attribution.raw.json': {},
    'events-pageviews.raw.json': {},
    'events-wikipedia-extracts.raw.json': {},
    'events-wikipedia-extracts.ru.raw.json': {},
  });

  const [event] = transformEvents();

  assert.equal(
    event?.fameScore,
    computeFameScore({ sitelinks: 80, pageviews: 0 }),
  );
});

test("transformEvents passes through the Wikipedia extract keyed by the event's own id, when present", (t) => {
  stubRawFiles(t, {
    'events-curated-enriched.raw.json': {
      events: [
        {
          id: 'Q2',
          name: 'Peloponnesian War',
          category: 'war',
          sitelinks: 80,
          wikipediaUrl: 'https://en.wikipedia.org/wiki/Peloponnesian_War',
          articleUrls: {},
          countries: [],
          year: -431,
          endYear: -404,
        },
      ],
    },
    'events-image-attribution.raw.json': {},
    'events-pageviews.raw.json': {},
    'events-wikipedia-extracts.raw.json': {
      Q2: 'A war fought between Athens and Sparta for dominance of Greece.',
    },
    'events-wikipedia-extracts.ru.raw.json': {},
  });

  const [event] = transformEvents();

  assert.equal(
    event?.description,
    'A war fought between Athens and Sparta for dominance of Greece.',
  );
});

test('transformEvents leaves description undefined when no Wikipedia extract resolved for this id', (t) => {
  stubRawFiles(t, {
    'events-curated-enriched.raw.json': {
      events: [
        {
          id: 'Q2',
          name: 'Peloponnesian War',
          category: 'war',
          sitelinks: 80,
          wikipediaUrl: 'https://en.wikipedia.org/wiki/Peloponnesian_War',
          articleUrls: {},
          countries: [],
          year: -431,
          endYear: -404,
        },
      ],
    },
    'events-image-attribution.raw.json': {},
    'events-pageviews.raw.json': {},
    'events-wikipedia-extracts.raw.json': {},
    'events-wikipedia-extracts.ru.raw.json': {},
  });

  const [event] = transformEvents();

  assert.equal(event?.description, undefined);
});

test("transformEvents passes through descriptionRu keyed by the event's own id, when the Russian Wikipedia extract pass resolved one", (t) => {
  stubRawFiles(t, {
    'events-curated-enriched.raw.json': {
      events: [
        {
          id: 'Q2',
          name: 'Peloponnesian War',
          category: 'war',
          sitelinks: 80,
          wikipediaUrl: 'https://en.wikipedia.org/wiki/Peloponnesian_War',
          articleUrls: {},
          countries: [],
          year: -431,
          endYear: -404,
        },
      ],
    },
    'events-image-attribution.raw.json': {},
    'events-pageviews.raw.json': {},
    'events-wikipedia-extracts.raw.json': {},
    'events-wikipedia-extracts.ru.raw.json': {
      Q2: 'Война между Афинами и Спартой.',
    },
  });

  const [event] = transformEvents();

  assert.equal(event?.descriptionRu, 'Война между Афинами и Спартой.');
});

test('transformEvents passes through nameRu/taglineRu when the enrichment file resolved them', (t) => {
  stubRawFiles(t, {
    'events-curated-enriched.raw.json': {
      events: [
        {
          id: 'Q6534',
          name: 'French Revolution',
          nameRu: 'Великая французская революция',
          category: 'revolution',
          sitelinks: 193,
          wikipediaUrl: 'https://en.wikipedia.org/wiki/French_Revolution',
          articleUrls: {},
          countries: [],
          tagline: 'period of political and societal change in France',
          taglineRu: 'период политических и социальных потрясений во Франции',
          year: 1789,
          endYear: 1799,
        },
      ],
    },
    'events-image-attribution.raw.json': {},
    'events-pageviews.raw.json': {},
    'events-wikipedia-extracts.raw.json': {},
    'events-wikipedia-extracts.ru.raw.json': {},
  });

  const [event] = transformEvents();

  assert.equal(event?.labelRu, 'Великая французская революция');
  assert.equal(
    event?.taglineRu,
    'период политических и социальных потрясений во Франции',
  );
});

test("transformEvents leaves labelRu/taglineRu undefined when the enrichment pass didn't resolve a Russian value", (t) => {
  stubRawFiles(t, {
    'events-curated-enriched.raw.json': {
      events: [
        {
          id: 'Q2',
          name: 'Peloponnesian War',
          category: 'war',
          sitelinks: 80,
          wikipediaUrl: 'https://en.wikipedia.org/wiki/Peloponnesian_War',
          articleUrls: {},
          countries: [],
          year: -431,
          endYear: -404,
        },
      ],
    },
    'events-image-attribution.raw.json': {},
    'events-pageviews.raw.json': {},
    'events-wikipedia-extracts.raw.json': {},
    'events-wikipedia-extracts.ru.raw.json': {},
  });

  const [event] = transformEvents();

  assert.equal(event?.labelRu, undefined);
  assert.equal(event?.taglineRu, undefined);
});

test('transformEvents uses fameSitelinks over sitelinks when present and leaves missing tagline undefined for Output to drop', (t) => {
  stubRawFiles(t, {
    'events-curated-enriched.raw.json': {
      events: [
        {
          id: 'Q6',
          name: 'Some Obscure Invention',
          year: 1900,
          category: 'science-theory',
          sitelinks: 40,
          fameSitelinks: 120,
          wikipediaUrl: 'https://en.wikipedia.org/wiki/Some_Obscure_Invention',
          articleUrls: {},
          countries: [],
        },
      ],
    },
    'events-image-attribution.raw.json': {},
    'events-pageviews.raw.json': { Q6: 9_000_000 },
    'events-wikipedia-extracts.raw.json': {},
    'events-wikipedia-extracts.ru.raw.json': {},
  });

  const [event] = transformEvents();

  assert.equal(event?.tagline, undefined);
  assert.equal(
    event?.fameScore,
    computeFameScore({ sitelinks: 120, pageviews: 9_000_000 }),
  );
});

test("transformPeople passes through tagline and description, keyed by the person's Wikidata QID (wd_id)", (t) => {
  stubRawFiles(t, {
    'people-pantheon.raw.csv': pantheonCsv(pantheonRow()),
    'people-taglines.raw.json': {
      head: { vars: ['person', 'tagline', 'image'] },
      results: {
        bindings: [
          {
            person: {
              type: 'uri',
              value: 'http://www.wikidata.org/entity/Q935',
            },
            tagline: {
              type: 'literal',
              'xml:lang': 'en',
              value: 'English physicist and mathematician',
            },
          },
        ],
      },
    },
    'people-image-attribution.raw.json': {},
    'people-wikipedia-extracts.raw.json': {
      Q935: 'Sir Isaac Newton was an English mathematician, physicist, and astronomer.',
    },
    'people-wikipedia-extracts.ru.raw.json': {},
  });

  const [person] = transformPeople();

  assert.equal(person?.tagline, 'English physicist and mathematician');
  assert.equal(
    person?.description,
    'Sir Isaac Newton was an English mathematician, physicist, and astronomer.',
  );
});

test("transformPeople sources name/nameRu from the Wikidata label enrichment, not Pantheon's own CSV name column", (t) => {
  stubRawFiles(t, {
    'people-pantheon.raw.csv': pantheonCsv(
      pantheonRow({ name: '"Isaac Newton (Pantheon snapshot)"' }),
    ),
    'people-taglines.raw.json': {
      head: {
        vars: ['person', 'nameEn', 'nameRu', 'tagline', 'taglineRu', 'image'],
      },
      results: {
        bindings: [
          {
            person: {
              type: 'uri',
              value: 'http://www.wikidata.org/entity/Q935',
            },
            nameEn: {
              type: 'literal',
              'xml:lang': 'en',
              value: 'Isaac Newton',
            },
            nameRu: {
              type: 'literal',
              'xml:lang': 'ru',
              value: 'Исаак Ньютон',
            },
            tagline: {
              type: 'literal',
              'xml:lang': 'en',
              value: 'English physicist and mathematician',
            },
          },
        ],
      },
    },
    'people-image-attribution.raw.json': {},
    'people-wikipedia-extracts.raw.json': {},
    'people-wikipedia-extracts.ru.raw.json': {},
  });

  const [person] = transformPeople();

  assert.equal(person?.name, 'Isaac Newton');
  assert.equal(person?.nameRu, 'Исаак Ньютон');
});

test("transformPeople leaves name undefined when the Wikidata label enrichment pass didn't resolve one for this QID", (t) => {
  stubRawFiles(t, {
    'people-pantheon.raw.csv': pantheonCsv(pantheonRow()),
    'people-taglines.raw.json': {
      head: { vars: ['person', 'tagline'] },
      results: { bindings: [] },
    },
    'people-image-attribution.raw.json': {},
    'people-wikipedia-extracts.raw.json': {},
    'people-wikipedia-extracts.ru.raw.json': {},
  });

  const [person] = transformPeople();

  assert.equal(person?.name, undefined);
});

test("transformPeople leaves description undefined when no Wikipedia extract resolved for this person's QID", (t) => {
  stubRawFiles(t, {
    'people-pantheon.raw.csv': pantheonCsv(pantheonRow()),
    'people-taglines.raw.json': {
      head: { vars: ['person', 'tagline', 'image'] },
      results: {
        bindings: [
          {
            person: {
              type: 'uri',
              value: 'http://www.wikidata.org/entity/Q935',
            },
            tagline: {
              type: 'literal',
              'xml:lang': 'en',
              value: 'English physicist and mathematician',
            },
          },
        ],
      },
    },
    'people-image-attribution.raw.json': {},
    'people-wikipedia-extracts.raw.json': {},
    'people-wikipedia-extracts.ru.raw.json': {},
  });

  const [person] = transformPeople();

  assert.equal(person?.description, undefined);
});
