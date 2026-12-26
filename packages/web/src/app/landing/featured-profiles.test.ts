import coreEn from '@o-tempora/data-pipeline/data/marks.core.json';
import coreRu from '@o-tempora/data-pipeline/data/marks.core.ru.json';
import type { MarkDataset } from '@o-tempora/shared-types';
import { expect, test } from 'vitest';
import { FEATURED_PROFILES } from './featured-profiles';

function hasProfileInCore(
  dataset: MarkDataset,
  slug: string,
  kind: 'person' | 'conflict' | 'milestone',
): boolean {
  const list =
    kind === 'person'
      ? dataset.people
      : kind === 'conflict'
        ? dataset.conflicts
        : dataset.milestones;
  return list.some((entry) => entry.slug === slug && entry.hasProfile === true);
}

test('every featured Profile exists with hasProfile: true in both EN and RU marks.core datasets', () => {
  const en = coreEn as MarkDataset;
  const ru = coreRu as MarkDataset;
  expect(FEATURED_PROFILES.length).toBeGreaterThanOrEqual(6);
  expect(FEATURED_PROFILES.length).toBeLessThanOrEqual(12);

  // Spans all three lanes
  const kinds = new Set(FEATURED_PROFILES.map((item) => item.kind));
  expect(kinds).toEqual(new Set(['person', 'conflict', 'milestone']));

  for (const item of FEATURED_PROFILES) {
    expect(hasProfileInCore(en, item.slug, item.kind), `EN ${item.slug}`).toBe(
      true,
    );
    expect(hasProfileInCore(ru, item.slug, item.kind), `RU ${item.slug}`).toBe(
      true,
    );
  }
});
