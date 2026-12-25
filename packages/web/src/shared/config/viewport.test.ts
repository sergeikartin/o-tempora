import { DETAIL_LEVEL_FAME_SCORE_FLOORS } from '@o-tempora/shared-types';
import { expect, test } from 'vitest';
import { DEFAULT_DETAIL_LEVEL, DETAIL_LEVELS } from './viewport';

test('mainstream is the default Detail Level matching shared-types level 2 floors', () => {
  expect(DEFAULT_DETAIL_LEVEL.id).toBe('mainstream');
  expect(DEFAULT_DETAIL_LEVEL.values).toEqual({
    people: DETAIL_LEVEL_FAME_SCORE_FLOORS.people[1],
    conflicts: DETAIL_LEVEL_FAME_SCORE_FLOORS.conflicts[1],
    milestones: DETAIL_LEVEL_FAME_SCORE_FLOORS.milestones[1],
  });
});

test('DETAIL_LEVELS holds all 4 levels, strictly narrowing from legendary to deep-cut per lane', () => {
  expect(DETAIL_LEVELS.map((level) => level.id)).toEqual([
    'legendary',
    'mainstream',
    'specialized',
    'deep-cut',
  ]);
  const [legendary, mainstream, specialized, deepCut] = DETAIL_LEVELS;
  for (const lane of ['people', 'conflicts', 'milestones'] as const) {
    expect(mainstream.values[lane]).toBeLessThan(legendary.values[lane]);
    expect(specialized.values[lane]).toBeLessThan(mainstream.values[lane]);
    expect(deepCut.values[lane]).toBeLessThan(specialized.values[lane]);
  }
});
