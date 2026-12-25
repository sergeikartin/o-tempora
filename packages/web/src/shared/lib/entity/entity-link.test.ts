import { expect, test } from 'vitest';
import {
  entityLinkHash,
  entityLinkSearch,
  eraRangeSearch,
  readEntityLinkAnchor,
  readEntityLinkSlug,
  readEraRange,
} from './entity-link';

test('reads the entity slug from the query string', () => {
  expect(readEntityLinkSlug('?e=Q362')).toBe('Q362');
  expect(readEntityLinkSlug('?x=1&e=b')).toBe('b');
});

test('reads nothing when the param is absent or empty', () => {
  expect(readEntityLinkSlug('')).toBeNull();
  expect(readEntityLinkSlug('?x=1')).toBeNull();
  expect(readEntityLinkSlug('?e=')).toBeNull();
});

test('opens only the first slug of a link that repeats the param', () => {
  expect(readEntityLinkSlug('?e=a&e=b')).toBe('a');
  expect(readEntityLinkSlug('?e=&e=b')).toBe('b');
});

test('sets the entity param, replacing any existing ones', () => {
  expect(entityLinkSearch('Q1')).toBe('?e=Q1');
  expect(entityLinkSearch('Q2', '?e=Q1')).toBe('?e=Q2');
  expect(entityLinkSearch('a', '?e=b&e=c')).toBe('?e=a');
});

test('keeps other params and encodes the slug', () => {
  expect(entityLinkSearch('a b', '?x=1')).toBe('?x=1&e=a+b');
});

test('removes the param, leaving an empty string when nothing else remains', () => {
  expect(entityLinkSearch(null, '?e=Q1&e=Q2')).toBe('');
  expect(entityLinkSearch(null, '?x=1&e=Q1')).toBe('?x=1');
});

test('reads a Profile Anchor from a moment or fact fragment', () => {
  expect(readEntityLinkAnchor('#moment-2')).toEqual({
    kind: 'moment',
    index: 2,
  });
  expect(readEntityLinkAnchor('#fact-10')).toEqual({ kind: 'fact', index: 10 });
});

test.each([
  '',
  '#',
  '#moment-0',
  '#moment-',
  '#moment-1x',
  '#quote-1',
  '#fact--1',
  '#moment-01',
])('reads no Profile Anchor from %j', (hash) => {
  expect(readEntityLinkAnchor(hash)).toBeNull();
});

test('writes a Profile Anchor fragment, or nothing without one', () => {
  expect(entityLinkHash({ kind: 'fact', index: 3 })).toBe('#fact-3');
  expect(entityLinkHash(undefined)).toBe('');
});

test('reads an astronomical integer era range from ?from=&to= and normalizes order', () => {
  expect(readEraRange('?from=1797&to=1851')).toEqual({ from: 1797, to: 1851 });
  expect(readEraRange('?from=-100&to=-44')).toEqual({ from: -100, to: -44 });
  expect(readEraRange('?from=1851&to=1797')).toEqual({ from: 1797, to: 1851 });
  expect(readEraRange('?from=1816&to=1816')).toEqual({ from: 1816, to: 1816 });
  expect(readEraRange('?x=1&from=1452&to=1519')).toEqual({
    from: 1452,
    to: 1519,
  });
});

test.each([
  '',
  '?from=1824',
  '?to=1824',
  '?from=&to=1824',
  '?from=abc&to=1824',
  '?from=1824.5&to=1850',
  '?x=1',
])('reads no era range from %j', (search) => {
  expect(readEraRange(search)).toBeNull();
});

test('sets and removes the ?from=&to= era-range params while preserving other params', () => {
  expect(eraRangeSearch({ from: 1797, to: 1851 })).toBe('?from=1797&to=1851');
  expect(eraRangeSearch({ from: -44, to: -100 }, '?from=100&to=200')).toBe(
    '?from=-100&to=-44',
  );
  expect(eraRangeSearch({ from: 1452.2, to: 1519.6 }, '?x=1')).toBe(
    '?x=1&from=1452&to=1520',
  );
  expect(eraRangeSearch(null, '?from=1797&to=1851')).toBe('');
  expect(eraRangeSearch(null, '?x=1&from=1797&to=1851')).toBe('?x=1');
});
