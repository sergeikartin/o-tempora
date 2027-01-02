import type {
  HistoricalEvent,
  MarkDataset,
  Person,
  Profile,
} from '@o-tempora/shared-types';
import { expect, test } from 'vitest';
import {
  buildProfileEnvironment,
  groupByField,
  groupByGeneration,
  selectCuratedEvents,
  stripTrailingYears,
} from './environment';

const LEONARDO_ENTITY = {
  entityType: 'person' as const,
  entity: {
    id: 'p-leo',
    slug: 'leonardo-da-vinci',
    name: 'Leonardo da Vinci',
    fameScore: 98,
    tagline: 'Italian Renaissance polymath (1452–1519)',
    occupationDomain: 'arts' as const,
    regionTags: ['southern-europe' as const],
    lifespan: { start: { year: 1452 }, end: { year: 1519 } },
    hasProfile: true,
  } satisfies Person,
};

const LEONARDO: Person = LEONARDO_ENTITY.entity;

const DATASET: MarkDataset = {
  people: [
    LEONARDO,
    {
      id: 'p-arch',
      slug: 'archimedes',
      name: 'Archimedes',
      fameScore: 95,
      tagline: 'Ancient Greek mathematician',
      occupationDomain: 'science-technology',
      regionTags: ['southern-europe'],
      lifespan: { start: { year: -286 }, end: { year: -211 } },
      hasProfile: true,
    },
    {
      id: 'p-verr',
      slug: 'andrea-del-verrocchio',
      name: 'Andrea del Verrocchio',
      fameScore: 84,
      tagline: 'Italian sculptor',
      occupationDomain: 'arts',
      regionTags: ['southern-europe'],
      lifespan: { start: { year: 1435 }, end: { year: 1488 } },
    },
    {
      id: 'p-mich',
      slug: 'michelangelo',
      name: 'Michelangelo',
      fameScore: 96,
      tagline: 'Italian sculptor and painter',
      occupationDomain: 'arts',
      regionTags: ['southern-europe'],
      lifespan: { start: { year: 1475 }, end: { year: 1564 } },
      hasProfile: true,
    },
    {
      id: 'p-col',
      slug: 'christopher-columbus',
      name: 'Christopher Columbus',
      fameScore: 94,
      tagline: 'Italian explorer',
      occupationDomain: 'exploration',
      regionTags: ['southern-europe'],
      lifespan: { start: { year: 1451 }, end: { year: 1506 } },
      hasProfile: true,
    },
    {
      id: 'p-distant',
      slug: 'babur',
      name: 'Babur',
      fameScore: 86,
      tagline: 'Founder of the Mughal Empire',
      occupationDomain: 'institutions',
      regionTags: ['central-asia'],
      lifespan: { start: { year: 1483 }, end: { year: 1530 } },
      hasProfile: true,
    },
    {
      id: 'p-gal',
      slug: 'galileo-galilei',
      name: 'Galileo Galilei',
      fameScore: 97,
      tagline: 'Italian astronomer',
      occupationDomain: 'science-technology',
      regionTags: ['southern-europe'],
      lifespan: { start: { year: 1564 }, end: { year: 1642 } },
      hasProfile: true,
    },
  ],
  events: [
    {
      id: 'c-it-wars',
      slug: 'italian-wars',
      name: 'Italian Wars',
      fameScore: 88,
      tagline: 'Series of conflicts in Italy',
      categoryGroup: 'conflicts',
      regionTags: ['southern-europe'],
      period: { start: { year: 1494 }, end: { year: 1559 } },
    },
    {
      id: 'c-sub',
      slug: 'battle-of-marignano',
      name: 'Battle of Marignano',
      fameScore: 76,
      tagline: 'Battle of the Italian Wars',
      categoryGroup: 'conflicts',
      regionTags: ['southern-europe'],
      at: { year: 1515 },
    },
    {
      id: 'm-print',
      slug: 'gutenberg-bible',
      name: 'Gutenberg Bible',
      fameScore: 92,
      tagline: 'First major book printed with movable type',
      categoryGroup: 'science-innovation',
      regionTags: ['western-europe'],
      at: { year: 1455 },
    },
  ],
};

