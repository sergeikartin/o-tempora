import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseLaneFlag } from './lane.ts';

test('parseLaneFlag returns undefined when --lane is absent (runs all lanes)', () => {
  assert.equal(parseLaneFlag([]), undefined);
});

test('parseLaneFlag returns the requested lane', () => {
  assert.equal(parseLaneFlag(['--lane=events']), 'events');
});

test('parseLaneFlag throws with the valid values listed, for an unrecognized --lane value', () => {
  assert.throws(
    () => parseLaneFlag(['--lane=milestones']),
    /Invalid --lane value "milestones".*people, events/,
  );
});
