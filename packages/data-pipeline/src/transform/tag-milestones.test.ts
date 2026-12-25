import assert from 'node:assert/strict';
import { test } from 'node:test';
import { regionTagsFor } from './tag-milestones.ts';

test('regionTagsFor maps country QIDs to unique regionTags', () => {
  assert.deepEqual(regionTagsFor(['Q142']), ['western-europe']);
  assert.deepEqual(regionTagsFor(['Q142', 'Q142', 'Q-unknown']), [
    'western-europe',
  ]);
  assert.deepEqual(regionTagsFor([]), []);
});
