import { expect, test } from 'vitest';
import { LANE_CAPTION_GUTTER_PX } from '../../shared/config';
import { today } from '../../shared/lib/date';
import type { HistoricalEvent, Person } from '../../shared/types';
import {
  buildPersonLayout,
  compactRows,
  computeRowAssignment,
  LANE_LEFT_FADE_PX,
  mapEvents,
  mapPeople,
  PINNED_LABEL_INSET_PX,
  pinnedLabelX,
} from './map-to-items';
import { buildXScale } from './options';

const person: Person = {
  id: 'Q868',
  slug: 'Q868',
  name: 'Aristotle',
  lifespan: { start: { year: -383 }, end: { year: -321 } },
  occupationDomain: 'humanities',
  regionTags: [],
  fameScore: 317,
  tagline: '4th-century BCE Classical Greek philosopher and polymath',
};

const personWithoutDeathYear: Person = {
  ...person,
  id: 'Q40939',
  name: 'Hesiod',
  lifespan: { start: { year: -750 }, end: undefined },
};

test('mapPeople maps a person with both years to an item with matching start/end', () => {
  const [item] = mapPeople([person]);
  expect(item?.id).toBe(person.id);
  expect(item?.name).toBe('Aristotle');
  expect(item?.startYear).toBe(-383);
  expect(item?.endYear).toBe(-321);
  expect(item?.occupationDomain).toBe('humanities');
  expect(item?.fameScore).toBe(317);
});

test('mapPeople falls back to today when lifespan.end is missing — still alive, not a collapsed bar', () => {
  const [item] = mapPeople([personWithoutDeathYear]);
  expect(item?.endYear).toBe(today());
});

const personWithMonths: Person = {
  ...person,
  id: 'Q1000',
  name: 'Someone',
  lifespan: { start: { year: 1900, month: 7 }, end: { year: 1980, month: 1 } },
};

test('mapPeople offsets startYear/endYear within their year when lifespan dates carry a month', () => {
  const [item] = mapPeople([personWithMonths]);
  expect(item?.startYear).toBeCloseTo(1900 + 6 / 12);
  expect(item?.endYear).toBe(1980);
});

const conflictWithEndYear: HistoricalEvent = {
  id: 'Q8214',
  slug: 'Q8214',
  name: 'Korean War',
  period: { start: { year: 1950 }, end: { year: 1953 } },
  categoryGroup: 'conflicts',
  regionTags: ['eastern-asia'],
  fameScore: 350,
  tagline: 'war on the Korean peninsula',
};

const conflictZeroWidth: HistoricalEvent = {
  ...conflictWithEndYear,
  id: 'Q166376',
  name: 'Six-Day War',
  period: { start: { year: 1967 }, end: { year: 1967 } },
};

const battle: HistoricalEvent = {
  id: 'Q217799',
  slug: 'Q217799',
  name: 'Battle of Megiddo',
  at: { year: -1457 },
  categoryGroup: 'conflicts',
  regionTags: ['northern-america'],
  fameScore: 250,
  tagline: 'ancient battle',
};

test('mapEvents maps a period Event to a range item (isPoint: false)', () => {
  const [item] = mapEvents([conflictWithEndYear]);
  expect(item?.isPoint).toBe(false);
  expect(item?.startYear).toBe(1950);
  expect(item?.endYear).toBe(1953);
  expect(item?.categoryGroup).toBe('conflicts');
  expect(item?.fameScore).toBe(350);
});

test('mapEvents widens a zero-width range Event (start === end) by one year', () => {
  const [item] = mapEvents([conflictZeroWidth]);
  expect(item?.isPoint).toBe(false);
  expect(item?.startYear).toBe(1967);
  expect(item?.endYear).toBe(1968);
});

test('mapEvents maps a point-in-time conflict Event to a point item', () => {
  const [item] = mapEvents([battle]);
  expect(item?.isPoint).toBe(true);
  expect(item?.startYear).toBe(-1457);
  expect(item?.endYear).toBe(-1457);
});

const conflictWithMonths: HistoricalEvent = {
  ...conflictWithEndYear,
  id: 'Q9000',
  name: 'Conflict with known months',
  period: { start: { year: 1950, month: 6 }, end: { year: 1953, month: 7 } },
};

test('mapEvents offsets startYear/endYear within their year when period dates carry a month', () => {
  const [item] = mapEvents([conflictWithMonths]);
  expect(item?.startYear).toBeCloseTo(1950 + 5 / 12);
  expect(item?.endYear).toBeCloseTo(1953 + 6 / 12);
});

const battleWithMonth: HistoricalEvent = {
  ...battle,
  id: 'Q9001',
  name: 'Battle with known month',
  at: { year: 1457, month: 4 },
};

test('mapEvents offsets a point Event within its year when at carries a month', () => {
  const [item] = mapEvents([battleWithMonth]);
  expect(item?.startYear).toBeCloseTo(1457 + 3 / 12);
  expect(item?.endYear).toBe(item?.startYear);
});

const printingPress: HistoricalEvent = {
  id: 'Q11042',
  slug: 'Q11042',
  name: 'Printing press',
  at: { year: 1440 },
  categoryGroup: 'science-innovation',
  regionTags: ['western-europe'],
  fameScore: 386,
  tagline: 'device for applying pressure to transfer ink onto paper',
};

test('mapEvents maps a science-innovation point Event to a point item at its at.year', () => {
  const [item] = mapEvents([printingPress]);
  expect(item?.id).toBe(printingPress.id);
  expect(item?.name).toBe('Printing press');
  expect(item?.startYear).toBe(1440);
  expect(item?.categoryGroup).toBe('science-innovation');
  expect(item?.fameScore).toBe(386);
});