const PROFILE: Profile = {
  overview: 'Leonardo was a **Renaissance** polymath.',
  keyMoments: [
    {
      date: 'c. 1494–1498',
      period: {
        start: { year: 1494, approximate: true },
        end: { year: 1498, approximate: true },
      },
      title: 'The Last Supper',
      text: 'Painted in Milan.',
    },
    {
      date: '1516',
      at: { year: 1516 },
      title: 'Move to France',
      text: 'Entered the service of Francis I.',
    },
  ],
  interestingFacts: [{ text: 'Wrote in mirror script.', isLegend: false }],
  connections: [
    {
      slug: 'michelangelo',
      name: 'Michelangelo',
      lane: 'people',
      reason: 'Rival in Florence.',
    },
    {
      slug: 'archimedes',
      name: 'Archimedes',
      lane: 'people',
      reason: 'Studied his treatises.',
    },
    {
      slug: 'italian-wars',
      name: 'Italian Wars',
      lane: 'events',
      reason: 'Drove him out of Milan.',
    },
  ],
  backlinks: [
    {
      slug: 'michelangelo',
      name: 'Michelangelo',
      lane: 'people',
      reason: 'Competed for the same hall.',
    },
    {
      slug: 'galileo-galilei',
      name: 'Galileo Galilei',
      lane: 'people',
      reason: 'Continued empirical observation.',
    },
  ],
  wikipediaUrl: 'https://en.wikipedia.org/wiki/Leonardo_da_Vinci',
};

test('buildProfileEnvironment uses build-time moment years and merges outgoing + incoming backlinks', () => {
  const env = buildProfileEnvironment(LEONARDO_ENTITY, PROFILE, DATASET);

  expect(env.keyMoments).toHaveLength(2);
  expect(env.keyMoments[0]).toMatchObject({
    date: '~1494–1498',
    startYear: 1494,
    endYear: 1498,
    startApproximate: true,
    endApproximate: true,
    isSpan: true,
  });
  expect(env.keyMoments[1]).toMatchObject({
    startYear: 1516,
    endYear: 1516,
    isSpan: false,
  });
  expect(env.keyMoments[1]?.startApproximate).toBeUndefined();

  // Before / After non-contemporary connections
  expect(env.connections.peopleBefore.map((c) => c.slug)).toEqual([
    'archimedes',
  ]);
  expect(env.connections.peopleAfter.map((c) => c.slug)).toEqual([
    'galileo-galilei',
  ]);

  // Mutual connection on Michelangelo prefers outgoing reason
  const mich = env.contemporaries.find((c) => c.person.slug === 'michelangelo');
  expect(mich?.connection?.reason).toBe('Rival in Florence.');
});

test('groupByGeneration ranks connections, curated profiles, and overview peers seamlessly and preserves all connections past band limits', () => {
  const env = buildProfileEnvironment(LEONARDO_ENTITY, PROFILE, DATASET);

  const groups = groupByGeneration(env.contemporaries);
  // Unprofiled Andrea del Verrocchio is blended in automatically in elders
  expect(groups.find((g) => g.bucket === 'elders')?.items[0]?.person.slug).toBe(
    'andrea-del-verrocchio',
  );
  expect(groups.find((g) => g.bucket === 'peers')?.items[0]?.person.slug).toBe(
    'christopher-columbus',
  );
  // Connected Michelangelo is pinned first in rising ahead of Babur
  expect(
    groups.find((g) => g.bucket === 'rising')?.items.map((p) => p.person.slug),
  ).toEqual(['michelangelo', 'babur']);

  // Tight band limit trims non-connected peers while keeping every connection
  const capped = groupByGeneration(env.contemporaries, 1);
  expect(
    capped.find((g) => g.bucket === 'rising')?.items.map((p) => p.person.slug),
  ).toEqual(['michelangelo']);
});

test('selectCuratedEvents pins direct connections and sorts chronologically', () => {
  const env = buildProfileEnvironment(LEONARDO_ENTITY, PROFILE, DATASET);

  const curated = selectCuratedEvents(env.events, 12);
  expect(curated.map((e) => e.slug)).toEqual([
    'gutenberg-bible',
    'italian-wars',
    'battle-of-marignano',
  ]);

  // Limit of 1 still preserves the direct connection
  const tight = selectCuratedEvents(env.events, 1);
  expect(tight.map((e) => e.slug)).toEqual(['italian-wars']);
});

