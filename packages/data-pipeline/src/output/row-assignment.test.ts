import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { HistoricalEvent, Person } from '@o-tempora/shared-types';
import {
  assignEventRows,
  assignPersonRows,
  assignRows,
} from './row-assignment.ts';

function person(overrides: Partial<Person> = {}): Person {
  return {
    id: 'Q868',
    slug: 'Q868',
    name: 'Aristotle',
    lifespan: { start: { year: -383 }, end: { year: -321 } },
    occupationDomain: 'humanities',
    regionTags: [],
    fameScore: 90,
    tagline: '4th-century BCE Classical Greek philosopher and polymath',
    ...overrides,
  };
}

function conflictEvent(
  overrides: Partial<HistoricalEvent> = {},
): HistoricalEvent {
  return {
    id: 'Q8214',
    slug: 'Q8214',
    name: 'Korean War',
    period: { start: { year: 1950 }, end: { year: 1953 } },
    categoryGroup: 'conflicts',
    regionTags: [],
    fameScore: 80,
    tagline: 'war on the Korean peninsula',
    ...overrides,
  } as HistoricalEvent;
}

function scienceEvent(
  overrides: Partial<HistoricalEvent> = {},
): HistoricalEvent {
  return {
    id: 'Q11042',
    slug: 'Q11042',
    name: 'Printing press',
    at: { year: 1440 },
    categoryGroup: 'science-innovation',
    regionTags: [],
    fameScore: 80,
    tagline: 'device for applying pressure to transfer ink onto paper',
    ...overrides,
  } as HistoricalEvent;
}

test('assignRows places two non-overlapping intervals in the same row', () => {
  const rows = assignRows(
    [
      { id: 'a', startYear: 1900, endYear: 1910, fameScore: 100 },
      { id: 'b', startYear: 1950, endYear: 1960, fameScore: 50 },
    ],
    5,
  );
  assert.equal(rows.get('a'), rows.get('b'));
});

test('assignRows opens a new row for two overlapping intervals', () => {
  const rows = assignRows(
    [
      { id: 'a', startYear: 1900, endYear: 1920, fameScore: 100 },
      { id: 'b', startYear: 1910, endYear: 1930, fameScore: 50 },
    ],
    5,
  );
  assert.notEqual(rows.get('a'), rows.get('b'));
});

test('assignRows keeps a minimum gap between two intervals sharing a row, even without literal overlap', () => {
  const rows = assignRows(
    [
      { id: 'a', startYear: 1900, endYear: 1910, fameScore: 100 },
      { id: 'b', startYear: 1911, endYear: 1920, fameScore: 50 },
    ],
    5,
  );
  assert.notEqual(rows.get('a'), rows.get('b'));
});

test('assignRows gives the higher-fame item row 0 when two overlapping items compete for it, regardless of input order', () => {
  const overlapping = [
    { id: 'famous', startYear: 1900, endYear: 1920, fameScore: 90 },
    { id: 'obscure', startYear: 1910, endYear: 1930, fameScore: 10 },
  ];
  const forward = assignRows(overlapping, 5);
  assert.equal(forward.get('famous'), 0);
  assert.equal(forward.get('obscure'), 1);

  const reversed = assignRows([...overlapping].reverse(), 5);
  assert.equal(reversed.get('famous'), 0);
  assert.equal(reversed.get('obscure'), 1);
});

test('assignRows processes chronologically within the same fame tier, regardless of input order', () => {
  const sameTier = [
    { id: 'later', startYear: 1910, endYear: 1930, fameScore: 50.4 },
    { id: 'earlier', startYear: 1900, endYear: 1920, fameScore: 49.6 },
  ];
  const forward = assignRows(sameTier, 5);
  const reversed = assignRows([...sameTier].reverse(), 5);
  assert.equal(forward.get('earlier'), 0);
  assert.equal(forward.get('later'), 1);
  assert.equal(reversed.get('earlier'), 0);
  assert.equal(reversed.get('later'), 1);
});

test('assignRows breaks a same-tier, same-start-year tie by id, deterministically regardless of input order', () => {
  const tied = [
    { id: 'a', startYear: 1900, endYear: 1920, fameScore: 50 },
    { id: 'b', startYear: 1900, endYear: 1930, fameScore: 50 },
  ];
  const forward = assignRows(tied, 5);
  const reversed = assignRows([...tied].reverse(), 5);
  assert.equal(forward.get('a'), 0);
  assert.equal(forward.get('b'), 1);
  assert.equal(reversed.get('a'), 0);
  assert.equal(reversed.get('b'), 1);
});

