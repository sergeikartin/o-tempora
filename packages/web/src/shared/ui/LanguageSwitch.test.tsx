import { cleanup, render, within } from '@testing-library/react';
import { afterEach, expect, test } from 'vitest';
import { overwriteGetLocale } from '../paraglide/runtime.js';
import { LanguageSwitch } from './LanguageSwitch';

afterEach(() => {
  cleanup();
  overwriteGetLocale(() => 'en');
});

test('shows both EN and RU with EN current and RU as the switch link in English locale', () => {
  const { getByRole } = render(<LanguageSwitch href="/ru/timeline/" />);

  const nav = getByRole('navigation', { name: 'Language' });
  expect(nav.textContent).toBe('EN/RU');

  const current = within(nav).getByText('EN').closest('[aria-current="true"]');
  expect(current).toBeTruthy();
  expect(current?.getAttribute('lang')).toBe('en');

  const link = within(nav).getByRole('link', { name: 'RU — Русский' });
  expect(link.textContent).toBe('RU');
  expect(link.getAttribute('href')).toBe('/ru/timeline/');
  expect(link.getAttribute('lang')).toBe('ru');
  expect(link.getAttribute('hreflang')).toBe('ru');
  expect(link.hasAttribute('data-switch-language')).toBe(true);
});

test('keeps EN / RU order with RU current and EN as the switch link in Russian locale', () => {
  overwriteGetLocale(() => 'ru');
  const { getByRole } = render(<LanguageSwitch href="/timeline/" />);

  const nav = getByRole('navigation', { name: 'Язык' });
  expect(nav.textContent).toBe('EN/RU');

  const current = within(nav).getByText('RU').closest('[aria-current="true"]');
  expect(current).toBeTruthy();
  expect(current?.getAttribute('lang')).toBe('ru');

  const link = within(nav).getByRole('link', { name: 'EN — English' });
  expect(link.textContent).toBe('EN');
  expect(link.getAttribute('href')).toBe('/timeline/');
  expect(link.getAttribute('lang')).toBe('en');
  expect(link.getAttribute('hreflang')).toBe('en');
  expect(link.hasAttribute('data-switch-language')).toBe(true);
});
