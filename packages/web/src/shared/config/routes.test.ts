import { afterEach, expect, test } from 'vitest';
import { overwriteGetLocale } from '../paraglide/runtime.js';
import {
  entityLinkHash,
  entityLinkSearch,
  entityPageHref,
  entryPageHref,
  isEntryPathname,
  landingHref,
  parseProfileOrEntryRoute,
  parseProfileSlugFromPathname,
  profilePageHref,
  profilesIndexHref,
  readEntityLinkAnchor,
  readEntityLinkSlug,
  readEntrySlug,
  switchLanguageEntryHref,
  switchLanguageLandingHref,
  switchLanguageProfileHref,
  switchLanguageProfilesIndexHref,
  switchLanguageTimelineHref,
  timelineHref,
} from './routes';

afterEach(() => {
  overwriteGetLocale(() => 'en');
});

test('landingHref, timelineHref, and profilesIndexHref follow the active locale dynamically', () => {
  overwriteGetLocale(() => 'en');
  expect(landingHref()).toBe('/');
  expect(timelineHref()).toBe('/timeline/');
  expect(timelineHref('ada-lovelace')).toBe('/timeline/?e=ada-lovelace');
  expect(profilesIndexHref()).toBe('/profiles/');

  overwriteGetLocale(() => 'ru');
  expect(landingHref()).toBe('/ru/');
  expect(timelineHref()).toBe('/ru/timeline/');
  expect(timelineHref('ada-lovelace')).toBe('/ru/timeline/?e=ada-lovelace');
  expect(profilesIndexHref()).toBe('/ru/profiles/');
});

test('entryPageHref builds /entry/?s=<slug> per locale', () => {
  expect(entryPageHref('ada-lovelace', 'en')).toBe('/entry/?s=ada-lovelace');
  expect(entryPageHref('ada-lovelace', 'ru')).toBe('/ru/entry/?s=ada-lovelace');
  expect(entryPageHref('', 'en')).toBe('/entry/');
  expect(entryPageHref('', 'ru')).toBe('/ru/entry/');
});

test('entityPageHref routes profiled entities to /<slug>/ and unprofiled to /entry/?s=<slug>', () => {
  expect(entityPageHref({ slug: 'ada-lovelace', hasProfile: true }, 'en')).toBe(
    '/ada-lovelace/',
  );
  expect(entityPageHref({ slug: 'ada-lovelace', hasProfile: true }, 'ru')).toBe(
    '/ru/ada-lovelace/',
  );
  expect(entityPageHref({ slug: 'charles-babbage' }, 'en')).toBe(
    '/entry/?s=charles-babbage',
  );
  expect(entityPageHref({ slug: 'charles-babbage' }, 'ru')).toBe(
    '/ru/entry/?s=charles-babbage',
  );
});

test('profilePageHref and entryPageHref follow the active locale by default', () => {
  overwriteGetLocale(() => 'ru');
  expect(profilePageHref('ada-lovelace')).toBe('/ru/ada-lovelace/');
  expect(entryPageHref('charles-babbage')).toBe('/ru/entry/?s=charles-babbage');
});

test('isEntryPathname recognizes EN and RU overview paths only', () => {
  expect(isEntryPathname('/entry/')).toBe(true);
  expect(isEntryPathname('/entry')).toBe(true);
  expect(isEntryPathname('/ru/entry/')).toBe(true);
  expect(isEntryPathname('/ru/entry')).toBe(true);
  expect(isEntryPathname('/ada-lovelace/')).toBe(false);
  expect(isEntryPathname('/ru/timeline/')).toBe(false);
});

test('parseProfileSlugFromPathname strips /ru prefix and leading/trailing slashes', () => {
  expect(parseProfileSlugFromPathname('/ada-lovelace/')).toBe('ada-lovelace');
  expect(parseProfileSlugFromPathname('/ru/ada-lovelace/')).toBe(
    'ada-lovelace',
  );
  expect(parseProfileSlugFromPathname('/ru/')).toBe('');
  expect(parseProfileSlugFromPathname('/')).toBe('');
});

test('parseProfileOrEntryRoute distinguishes profile and overview routes across locales', () => {
  expect(parseProfileOrEntryRoute('/ada-lovelace/', '')).toEqual({
    kind: 'profile',
    slug: 'ada-lovelace',
  });
  expect(parseProfileOrEntryRoute('/ru/ada-lovelace/', '')).toEqual({
    kind: 'profile',
    slug: 'ada-lovelace',
  });
  expect(parseProfileOrEntryRoute('/entry/', '?s=charles-babbage')).toEqual({
    kind: 'entry',
    slug: 'charles-babbage',
  });
  expect(parseProfileOrEntryRoute('/ru/entry/', '?s=charles-babbage')).toEqual({
    kind: 'entry',
    slug: 'charles-babbage',
  });
  expect(parseProfileOrEntryRoute('/entry/', '')).toEqual({
    kind: 'entry',
    slug: '',
  });
});

test('sibling-locale switch builders cover landing, timeline, profiles directory, profile, and overview pages', () => {
  overwriteGetLocale(() => 'en');
  expect(switchLanguageLandingHref()).toBe('/ru/');
  expect(switchLanguageTimelineHref(null)).toBe('/ru/timeline/');
  expect(switchLanguageTimelineHref('ada-lovelace')).toBe(
    '/ru/timeline/?e=ada-lovelace',
  );
  expect(switchLanguageProfilesIndexHref()).toBe('/ru/profiles/');
  expect(switchLanguageProfileHref('ada-lovelace', true)).toBe(
    '/ru/ada-lovelace/',
  );
  expect(switchLanguageProfileHref('ada-lovelace', false)).toBe(
    '/ru/entry/?s=ada-lovelace',
  );
  expect(switchLanguageEntryHref('charles-babbage')).toBe(
    '/ru/entry/?s=charles-babbage',
  );
  expect(switchLanguageEntryHref('')).toBe('/ru/entry/');

  overwriteGetLocale(() => 'ru');
  expect(switchLanguageLandingHref()).toBe('/');
  expect(switchLanguageTimelineHref(null)).toBe('/timeline/');
  expect(switchLanguageTimelineHref('ada-lovelace')).toBe(
    '/timeline/?e=ada-lovelace',
  );
  expect(switchLanguageProfilesIndexHref()).toBe('/profiles/');
  expect(switchLanguageProfileHref('ada-lovelace', true)).toBe(
    '/ada-lovelace/',
  );
  expect(switchLanguageProfileHref('ada-lovelace', false)).toBe(
    '/entry/?s=ada-lovelace',
  );
  expect(switchLanguageEntryHref('charles-babbage')).toBe(
    '/entry/?s=charles-babbage',
  );
});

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

test('reads the overview entry slug from ?s=', () => {
  expect(readEntrySlug('?s=charles-babbage')).toBe('charles-babbage');
  expect(readEntrySlug('?x=1&s=foo')).toBe('foo');
  expect(readEntrySlug('?s=  ada  ')).toBe('ada');
  expect(readEntrySlug('')).toBeNull();
  expect(readEntrySlug('?s=')).toBeNull();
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