test('stripTrailingYears removes parenthesized lifespan years from taglines', () => {
  expect(stripTrailingYears('Italian Renaissance polymath (1452–1519)')).toBe(
    'Italian Renaissance polymath',
  );
  expect(stripTrailingYears('Ancient Greek philosopher')).toBe(
    'Ancient Greek philosopher',
  );
});

test('buildProfileEnvironment frames point-in-time Events with a 30-year contextual window and omits age labels', () => {
  const gutenberg = DATASET.events[2];
  expect(gutenberg).toBeDefined();
  if (!gutenberg) return;
  const msProfile: Profile = {
    overview: 'First printed Bible.',
    keyMoments: [
      {
        date: '1455',
        at: { year: 1455 },
        title: 'First edition',
        text: 'Printed in Mainz.',
      },
    ],
    interestingFacts: [],
    connections: [],
    wikipediaUrl: 'https://en.wikipedia.org/wiki/Gutenberg_Bible',
  };

  const env = buildProfileEnvironment(
    { entityType: 'event', entity: gutenberg },
    msProfile,
    DATASET,
  );
  expect(env.subjectType).toBe('event');
  expect(env.isPoint).toBe(true);
  expect(env.timelineEndYear - env.timelineStartYear).toBeGreaterThanOrEqual(
    30,
  );
  expect(env.keyMoments[0]?.ageLabel).toBeNull();
  expect(
    env.contemporaries.some((p) => p.person.slug === 'leonardo-da-vinci'),
  ).toBe(true);
  expect(env.contemporaries[0]?.overlapAgeLabel).toBeNull();
  // Self is excluded from World Events
  expect(env.events.some((e) => e.slug === 'gutenberg-bible')).toBe(false);
});

test('buildProfileEnvironment includes overlapping events for conflict-group Event subjects and groups people by field', () => {
  const italianWars = DATASET.events[0];
  expect(italianWars).toBeDefined();
  if (!italianWars) return;
  const conflictProfile: Profile = {
    overview: 'Wars across Italy.',
    keyMoments: [
      {
        date: '1494',
        at: { year: 1494 },
        title: 'French invasion',
        text: 'Charles VIII crossed the Alps.',
      },
    ],
    interestingFacts: [],
    connections: [],
    wikipediaUrl: 'https://en.wikipedia.org/wiki/Italian_Wars',
  };

  const env = buildProfileEnvironment(
    { entityType: 'event', entity: italianWars },
    conflictProfile,
    DATASET,
  );
  expect(env.subjectType).toBe('event');

  const relevant = selectCuratedEvents(env.events, 12);
  expect(relevant.some((e) => e.slug === 'battle-of-marignano')).toBe(true);

  const fields = groupByField(env.contemporaries);
  expect(fields.some((g) => g.domain === 'arts')).toBe(true);
});

test('buildProfileEnvironment omits age labels for posthumous moments and ignores far-posthumous moments in timeline bounds', () => {
  const profileWithPosthumous: Profile = {
    ...PROFILE,
    keyMoments: [
      {
        date: '1516',
        at: { year: 1516 },
        title: 'Move to France',
        text: 'Entered the service of Francis I.',
      },
      {
        date: '1526',
        at: { year: 1526 },
        title: 'Early posthumous edition',
        text: 'Published 7 years after death.',
      },
      {
        date: '1710',
        at: { year: 1710 },
        title: 'Centuries-later rediscovery',
        text: 'Rediscovered nearly 200 years after death.',
      },
    ],
  };

  const env = buildProfileEnvironment(
    LEONARDO_ENTITY,
    profileWithPosthumous,
    DATASET,
  );

  // Near-lifespan posthumous moment (+7y) still fits in timeline, but far-posthumous (+191y) does not stretch it
  expect(env.timelineStartYear).toBe(1452);
  expect(env.timelineEndYear).toBe(1526);

  // In-life moment has an age label; posthumous moments do not
  expect(env.keyMoments[0]?.ageLabel).toBe('Age 64');
  expect(env.keyMoments[1]?.ageLabel).toBeNull();
  expect(env.keyMoments[2]?.ageLabel).toBeNull();
});

