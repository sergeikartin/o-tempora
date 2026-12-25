import { expect, test } from 'vitest';
import type { ConflictEntry, Person } from '../../types';
import { entitySpan, isKeyMomentSpan } from './span';

test('entitySpan runs a living person to the current year', () => {
  const alive = {
    lifespan: { start: { year: 1990, month: 5 } },
  } as unknown as Person;
  expect(entitySpan(alive, 2026)).toEqual({
    start: { year: 1990, month: 5 },
    end: { year: 2026 },
    isPoint: false,
    isOngoing: true,
  });
});

test('entitySpan runs an ongoing Period (absent end) to the current year', () => {
  const ongoing = {
    period: { start: { year: 2014, month: 2 } },
  } as unknown as ConflictEntry;
  expect(entitySpan(ongoing, 2026)).toEqual({
    start: { year: 2014, month: 2 },
    end: { year: 2026 },
    isPoint: false,
    isOngoing: true,
  });
});

test('entitySpan reads a closed Period, and a point as equal ends', () => {
  const war = { period: { start: { year: 1914 }, end: { year: 1918 } } };
  expect(entitySpan(war as never)).toMatchObject({
    start: { year: 1914 },
    end: { year: 1918 },
    isPoint: false,
    isOngoing: false,
  });
  expect(entitySpan({ at: { year: 1944, month: 6 } } as never)).toMatchObject({
    start: { year: 1944, month: 6 },
    end: { year: 1944, month: 6 },
    isPoint: true,
    isOngoing: false,
  });
});

test('isKeyMomentSpan uses structured astronomical years rather than date string heuristics', () => {
  expect(isKeyMomentSpan({ startYear: 1494, endYear: 1498 })).toBe(true);
  expect(isKeyMomentSpan({ startYear: -489, endYear: -478 })).toBe(true);
  expect(isKeyMomentSpan({ startYear: 1989 })).toBe(false);
  expect(isKeyMomentSpan({ startYear: 1989, endYear: 1989 })).toBe(false);
  expect(isKeyMomentSpan({})).toBe(false);
});
