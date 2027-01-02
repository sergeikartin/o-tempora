import { expect, test } from 'vitest';
import type { HistoricalEvent, Person } from '../../types';
import { entitySpan, keyMomentSpan } from './span';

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
  } as unknown as HistoricalEvent;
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

test('keyMomentSpan resolves structured YearMonth/Period dates and returns null when undated', () => {
  expect(
    keyMomentSpan({
      period: {
        start: { year: 1494, approximate: true },
        end: { year: 1498, approximate: true },
      },
    }),
  ).toEqual({
    start: { year: 1494, approximate: true },
    end: { year: 1498, approximate: true },
    isPoint: false,
    isOngoing: false,
  });
  expect(keyMomentSpan({ at: { year: 1989, month: 11 } })).toEqual({
    start: { year: 1989, month: 11 },
    end: { year: 1989, month: 11 },
    isPoint: true,
    isOngoing: false,
  });
  expect(keyMomentSpan({})).toBeNull();
});
