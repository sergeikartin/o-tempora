import { afterEach, expect, test } from 'vitest';
import { overwriteGetLocale } from '../paraglide/runtime.js';
import {
  entityPageHref,
  entryPageHref,
  isEntryPathname,
  profilePageHref,
} from './routes';
import {
  switchLanguageEntryHref,
  switchLanguageProfileHref,
} from './switch-language';

afterEach(() => {
  overwriteGetLocale(() => 'en');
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

test('switchLanguageProfileHref falls back to sibling overview page when unprofiled there', () => {
  overwriteGetLocale(() => 'en');
  expect(switchLanguageProfileHref('ada-lovelace', true)).toBe(
    '/ru/ada-lovelace/',
  );
  expect(switchLanguageProfileHref('ada-lovelace', false)).toBe(
    '/ru/entry/?s=ada-lovelace',
  );

  overwriteGetLocale(() => 'ru');
  expect(switchLanguageProfileHref('ada-lovelace', true)).toBe(
    '/ada-lovelace/',
  );
  expect(switchLanguageProfileHref('ada-lovelace', false)).toBe(
    '/entry/?s=ada-lovelace',
  );
});

test('switchLanguageEntryHref switches to sibling overview page preserving slug', () => {
  overwriteGetLocale(() => 'en');
  expect(switchLanguageEntryHref('charles-babbage')).toBe(
    '/ru/entry/?s=charles-babbage',
  );
  expect(switchLanguageEntryHref('')).toBe('/ru/entry/');

  overwriteGetLocale(() => 'ru');
  expect(switchLanguageEntryHref('charles-babbage')).toBe(
    '/entry/?s=charles-babbage',
  );
});
