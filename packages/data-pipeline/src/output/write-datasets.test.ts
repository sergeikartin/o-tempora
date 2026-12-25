import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  buildDetailBuckets,
  splitCoreAndExtended,
  stripDetailFields,
} from './write-datasets.ts';

test('splitCoreAndExtended partitions entries into core and extended tiers preserving order', () => {
  const entries: { fameScore: number; hasProfile?: true }[] = [
    { fameScore: 50 },
    { fameScore: 95 },
    { fameScore: 79, hasProfile: true },
    { fameScore: 88 },
    { fameScore: 87 },
    { fameScore: 99 },
  ];

  const { core, extended } = splitCoreAndExtended(entries, 88);

  assert.deepEqual(core, [
    { fameScore: 95 },
    { fameScore: 79, hasProfile: true },
    { fameScore: 88 },
    { fameScore: 99 },
  ]);
  assert.deepEqual(extended, [{ fameScore: 50 }, { fameScore: 87 }]);
});

test('stripDetailFields removes description, wikipediaUrl, image, and imageAttribution', () => {
  const mark = stripDetailFields({
    id: '1',
    slug: 'newton',
    name: 'Isaac Newton',
    tagline: 'Physicist',
    fameScore: 95,
    description: 'Lead paragraph',
    wikipediaUrl: 'https://en.wikipedia.org/wiki/Isaac_Newton',
    image: 'https://commons.wikimedia.org/wiki/Special:FilePath/Newton.jpg',
    imageAttribution: 'CC BY',
  });
  assert.deepEqual(mark, {
    id: '1',
    slug: 'newton',
    name: 'Isaac Newton',
    tagline: 'Physicist',
    fameScore: 95,
  });
});

test('buildDetailBuckets assigns non-profile entities deterministically and excludes profiled ones', () => {
  const buckets = buildDetailBuckets([
    {
      slug: 'profiled-entity',
      hasProfile: true,
      description: 'Should be excluded',
      wikipediaUrl: 'https://en.wikipedia.org/wiki/Profiled',
    },
    {
      slug: 'plain-entity',
      description: 'Lead text',
      wikipediaUrl: 'https://en.wikipedia.org/wiki/Plain',
      image: 'https://commons.wikimedia.org/wiki/Special:FilePath/Plain.jpg',
    },
  ]);

  assert.equal(buckets.size, 16);
  const allEntries = [...buckets.values()].flatMap((b) => Object.entries(b));
  assert.equal(allEntries.length, 1);
  assert.deepEqual(allEntries[0], [
    'plain-entity',
    {
      description: 'Lead text',
      wikipediaUrl: 'https://en.wikipedia.org/wiki/Plain',
      image: 'https://commons.wikimedia.org/wiki/Special:FilePath/Plain.jpg',
    },
  ]);
});
