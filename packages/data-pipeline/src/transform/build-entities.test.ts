import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  buildEvents,
  buildPeople,
  capitalizeInitial,
} from './build-entities.ts';
import type { TaggedEvent, TaggedPerson } from './index.ts';

function taggedPerson(overrides: Partial<TaggedPerson> = {}): TaggedPerson {
  return {
    id: '14627',
    wdId: 'Q935',
    name: 'Ada Lovelace',
    slug: 'Ada_Lovelace',
    occupation: 'MATHEMATICIAN',
    hpi: 85,
    bplaceCountry: 'United Kingdom',
    dplaceCountry: 'United Kingdom',
    birthyear: 1815,
    alive: true,
    tagline: 'English mathematician',
    wikipediaUrl: 'https://en.wikipedia.org/wiki/Ada_Lovelace',
    occupationDomain: 'science-technology',
    regionTags: ['northern-europe'],
    ...overrides,
  };
}

function taggedEvent(overrides: Partial<TaggedEvent> = {}): TaggedEvent {
  return {
    id: 'Q2',
    label: 'Peloponnesian War',
    sitelinks: 80,
    fameScore: 52,
    article: 'https://en.wikipedia.org/wiki/Peloponnesian_War',
    tagline: 'war fought between Athens and Sparta',
    year: -431,
    endYear: -404,
    category: 'war',
    regionTags: [],
    ...overrides,
  };
}

test('buildPeople builds lifespan.start/end from birthyear/deathyear, with month when present', () => {
  const { people } = buildPeople([
    taggedPerson({
      birthyear: 1815,
      birthmonth: 12,
      deathyear: 1852,
      deathmonth: 11,
    }),
  ]);
  assert.deepEqual(people[0]?.lifespan, {
    start: { year: 1815, month: 12 },
    end: { year: 1852, month: 11 },
  });
});

test('buildPeople leaves lifespan.end undefined (still alive) when deathyear is absent but Pantheon confirms alive', () => {
  const { people } = buildPeople([
    taggedPerson({ deathyear: undefined, alive: true }),
  ]);
  assert.equal(people[0]?.lifespan.end, undefined);
});

test("buildPeople drops a person with no deathyear whom Pantheon doesn't mark alive (unknown death date, not ongoing)", () => {
  const rows = [taggedPerson({ deathyear: undefined, alive: false })];
  const { people, report } = buildPeople(rows);
  assert.equal(people.length, 0);
  assert.equal(report.reasons['no deathyear and not confirmed alive'], 1);
});

test('buildPeople drops a person whose birth-to-death span exceeds a plausible human lifespan', () => {
  const rows = [taggedPerson({ id: '347334', birthyear: 2, deathyear: 1912 })];
  const { people, report } = buildPeople(rows);
  assert.equal(people.length, 0);
  assert.equal(report.reasons['implausible lifespan'], 1);
});

test('buildPeople drops a person whose death year precedes their birth year', () => {
  const rows = [taggedPerson({ id: '99', birthyear: 1900, deathyear: 1850 })];
  const { people } = buildPeople(rows);
  assert.equal(people.length, 0);
});

test('buildPeople keeps a person with a plausible lifespan, including one near the real-world max', () => {
  const rows = [taggedPerson({ id: '100', birthyear: 1875, deathyear: 1997 })]; // 122 years
  const { people } = buildPeople(rows);
  assert.equal(people.length, 1);
});

test('buildPeople marks BCE dates without a month as approximate', () => {
  const { people } = buildPeople([
    taggedPerson({
      id: '13633',
      birthyear: -799,
      birthmonth: undefined,
      deathyear: -749,
      deathmonth: undefined,
    }),
    taggedPerson({
      id: '1',
      birthyear: -99,
      birthmonth: 7,
      deathyear: -43,
      deathmonth: 3,
    }),
  ]);
  assert.deepEqual(people[0]?.lifespan, {
    start: { year: -799, approximate: true },
    end: { year: -749, approximate: true },
  });
  assert.deepEqual(people[1]?.lifespan, {
    start: { year: -99, month: 7 },
    end: { year: -43, month: 3 },
  });
});

test('buildEvents drops reversed date ranges', () => {
  const conflictResult = buildEvents([
    taggedEvent({ id: 'Q99', year: 1940, endYear: 1939 }),
  ]);
  assert.equal(conflictResult.events.length, 0);
  assert.equal(conflictResult.report.reasons['implausible date range'], 1);

  const otherResult = buildEvents([
    taggedEvent({
      id: 'Q599141',
      category: 'medicine-health',
      year: 165,
      endYear: 1,
    }),
  ]);
  assert.equal(otherResult.events.length, 0);
  assert.equal(otherResult.report.reasons['implausible date range'], 1);
});