test('assignRows sorts by the rounded tier, not the raw score — a tiny raw gap across a rounding boundary still separates tiers', () => {
  const overlapping = [
    { id: 'tier-89', startYear: 1900, endYear: 1920, fameScore: 89.4 },
    { id: 'tier-90', startYear: 1905, endYear: 1925, fameScore: 89.6 },
  ];
  const forward = assignRows(overlapping, 5);
  assert.equal(forward.get('tier-90'), 0);
  assert.equal(forward.get('tier-89'), 1);

  const reversed = assignRows([...overlapping].reverse(), 5);
  assert.equal(reversed.get('tier-90'), 0);
  assert.equal(reversed.get('tier-89'), 1);
});

// ADR 0007's static-row-assignment design relies on assignRows giving
// identical rows to survivors whether it runs against the full dataset or a
// dataset already filtered down to a fame floor — that's what lets the
// pipeline compute rows once, against everything, instead of per filter
// setting. The two tests below pin down exactly how far that guarantee
// reaches: it holds across a whole-tier boundary, but not across a floor
// that splits a tier (see the corrected "Why" section of
// packages/web/docs/adr/0007-static-row-assignment-replaces-live-per-render-
// packing.md).

test("assignRows: dropping every item below some tier doesn't change a survivor's row", () => {
  const all = [
    { id: 'high-tier', startYear: 1900, endYear: 1920, fameScore: 90 },
    { id: 'mid-tier', startYear: 1905, endYear: 1925, fameScore: 80 },
    { id: 'low-tier', startYear: 1930, endYear: 1940, fameScore: 50 },
  ];
  const full = assignRows(all, 5);
  // A floor between tiers 80 and 50 drops low-tier entirely, without
  // splitting any tier that survives.
  const subset = assignRows(
    all.filter((item) => item.fameScore >= 75),
    5,
  );
  assert.equal(subset.get('high-tier'), full.get('high-tier'));
  assert.equal(subset.get('mid-tier'), full.get('mid-tier'));
});

test("assignRows can shift a same-tier survivor's row when a floor splits its tier", () => {
  // Both round to tier 88 ([87.5, 88.5)); "low" sorts first on the
  // chronological tie-break and claims row 0 in the full run.
  const all = [
    { id: 'low', startYear: 1900, endYear: 1920, fameScore: 87.9 },
    { id: 'high', startYear: 1905, endYear: 1925, fameScore: 88.3 },
  ];
  const full = assignRows(all, 5);
  assert.equal(full.get('low'), 0);
  assert.equal(full.get('high'), 1);

  // fameScore>=88 splits tier 88, dropping "low" but keeping "high" — the
  // survivor's row shifts from 1 to 0. Documented, not asserted-safe: no
  // production code path recomputes assignRows against a filtered subset
  // (packages/web narrows the precomputed row via compactRows instead,
  // which never reorders visible items regardless of this shift).
  const subset = assignRows(
    all.filter((item) => item.fameScore >= 88),
    5,
  );
  assert.equal(subset.get('high'), 0);
});

test('assignRows reuses a row once it clears, rather than always opening a new one', () => {
  const rows = assignRows(
    [
      { id: 'a', startYear: 1900, endYear: 1910, fameScore: 100 },
      { id: 'b', startYear: 1905, endYear: 1915, fameScore: 90 },
      { id: 'c', startYear: 1920, endYear: 1930, fameScore: 80 },
    ],
    5,
  );
  assert.notEqual(rows.get('a'), rows.get('b'));
  assert.equal(rows.get('c'), rows.get('a'));
});

test("assignRows lets a lower-fame item slot in before an already-placed higher-fame item's start, not just after its end", () => {
  const rows = assignRows(
    [
      { id: 'famous', startYear: 1950, endYear: 1960, fameScore: 100 },
      { id: 'obscure', startYear: 1900, endYear: 1910, fameScore: 10 },
    ],
    5,
  );
  assert.equal(rows.get('famous'), 0);
  assert.equal(rows.get('obscure'), 0);
});

test('assignPersonRows gives two time-overlapping people different rows, the more famous one row 0', () => {
  const famous = person({ id: 'Q-famous', fameScore: 100 });
  const obscure = person({ id: 'Q-obscure', fameScore: 76 });
  const rows = assignPersonRows([famous, obscure]);
  assert.equal(rows.get('Q-famous'), 0);
  assert.notEqual(rows.get('Q-obscure'), 0);
});

test('assignPersonRows gives two non-overlapping people the same row', () => {
  const early = person({
    id: 'Q-early',
    lifespan: { start: { year: 1200 }, end: { year: 1250 } },
  });
  const late = person({
    id: 'Q-late',
    lifespan: { start: { year: 1800 }, end: { year: 1850 } },
  });
  const rows = assignPersonRows([early, late]);
  assert.equal(rows.get('Q-early'), rows.get('Q-late'));
});

