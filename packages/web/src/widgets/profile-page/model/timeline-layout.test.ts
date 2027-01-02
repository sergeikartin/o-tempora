import type { MarkDataset, Person, Profile } from '@o-tempora/shared-types';
import { expect, test } from 'vitest';
import { LANE_CAPTION_GUTTER_PX, LANE_PADDING_Y } from '../../../shared/config';
import { placeHorizontalMark } from '../../../shared/lib/timeline';
import { buildProfileEnvironment } from './environment';
import {
  EVENT_ROW_PITCH,
  layoutProfileTimeline,
  layoutProjectedConnection,
  TOP_ROW_PITCH,
} from './timeline-layout';

const LEONARDO: Person = {
  id: 'p-leo',
  slug: 'leonardo-da-vinci',
  name: 'Leonardo da Vinci',
  fameScore: 98,
  tagline: 'Italian Renaissance polymath',
  occupationDomain: 'arts',
  regionTags: ['southern-europe'],
  lifespan: { start: { year: 1452 }, end: { year: 1519 } },
  hasProfile: true,
};

const DATASET: MarkDataset = {
  people: [LEONARDO],
  events: [
    {
      id: 'c-hundred',
      slug: 'hundred-years-war',
      name: 'Hundred Years War',
      fameScore: 96,
      tagline: 'Long war before and into early life',
      categoryGroup: 'conflicts',
      regionTags: ['western-europe'],
      period: { start: { year: 1337 }, end: { year: 1453 } },
    },
    {
      id: 'c-italian',
      slug: 'italian-wars',
      name: 'Italian Wars',
      fameScore: 92,
      tagline: 'Long war extending past death',
      categoryGroup: 'conflicts',
      regionTags: ['southern-europe'],
      period: { start: { year: 1494 }, end: { year: 1559 } },
    },
    {
      id: 'c-local',
      slug: 'pazzi-conspiracy',
      name: 'Pazzi Conspiracy',
      fameScore: 80,
      tagline: 'Florentine plot',
      categoryGroup: 'conflicts',
      regionTags: ['southern-europe'],
      at: { year: 1478 },
    },
    {
      id: 'm-print',
      slug: 'gutenberg-bible',
      name: 'Gutenberg Bible',
      fameScore: 94,
      tagline: 'Movable type Bible',
      categoryGroup: 'science-innovation',
      regionTags: ['western-europe'],
      at: { year: 1455 },
    },
  ],
};

const PROFILE: Profile = {
  overview: 'Polymath.',
  keyMoments: [
    {
      date: '1495–1498',
      period: { start: { year: 1495 }, end: { year: 1498 } },
      title: 'The Last Supper',
      text: 'Painted in Milan.',
    },
    {
      date: '1496',
      at: { year: 1496 },
      title: 'Treatise on Painting',
      text: 'Overlapping moment in Milan.',
    },
    {
      date: '1710',
      at: { year: 1710 },
      title: 'Far posthumous rediscovery',
      text: 'Outside the timeline domain.',
    },
  ],
  interestingFacts: [],
  connections: [],
  wikipediaUrl: 'https://en.wikipedia.org/wiki/Leonardo_da_Vinci',
};

test('placeHorizontalMark flips labels to end-anchor near the right edge and clamps to leftEdge when narrow', () => {
  const leftEdge = LANE_CAPTION_GUTTER_PX + 10;
  const rightEdge = 600 - 14;

  // Point near right edge flips label to the left of the dot
  const flipped = placeHorizontalMark({
    rawX1: rightEdge - 10,
    rawX2: rightEdge - 10,
    allowPeriod: false,
    labelWidth: 120,
    pointRadius: 4,
    leftEdge,
    rightEdge,
    totalWidth: 600,
  });
  expect(flipped.labelAnchor).toBe('end');
  expect(flipped.labelX).toBeLessThan(flipped.x1);

  // Very narrow viewport falls back to leftEdge with start anchor
  const narrow = placeHorizontalMark({
    rawX1: leftEdge + 20,
    rawX2: leftEdge + 20,
    allowPeriod: false,
    labelWidth: 500,
    pointRadius: 4,
    leftEdge,
    rightEdge: leftEdge + 120,
    totalWidth: leftEdge + 134,
  });
  expect(narrow.labelAnchor).toBe('start');
  expect(narrow.labelX).toBe(leftEdge);
});