test('buildPeople drops a person with no mappable occupation domain', () => {
  const rows = [taggedPerson({ occupationDomain: undefined })];
  const { people, report } = buildPeople(rows);
  assert.equal(people.length, 0);
  assert.equal(report.reasons['no mappable occupation domain'], 1);
});

test('buildPeople drops a person with no tagline', () => {
  const rows = [taggedPerson({ tagline: undefined })];
  const { people, report } = buildPeople(rows);
  assert.equal(people.length, 0);
  assert.equal(report.reasons['missing tagline'], 1);
});

test('buildPeople maps fameScore directly from hpi', () => {
  const { people } = buildPeople([taggedPerson({ hpi: 92.5 })]);
  assert.equal(people[0]?.fameScore, 92.5);
});

test('buildPeople passes through image/imageAttribution when present', () => {
  const { people } = buildPeople([
    taggedPerson({
      image: 'https://commons.wikimedia.org/wiki/Special:FilePath/X.jpg',
      imageAttribution: 'X, via Wikimedia Commons',
    }),
  ]);
  assert.equal(
    people[0]?.image,
    'https://commons.wikimedia.org/wiki/Special:Redirect/file/X.jpg',
  );
  assert.equal(people[0]?.imageAttribution, 'X, via Wikimedia Commons');
});

test('buildPeople omits image/imageAttribution entirely (not undefined-valued keys) when absent', () => {
  const { people } = buildPeople([
    taggedPerson({ image: undefined, imageAttribution: undefined }),
  ]);
  assert.equal('image' in (people[0] as object), false);
  assert.equal('imageAttribution' in (people[0] as object), false);
});

test("buildPeople drops a person with no name (the Wikidata label enrichment pass couldn't resolve one)", () => {
  const rows = [taggedPerson({ name: undefined })];
  const { people, report } = buildPeople(rows);
  assert.equal(people.length, 0);
  assert.equal(report.reasons['missing name'], 1);
});

test('buildPeople uses the Russian name/tagline when lang is ru and a Russian value resolved, and falls back to English otherwise', () => {
  const ru = buildPeople(
    [
      taggedPerson({
        name: 'Ada Lovelace',
        nameRu: 'Ада Лавлейс',
        tagline: 'English mathematician',
        taglineRu: 'английский математик',
      }),
    ],
    'ru',
  );
  assert.equal(ru.people[0]?.name, 'Ада Лавлейс');
  assert.equal(ru.people[0]?.tagline, 'Английский математик');

  const ruFallback = buildPeople(
    [taggedPerson({ nameRu: undefined, taglineRu: undefined })],
    'ru',
  );
  assert.equal(ruFallback.people[0]?.name, 'Ada Lovelace');
  assert.equal(ruFallback.people[0]?.tagline, 'English mathematician');
});

test('buildEvents folds curated category into categoryGroup and builds period vs point from endYear', () => {
  const { events } = buildEvents([
    taggedEvent({
      id: 'Q3',
      category: 'revolution',
      year: 1789,
      endYear: 1799,
    }),
    taggedEvent({
      id: 'Q5',
      label: 'Penicillin',
      article: 'https://en.wikipedia.org/wiki/Penicillin',
      tagline: '1928 discovery of the antibiotic',
      category: 'medicine-health',
      regionTags: ['western-europe'],
      year: 1928,
      endYear: undefined,
    }),
  ]);
  const [rev, pen] = events;
  assert.ok(rev && 'period' in rev);
  assert.equal(rev.categoryGroup, 'conflicts');
  assert.deepEqual(rev.period, {
    start: { year: 1789 },
    end: { year: 1799 },
  });
  assert.deepEqual(pen, {
    id: 'Q5',
    name: 'Penicillin',
    at: { year: 1928 },
    categoryGroup: 'science-innovation',
    regionTags: ['western-europe'],
    fameScore: 52,
    tagline: '1928 discovery of the antibiotic',
    wikipediaUrl: 'https://en.wikipedia.org/wiki/Penicillin',
  });
});

test('buildEvents drops rows missing date, tagline, wikipediaUrl, or sitelinks', () => {
  const noDate = buildEvents([
    taggedEvent({ year: undefined, endYear: undefined }),
  ]);
  assert.equal(noDate.events.length, 0);
  assert.equal(noDate.report.reasons['missing date'], 1);

  const noTagline = buildEvents([taggedEvent({ tagline: undefined })]);
  assert.equal(noTagline.events.length, 0);
  assert.equal(noTagline.report.reasons['missing tagline'], 1);

  const noArticle = buildEvents([taggedEvent({ article: undefined })]);
  assert.equal(noArticle.events.length, 0);
  assert.equal(noArticle.report.reasons['missing Wikipedia article'], 1);

  const noSitelinks = buildEvents([
    taggedEvent({ sitelinks: 0, fameScore: 12 }),
  ]);
  assert.equal(noSitelinks.events.length, 0);
  assert.equal(
    noSitelinks.report.reasons['missing sitelinks (enrichment failed)'],
    1,
  );
});

