import { expect, test } from 'vitest';
import { REGIONS } from '../types';
import {
  MACRO_REGION_LABELS,
  MACRO_REGION_SUBREGIONS,
  MACRO_REGIONS,
  REGION_LABELS,
} from './region';

test('REGION_LABELS has a display label for every Region', () => {
  for (const region of REGIONS) {
    expect(REGION_LABELS[region]).toBeTruthy();
  }
});

test('MACRO_REGION_LABELS has a display label for every MacroRegion', () => {
  for (const macroRegion of MACRO_REGIONS) {
    expect(MACRO_REGION_LABELS[macroRegion]).toBeTruthy();
  }
});

test('MACRO_REGION_SUBREGIONS partitions all 22 Regions with no gaps or duplicates', () => {
  const flattened = MACRO_REGIONS.flatMap(
    (macroRegion) => MACRO_REGION_SUBREGIONS[macroRegion],
  );
  expect(flattened).toHaveLength(REGIONS.length);
  expect(new Set(flattened)).toEqual(new Set(REGIONS));
});