const eventWithMonth: HistoricalEvent = {
  ...printingPress,
  id: 'Q9002',
  name: 'Event with known month',
  at: { year: 1440, month: 10 },
};

test('mapEvents offsets startYear within its year when at carries a month', () => {
  const [item] = mapEvents([eventWithMonth]);
  expect(item?.startYear).toBeCloseTo(1440 + 9 / 12);
});

const blackDeath: HistoricalEvent = {
  id: 'Q42005',
  slug: 'Q42005',
  name: 'Black Death',
  period: { start: { year: 1346 }, end: { year: 1353 } },
  categoryGroup: 'science-innovation',
  regionTags: ['western-europe'],
  fameScore: 84,
  tagline: '1346-1353 pandemic in Eurasia and North Africa',
};

test('mapEvents maps a period-shaped science-innovation Event to a range item (isPoint: false)', () => {
  const [item] = mapEvents([blackDeath]);
  expect(item?.isPoint).toBe(false);
  expect(item?.startYear).toBe(1346);
  expect(item?.endYear).toBe(1353);
});

test('mapEvents widens a zero-width science-innovation range Event (start === end) by one year', () => {
  const zeroWidth: HistoricalEvent = {
    ...blackDeath,
    id: 'Q9003',
    period: { start: { year: 1346 }, end: { year: 1346 } },
  };
  const [item] = mapEvents([zeroWidth]);
  expect(item?.isPoint).toBe(false);
  expect(item?.startYear).toBe(1346);
  expect(item?.endYear).toBe(1347);
});

test('computeRowAssignment gives two time-overlapping people different rows, the more famous one row 0', () => {
  const famous: Person = { ...person, id: 'Q-famous', fameScore: 999, row: 0 };
  const obscure: Person = { ...person, id: 'Q-obscure', fameScore: 1, row: 1 };
  const rows = computeRowAssignment([famous, obscure], []).personRowFor([
    'Q-famous',
    'Q-obscure',
  ]);
  expect(rows.get('Q-famous')).toBe(0);
  expect(rows.get('Q-obscure')).not.toBe(0);
});

test('computeRowAssignment reads each entry off its own precomputed row, unaffected by fameScore or overlap', () => {
  const rowedConflict: HistoricalEvent = { ...conflictWithEndYear, row: 3 };
  const rowedPress: HistoricalEvent = { ...printingPress, row: 3 };
  const rows = computeRowAssignment(
    [],
    [rowedConflict, rowedPress],
  ).eventsRowFor([rowedConflict.id, rowedPress.id]);
  expect(rows.get(rowedConflict.id)).toBe(rows.get(rowedPress.id));
});

test('compactRows re-indexes to consecutive integers starting at 0, in the same relative order as the static rows', () => {
  const staticRowOf = new Map([
    ['a', 2],
    ['b', 5],
    ['c', 9],
  ]);
  const compacted = compactRows(['a', 'b', 'c'], staticRowOf);
  expect(compacted.get('a')).toBe(0);
  expect(compacted.get('b')).toBe(1);
  expect(compacted.get('c')).toBe(2);
});

test('compactRows closes a gap left by a filtered-out item without reordering the remaining two', () => {
  const staticRowOf = new Map([
    ['a', 2],
    ['b', 5],
    ['c', 9],
  ]);
  const compacted = compactRows(['a', 'c'], staticRowOf);
  expect(compacted.get('a')).toBe(0);
  expect(compacted.get('c')).toBe(1);
});

test('compactRows keeps two items that share the same static row in the same compacted row', () => {
  const staticRowOf = new Map([
    ['a', 0],
    ['b', 0],
    ['c', 3],
  ]);
  const compacted = compactRows(['a', 'b', 'c'], staticRowOf);
  expect(compacted.get('a')).toBe(compacted.get('b'));
  expect(compacted.get('c')).not.toBe(compacted.get('a'));
});

const longLived = {
  labelWidthPx: 60,
  x1: 100,
  x2: 500,
  labelRoomX2: Number.POSITIVE_INFINITY,
};

test('a label stays at its bar start while the bar begins inside the viewport', () => {
  expect(pinnedLabelX(longLived, 0)).toBe(100);
  expect(pinnedLabelX(longLived, 100 - PINNED_LABEL_INSET_PX)).toBe(100);
});

test('a label whose bar began off-screen slides cleanly past the lane caption gutter and left fade zone', () => {
  expect(PINNED_LABEL_INSET_PX).toBeGreaterThan(
    LANE_CAPTION_GUTTER_PX + LANE_LEFT_FADE_PX,
  );
  expect(pinnedLabelX(longLived, 150)).toBe(150 + PINNED_LABEL_INSET_PX);
});

test('a pinned label leaves with the end of its bar', () => {
  expect(pinnedLabelX(longLived, 495)).toBe(500);
});

test('a pinned label stops short of the next bar in its row', () => {
  const crowded = { ...longLived, labelRoomX2: 300 };
  const x = pinnedLabelX(crowded, 290);
  expect(x).toBeLessThan(300);
});

test('buildPersonLayout reserves each label the room up to the next bar in its row', () => {
  const { scale } = buildXScale(2);
  const early = {
    ...person,
    id: 'a',
    lifespan: { start: { year: -400 }, end: { year: -390 } },
  };
  const late = {
    ...person,
    id: 'b',
    lifespan: { start: { year: -100 }, end: { year: -90 } },
  };
  const layout = buildPersonLayout(
    [early, late],
    scale,
    () =>
      new Map([
        ['a', 0],
        ['b', 0],
      ]),
  );
  const [first, second] = layout;
  expect(first?.labelRoomX2).toBe(second?.x1);
  expect(second?.labelRoomX2).toBe(Number.POSITIVE_INFINITY);
});
