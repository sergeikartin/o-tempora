import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, test } from 'vitest';
import { DATA_LICENSE_URL, GITHUB_REPO_URL } from '../config';
import { overwriteGetLocale } from '../paraglide/runtime.js';
import { SiteFooter } from './SiteFooter';

afterEach(() => {
  cleanup();
  overwriteGetLocale(() => 'en');
});

test('renders compact colophon links in English', () => {
  render(<SiteFooter />);
  const footer = screen.getByRole('contentinfo');

  expect(
    screen.getByRole('link', { name: 'All profiles' }).getAttribute('href'),
  ).toBe('/profiles/');
  expect(
    screen.getByRole('link', { name: 'Data & licenses' }).getAttribute('href'),
  ).toBe(DATA_LICENSE_URL);
  expect(
    screen.getByRole('link', { name: 'GitHub' }).getAttribute('href'),
  ).toBe(GITHUB_REPO_URL);
  expect(footer.querySelectorAll('a')).toHaveLength(3);
});

test('renders localized Russian colophon links', () => {
  overwriteGetLocale(() => 'ru');
  render(<SiteFooter />);
  const footer = screen.getByRole('contentinfo');

  expect(
    screen.getByRole('link', { name: 'Все профили' }).getAttribute('href'),
  ).toBe('/ru/profiles/');
  expect(
    screen
      .getByRole('link', { name: 'Данные и лицензии' })
      .getAttribute('href'),
  ).toBe(DATA_LICENSE_URL);
  expect(
    screen.getByRole('link', { name: 'GitHub' }).getAttribute('href'),
  ).toBe(GITHUB_REPO_URL);
  expect(footer.querySelectorAll('a')).toHaveLength(3);
});