test('placeHorizontalMark bleeds overflowing period bars into the fade mask only when allowOverflowBleed is enabled', () => {
  const leftEdge = LANE_CAPTION_GUTTER_PX + 10;
  const totalWidth = 800;
  const rightEdge = totalWidth - 14;

  const bleeding = placeHorizontalMark({
    rawX1: -100,
    rawX2: totalWidth + 120,
    allowPeriod: true,
    labelWidth: 90,
    pointRadius: 4,
    leftEdge,
    rightEdge,
    totalWidth,
    allowOverflowBleed: true,
  });
  expect(bleeding.clipsLeft).toBe(true);
  expect(bleeding.clipsRight).toBe(true);
  expect(bleeding.x1).toBe(LANE_CAPTION_GUTTER_PX);
  expect(bleeding.x2).toBe(totalWidth);
  expect(bleeding.labelX).toBe(leftEdge + 10);

  const clamped = placeHorizontalMark({
    rawX1: -100,
    rawX2: totalWidth + 120,
    allowPeriod: true,
    labelWidth: 90,
    pointRadius: 4,
    leftEdge,
    rightEdge,
    totalWidth,
    allowOverflowBleed: false,
  });
  expect(clamped.clipsLeft).toBe(false);
  expect(clamped.clipsRight).toBe(false);
  expect(clamped.x1).toBe(leftEdge);
  expect(clamped.x2).toBe(rightEdge);
});

test('layoutProfileTimeline packs overlapping Key Moments into separate rows above the subject and omits out-of-domain moments', () => {
  const env = buildProfileEnvironment(
    { entityType: 'person', entity: LEONARDO },
    PROFILE,
    DATASET,
  );
  const layout = layoutProfileTimeline(env, env.events, 900);

  // Far-posthumous 1710 moment falls outside the padded domain and is excluded
  expect(layout.momentMarks.map((m) => m.moment.title)).toEqual([
    'The Last Supper',
    'Treatise on Painting',
  ]);
  // Overlapping 1495-1498 and 1496 moments stack into distinct rows (1 and 2) above row 0 subject
  expect(layout.momentMarks[0]?.row).toBe(1);
  expect(layout.momentMarks[1]?.row).toBe(2);
  expect(layout.subjectMark.isPeriod).toBe(true);
  expect(layout.subjectMark.labelY).toBeGreaterThan(
    layout.momentMarks[0]?.labelY ?? 0,
  );
  expect(layout.topLaneHeight).toBe(LANE_PADDING_Y * 2 + 3 * TOP_ROW_PITCH);
});

test('layoutProfileTimeline prioritizes World Events by relevanceScore and reports left/right overflow fog', () => {
  const env = buildProfileEnvironment(
    { entityType: 'person', entity: LEONARDO },
    PROFILE,
    DATASET,
  );
  const layout = layoutProfileTimeline(env, env.events, 900);

  // Hundred Years War (1337-1453) bleeds left; Italian Wars (1494-1559) bleeds right
  expect(layout.eventsOverflowLeft).toBe(true);
  expect(layout.eventsOverflowRight).toBe(true);

  const hundred = layout.eventMarks.find((m) => m.event.id === 'c-hundred');
  const italian = layout.eventMarks.find((m) => m.event.id === 'c-italian');
  expect(hundred?.x1).toBe(LANE_CAPTION_GUTTER_PX);
  expect(italian?.x2).toBe(900);
  // Highest-relevance event sits in row 0 closest to the YearAxis
  expect(hundred?.row).toBe(0);
  expect(layout.bottomLaneHeight).toBeGreaterThanOrEqual(
    LANE_PADDING_Y * 2 + EVENT_ROW_PITCH,
  );
});