test("buildEvents reads fameScore from the row's already-blended value, passes through images, and carries months", () => {
  const { events } = buildEvents([
    taggedEvent({
      id: 'Q3',
      sitelinks: 200,
      fameScore: 37,
      year: 1950,
      month: 6,
      endYear: 1953,
      endMonth: 7,
      image: 'https://commons.wikimedia.org/wiki/Special:FilePath/W.jpg',
      imageAttribution: 'W, via Wikimedia Commons',
    }),
    taggedEvent({
      id: 'Q4',
      year: 1863,
      month: 7,
      endYear: undefined,
      image: undefined,
      imageAttribution: undefined,
    }),
  ]);
  const [periodEntry, pointEntry] = events;
  assert.equal(periodEntry?.fameScore, 37);
  assert.equal(
    periodEntry?.image,
    'https://commons.wikimedia.org/wiki/Special:Redirect/file/W.jpg',
  );
  assert.equal(periodEntry?.imageAttribution, 'W, via Wikimedia Commons');
  assert.ok(periodEntry && 'period' in periodEntry);
  assert.deepEqual(periodEntry.period, {
    start: { year: 1950, month: 6 },
    end: { year: 1953, month: 7 },
  });
  assert.ok(pointEntry && 'at' in pointEntry);
  assert.deepEqual(pointEntry.at, { year: 1863, month: 7 });
  assert.equal('image' in (pointEntry as object), false);
  assert.equal('imageAttribution' in (pointEntry as object), false);
});

test('buildEvents resolves Russian name/tagline/description with English fallback and gates inclusion on English fields', () => {
  const rows = [
    taggedEvent({
      id: 'Q1',
      label: 'French Revolution',
      labelRu: 'Великая французская революция',
      tagline: 'revolution in France',
      taglineRu: 'революция во Франции',
      description: 'A revolution in France.',
      descriptionRu: 'Революция во Франции.',
    }),
    taggedEvent({
      id: 'Q2',
      label: '',
      labelRu: 'Что-то',
    }),
    taggedEvent({
      id: 'Q3',
      label: 'Peloponnesian War',
      labelRu: undefined,
      tagline: 'war fought between Athens and Sparta',
      taglineRu: undefined,
      description: 'A war in Greece.',
      descriptionRu: undefined,
    }),
  ];
  const en = buildEvents(rows, 'en');
  const ru = buildEvents(rows, 'ru');

  assert.deepEqual(
    en.events.map((e) => e.id),
    ['Q1', 'Q3'],
  );
  assert.deepEqual(
    ru.events.map((e) => e.id),
    ['Q1', 'Q3'],
  );
  assert.equal(en.events[0]?.name, 'French Revolution');
  assert.equal(en.events[0]?.tagline, 'Revolution in France');
  assert.equal(ru.events[0]?.name, 'Великая французская революция');
  assert.equal(ru.events[0]?.tagline, 'Революция во Франции');
  assert.equal(ru.events[0]?.description, 'Революция во Франции.');
  assert.equal(ru.events[1]?.name, 'Peloponnesian War');
  assert.equal(ru.events[1]?.tagline, 'War fought between Athens and Sparta');
  assert.equal(ru.events[1]?.description, 'A war in Greece.');
});

test('capitalizeInitial sentence-cases Latin and Cyrillic text while preserving camelCase and nobiliary/Arabic particles', () => {
  assert.equal(
    capitalizeInitial('город федерального значения Российской Федерации'),
    'Город федерального значения Российской Федерации',
  );
  assert.equal(capitalizeInitial('general relativity'), 'General relativity');
  assert.equal(
    capitalizeInitial('японо-китайская война'),
    'Японо-китайская война',
  );
  assert.equal(
    capitalizeInitial('1687 work by Isaac Newton'),
    '1687 work by Isaac Newton',
  );
  assert.equal(capitalizeInitial('iPhone'), 'iPhone');
  assert.equal(capitalizeInitial('mRNA vaccine'), 'mRNA vaccine');
  assert.equal(capitalizeInitial('al-Maʾmun'), 'al-Maʾmun');
  assert.equal(capitalizeInitial('trans-Saharan trade'), 'Trans-Saharan trade');
  assert.equal(
    capitalizeInitial('аз-Зубайр ибн аль-Аввам'),
    'аз-Зубайр ибн аль-Аввам',
  );
  assert.equal(capitalizeInitial('д’Артаньян'), 'д’Артаньян');
  assert.equal(capitalizeInitial(''), '');
});