test('assignEventRows packs two non-overlapping events into the same row', () => {
  const rows = assignEventRows([conflictEvent(), scienceEvent()]);
  assert.equal(rows.get(conflictEvent().id), rows.get(scienceEvent().id));
});

test('assignEventRows gives an overlapping, more-famous point event priority over another event', () => {
  const battle: HistoricalEvent = {
    id: 'Q-battle',
    slug: 'Q-battle',
    name: 'Battle',
    at: { year: 1440 },
    categoryGroup: 'conflicts',
    regionTags: [],
    fameScore: 95,
    tagline: 'a battle',
  };
  const rows = assignEventRows([
    battle,
    scienceEvent({ id: 'Q-overlap', at: { year: 1440 } }),
  ]);
  assert.equal(rows.get('Q-battle'), 0);
  assert.notEqual(rows.get('Q-overlap'), 0);
});

test('assignEventRows packs against the widest label across languages', () => {
  const a = scienceEvent({
    id: 'Q-a',
    name: 'Printing',
    at: { year: 1440 },
    fameScore: 90,
  });
  const b = scienceEvent({
    id: 'Q-b',
    name: 'Gunpowder',
    at: { year: 1450 },
    fameScore: 10,
  });
  const longRu = scienceEvent({
    id: 'Q-a',
    name: 'Изобретение книгопечатания',
    at: { year: 1440 },
    fameScore: 90,
  });
  assert.equal(assignEventRows([a, b]).get('Q-b'), 0);
  assert.equal(assignEventRows([a, b], [longRu]).get('Q-b'), 1);
});

test('assignPersonRows packs strictly by Detail Level fame floors so L3/L4 profiles never shift L1/L2 rows', () => {
  const lifespan = { start: { year: 1797 }, end: { year: 1851 } };
  const legendary = person({ id: 'Q-leg', fameScore: 93, lifespan });
  const mainstream = person({ id: 'Q-main', fameScore: 88.2, lifespan });
  const profiledSpecialized = person({
    id: 'Q-spec-prof',
    fameScore: 87.8,
    hasProfile: true,
    lifespan,
  });
  const specialized = person({ id: 'Q-spec', fameScore: 86, lifespan });
  const profiledDeepCut = person({
    id: 'Q-shelley',
    fameScore: 79.46,
    hasProfile: true,
    lifespan,
  });

  const rows = assignPersonRows([
    profiledDeepCut,
    specialized,
    profiledSpecialized,
    mainstream,
    legendary,
  ]);
  assert.equal(rows.get('Q-leg'), 0);
  assert.equal(rows.get('Q-main'), 1);
  assert.equal(rows.get('Q-spec-prof'), 2);
  assert.equal(rows.get('Q-spec'), 3);
  assert.equal(rows.get('Q-shelley'), 4);
});

test('assignEventRows packs strictly by Detail Level fame floors regardless of hasProfile', () => {
  const legendary = conflictEvent({
    id: 'Q-leg',
    fameScore: 90,
    period: { start: { year: 1810 }, end: { year: 1820 } },
  });
  const mainstream = scienceEvent({
    id: 'Q-main',
    fameScore: 84,
    at: { year: 1816 },
  });
  const specialized = scienceEvent({
    id: 'Q-spec',
    fameScore: 80,
    at: { year: 1816 },
  });
  const profiledDeepCut = scienceEvent({
    id: 'Q-yws',
    fameScore: 72,
    hasProfile: true,
    at: { year: 1816 },
  });

  const rows = assignEventRows([
    legendary,
    specialized,
    profiledDeepCut,
    mainstream,
  ]);
  assert.equal(rows.get('Q-leg'), 0);
  assert.equal(rows.get('Q-main'), 1);
  assert.equal(rows.get('Q-spec'), 2);
  assert.equal(rows.get('Q-yws'), 3);
});

test('assignEventRows packs backdrop polities/eras after all regular events regardless of fameScore', () => {
  const empire: HistoricalEvent = {
    id: 'Q-empire',
    slug: 'roman-empire',
    name: 'Roman Empire',
    period: { start: { year: -26 }, end: { year: 476 } },
    categoryGroup: 'social-culture',
    regionTags: [],
    fameScore: 99,
    tagline: 'Ancient Mediterranean empire',
    isBackdrop: true,
  };
  const deepCut = scienceEvent({
    id: 'Q-deep',
    fameScore: 55,
    at: { year: 100 },
  });

  const rows = assignEventRows([empire, deepCut]);
  assert.equal(rows.get('Q-deep'), 0);
  assert.equal(rows.get('Q-empire'), 1);
});