test('buildProfileEnvironment caps far-removed legacy Key Moments on Events so unrelated centuries do not flood World Events', () => {
  const mahabharata: HistoricalEvent = {
    id: 'm-maha',
    slug: 'mahabharata',
    name: 'Mahabharata',
    fameScore: 86,
    tagline: 'Ancient Sanskrit epic',
    categoryGroup: 'social-culture',
    regionTags: [],
    at: { year: 400, approximate: true },
    hasProfile: true,
  };
  const datasetWithEras: MarkDataset = {
    people: [],
    events: [
      {
        id: 'c-rome-410',
        slug: '410-sack-of-rome',
        name: '410 sack of Rome',
        fameScore: 68,
        tagline: 'Visigothic sack of Rome',
        categoryGroup: 'conflicts',
        regionTags: ['southern-europe'],
        at: { year: 410 },
      },
      {
        id: 'c-ww2',
        slug: 'world-war-ii',
        name: 'World War II',
        fameScore: 97,
        tagline: 'Global conflict',
        categoryGroup: 'conflicts',
        regionTags: [],
        period: { start: { year: 1939 }, end: { year: 1945 } },
      },
      mahabharata,
      {
        id: 'm-armenian',
        slug: 'armenian-alphabet',
        name: 'Armenian alphabet',
        fameScore: 76,
        tagline: 'Alphabet created c. 405',
        categoryGroup: 'social-culture',
        regionTags: ['western-asia'],
        at: { year: 405 },
      },
      {
        id: 'm-trinity',
        slug: 'first-nuclear-weapon',
        name: 'First nuclear weapon',
        fameScore: 90,
        tagline: '1945 first detonation',
        categoryGroup: 'science-innovation',
        regionTags: ['northern-america'],
        at: { year: 1945 },
      },
    ],
  };
  const mahaProfile: Profile = {
    overview: 'Ancient Sanskrit epic.',
    keyMoments: [
      {
        date: 'c. 400 BCE',
        at: { year: -399, approximate: true },
        title: 'First external mentions',
        text: 'Early references.',
      },
      {
        date: 'c. 400',
        at: { year: 400, approximate: true },
        title: 'Consolidation under the Guptas',
        text: 'Classic form.',
      },
      {
        date: '1919–1966',
        period: { start: { year: 1919 }, end: { year: 1966 } },
        title: 'The Pune critical edition',
        text: 'Modern scholarly edition.',
      },
    ],
    interestingFacts: [],
    connections: [],
    wikipediaUrl: 'https://en.wikipedia.org/wiki/Mahabharata',
  };

  const env = buildProfileEnvironment(
    { entityType: 'event', entity: mahabharata },
    mahaProfile,
    datasetWithEras,
  );

  // Far-off moments (-399 and 1919..1966) do not stretch the 30-year contextual window around 400
  expect(env.timelineStartYear).toBe(385);
  expect(env.timelineEndYear).toBe(415);
  expect(env.events.map((e) => e.slug)).toEqual([
    'armenian-alphabet',
    '410-sack-of-rome',
  ]);

  // Directly connected off-window events are still preserved (without letting unrelated events in)
  const connectedEnv = buildProfileEnvironment(
    { entityType: 'event', entity: mahabharata },
    {
      ...mahaProfile,
      connections: [
        {
          slug: 'first-nuclear-weapon',
          name: 'First nuclear weapon',
          lane: 'events',
          reason: 'Oppenheimer recalled the Bhagavad Gita after Trinity.',
        },
      ],
    },
    datasetWithEras,
  );
  expect(connectedEnv.timelineStartYear).toBe(385);
  expect(connectedEnv.timelineEndYear).toBe(415);
  expect(connectedEnv.events.map((e) => e.slug)).toEqual([
    'armenian-alphabet',
    '410-sack-of-rome',
    'first-nuclear-weapon',
  ]);
});