test('layoutProjectedConnection returns null for non-contemporary connections and flags edge extensions for overflowing peers', () => {
  const env = buildProfileEnvironment(
    { entityType: 'person', entity: LEONARDO },
    PROFILE,
    DATASET,
  );
  const layout = layoutProfileTimeline(env, env.events, 900);

  expect(
    layoutProjectedConnection(
      {
        id: 'arch',
        name: 'Archimedes',
        color: '#000',
        startYear: -286,
        endYear: -211,
        spanLabel: '286–211 BCE',
        relationToLife: 'before',
      },
      layout.xScale,
      900,
      layout.subjectMark.lineY,
    ),
  ).toBeNull();

  const projected = layoutProjectedConnection(
    {
      id: 'mich',
      name: 'Michelangelo',
      color: '#c00',
      startYear: 1475,
      endYear: 1564,
      spanLabel: '1475–1564',
      relationToLife: 'during',
    },
    layout.xScale,
    900,
    layout.subjectMark.lineY,
  );
  expect(projected).not.toBeNull();
  expect(projected?.extendsLeft).toBe(false);
  expect(projected?.extendsRight).toBe(true);
  expect(projected?.x2).toBe(900);
});

test('layoutProfileTimeline preserves approximate flags on Key Moment points and spans and offsets approximate point labels', () => {
  const approxProfile: Profile = {
    ...PROFILE,
    keyMoments: [
      {
        date: 'c. 1470',
        at: { year: 1470, approximate: true },
        title: 'Approximate point',
        text: 'Single approximate year.',
      },
      {
        date: '1480',
        at: { year: 1480 },
        title: 'Exact point',
        text: 'Single exact year.',
      },
      {
        date: '1494–c. 1498',
        period: {
          start: { year: 1494 },
          end: { year: 1498, approximate: true },
        },
        title: 'Approximate end span',
        text: 'Exact start, approximate end.',
      },
    ],
  };

  const env = buildProfileEnvironment(
    { entityType: 'person', entity: LEONARDO },
    approxProfile,
    DATASET,
  );
  const layout = layoutProfileTimeline(env, env.events, 900);

  const approxPoint = layout.momentMarks.find(
    (m) => m.moment.title === 'Approximate point',
  );
  const exactPoint = layout.momentMarks.find(
    (m) => m.moment.title === 'Exact point',
  );
  const approxEndSpan = layout.momentMarks.find(
    (m) => m.moment.title === 'Approximate end span',
  );

  expect(approxPoint?.approxStart).toBe(true);
  expect(approxPoint?.approxEnd).toBe(false);
  expect(exactPoint?.approxStart).toBe(false);
  expect(approxEndSpan?.approxStart).toBe(false);
  expect(approxEndSpan?.approxEnd).toBe(true);
  // Approximate point label clears the right-hand approximate dots (28px vs 13px)
  expect((approxPoint?.labelX ?? 0) - (approxPoint?.x1 ?? 0)).toBeGreaterThan(
    (exactPoint?.labelX ?? 0) - (exactPoint?.x1 ?? 0),
  );
});

test('layoutProfileTimeline omits off-domain connected World Events from SVG marks', () => {
  const datasetWithFarEvent: MarkDataset = {
    ...DATASET,
    events: [
      ...DATASET.events,
      {
        id: 'm-far',
        slug: 'far-legacy',
        name: 'Far Legacy Event',
        fameScore: 95,
        tagline: 'Centuries later',
        categoryGroup: 'social-culture',
        regionTags: ['southern-europe'],
        at: { year: 1950 },
      },
    ],
  };
  const env = buildProfileEnvironment(
    { entityType: 'person', entity: LEONARDO },
    {
      ...PROFILE,
      connections: [
        {
          slug: 'far-legacy',
          name: 'Far Legacy Event',
          lane: 'events',
          reason: 'Later commemoration.',
        },
      ],
    },
    datasetWithFarEvent,
  );

  // Off-domain connected event stays in env.events, but is not plotted onto the timeline SVG
  expect(env.events.some((e) => e.id === 'm-far')).toBe(true);
  const layout = layoutProfileTimeline(env, env.events, 900);
  expect(layout.eventMarks.some((m) => m.event.id === 'm-far')).toBe(false);
  expect(layout.eventMarks.some((m) => m.event.id === 'c-italian')).toBe(true);
});