test('buildProfileEnvironment preserves out-of-lifespan connected events for People with null ageLabel and keeps near-era moments on Events', () => {
  const datasetWithPosthumousEvent: MarkDataset = {
    ...DATASET,
    events: [
      ...DATASET.events,
      {
        id: 'm-future',
        slug: 'posthumous-event',
        name: 'Posthumous Event',
        fameScore: 80,
        tagline: 'Happened long after death',
        categoryGroup: 'social-culture',
        regionTags: ['southern-europe'],
        at: { year: 1800 },
      },
    ],
  };

  const personEnv = buildProfileEnvironment(
    LEONARDO_ENTITY,
    {
      ...PROFILE,
      connections: [
        ...PROFILE.connections,
        {
          slug: 'posthumous-event',
          name: 'Posthumous Event',
          lane: 'events',
          reason: 'Later legacy event.',
        },
      ],
    },
    datasetWithPosthumousEvent,
  );
  const posthumous = personEnv.events.find(
    (e) => e.slug === 'posthumous-event',
  );
  expect(posthumous).toBeDefined();
  expect(posthumous?.ageLabel).toBeNull();
  expect(posthumous?.connection?.reason).toBe('Later legacy event.');

  // Near-era Event Key Moments within ±30y (e.g. Berlin Wall 1961 -> 1989) still frame the window
  const wall: HistoricalEvent = {
    id: 'm-wall',
    slug: 'berlin-wall',
    name: 'Berlin Wall',
    fameScore: 92,
    tagline: 'Divided Berlin',
    categoryGroup: 'social-culture',
    regionTags: ['western-europe'],
    at: { year: 1961 },
  };
  const wallEnv = buildProfileEnvironment(
    { entityType: 'event', entity: wall },
    {
      overview: 'Divided Berlin.',
      keyMoments: [
        { date: '1961', at: { year: 1961 }, title: 'Built', text: 'Erected.' },
        { date: '1989', at: { year: 1989 }, title: 'Fall', text: 'Opened.' },
      ],
      interestingFacts: [],
      connections: [],
      wikipediaUrl: 'https://en.wikipedia.org/wiki/Berlin_Wall',
    },
    { people: [], events: [wall] },
  );
  expect(wallEnv.timelineStartYear).toBeLessThanOrEqual(1961);
  expect(wallEnv.timelineEndYear).toBeGreaterThanOrEqual(1989);
});

test('buildProfileEnvironment omits backdrop polities/eras from World Events unless explicitly connected', () => {
  const ottoman: HistoricalEvent = {
    id: 'e-ottoman',
    slug: 'ottoman-empire',
    name: 'Ottoman Empire',
    fameScore: 96,
    tagline: 'Transcontinental empire',
    categoryGroup: 'social-culture',
    regionTags: ['western-asia'],
    period: { start: { year: 1299 }, end: { year: 1922 } },
    isBackdrop: true,
  };
  const renaissance: HistoricalEvent = {
    id: 'e-renaissance',
    slug: 'renaissance',
    name: 'Renaissance',
    fameScore: 98,
    tagline: 'European cultural movement',
    categoryGroup: 'social-culture',
    regionTags: ['southern-europe'],
    period: { start: { year: 1300 }, end: { year: 1600 } },
    isBackdrop: true,
  };
  const ds: MarkDataset = {
    people: DATASET.people,
    events: [...DATASET.events, ottoman, renaissance],
  };

  // Unlinked Ottoman Empire is omitted, while explicitly connected Renaissance is kept
  const env = buildProfileEnvironment(
    LEONARDO_ENTITY,
    {
      ...PROFILE,
      connections: [
        ...PROFILE.connections,
        {
          slug: 'renaissance',
          name: 'Renaissance',
          lane: 'events',
          reason: 'Defining polymath of the Italian High Renaissance.',
        },
      ],
    },
    ds,
  );
  expect(env.events.some((e) => e.slug === 'ottoman-empire')).toBe(false);
  expect(env.events.some((e) => e.slug === 'renaissance')).toBe(true);

  // When a backdrop polity itself is the subject, discrete overlapping events appear normally
  const ottomanEnv = buildProfileEnvironment(
    { entityType: 'event', entity: ottoman },
    {
      overview: 'Transcontinental empire.',
      keyMoments: [],
      interestingFacts: [],
      connections: [],
      wikipediaUrl: 'https://en.wikipedia.org/wiki/Ottoman_Empire',
    },
    ds,
  );
  expect(ottomanEnv.events.some((e) => e.slug === 'gutenberg-bible')).toBe(
    true,
  );
  expect(ottomanEnv.events.some((e) => e.slug === 'renaissance')).toBe(false);
});
