import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react';
import { afterEach, expect, test } from 'vitest';
import {
  createMemoryDatasetLoader,
  type LocaleDatasets,
} from '../../shared/api';
import { overwriteGetLocale } from '../../shared/paraglide/runtime.js';
import type { HistoricalEvent, Person } from '../../shared/types';
import { ProfilesIndexPage } from './ProfilesIndexPage';

const caesar: Person = {
  id: 'p-caesar',
  slug: 'julius-caesar',
  name: 'Julius Caesar',
  lifespan: { start: { year: -99 }, end: { year: -43 } },
  occupationDomain: 'institutions',
  regionTags: ['southern-europe'],
  fameScore: 99,
  tagline: 'Roman general and statesman (100–44 BC)',
  hasProfile: true,
};

const unprofiled: Person = {
  id: 'p-unprofiled',
  slug: 'unprofiled-person',
  name: 'Unprofiled Person',
  lifespan: { start: { year: 1800 }, end: { year: 1850 } },
  occupationDomain: 'arts',
  regionTags: ['western-europe'],
  fameScore: 50,
  tagline: 'Should not appear',
};

const wwi: HistoricalEvent = {
  id: 'c-wwi',
  slug: 'world-war-i',
  name: 'World War I',
  period: { start: { year: 1914 }, end: { year: 1918 } },
  categoryGroup: 'conflicts',
  regionTags: ['western-europe'],
  fameScore: 98,
  tagline: 'Global conflict centered in Europe',
  hasProfile: true,
};

const printingPress: HistoricalEvent = {
  id: 'm-press',
  slug: 'printing-press',
  name: 'Printing Press',
  at: { year: 1440 },
  categoryGroup: 'science-innovation',
  regionTags: ['western-europe'],
  fameScore: 97,
  tagline: 'Movable-type printing in Europe',
  hasProfile: true,
};

const dataset: LocaleDatasets = {
  people: [caesar, unprofiled],
  events: [wwi, printingPress],
};

afterEach(() => {
  cleanup();
  overwriteGetLocale(() => 'en');
});

test('renders all curated profiles grouped by era with clean links and excludes unprofiled entries', () => {
  const loader = createMemoryDatasetLoader({ core: dataset });
  render(<ProfilesIndexPage datasetLoader={loader} />);

  const main = screen.getByRole('main');
  expect(
    within(main).getByRole('heading', {
      level: 1,
      name: 'All Historical Profiles',
    }),
  ).toBeTruthy();

  expect(
    within(main)
      .getByRole('link', { name: /Julius Caesar/i })
      .getAttribute('href'),
  ).toBe('/julius-caesar/');
  expect(
    within(main)
      .getByRole('link', { name: /Printing Press/i })
      .getAttribute('href'),
  ).toBe('/printing-press/');
  expect(
    within(main)
      .getByRole('link', { name: /World War I/i })
      .getAttribute('href'),
  ).toBe('/world-war-i/');
  expect(within(main).queryByText('Unprofiled Person')).toBeNull();
  // Trailing years stripped from tagline
  expect(main.textContent).not.toContain('(100–44 BC)');
});

test('filters profiles by entity kind and text query', () => {
  const loader = createMemoryDatasetLoader({ core: dataset });
  render(<ProfilesIndexPage datasetLoader={loader} />);

  const main = screen.getByRole('main');
  fireEvent.click(within(main).getByRole('button', { name: 'Events (2)' }));
  expect(within(main).getByRole('link', { name: /World War I/i })).toBeTruthy();
  expect(
    within(main).getByRole('link', { name: /Printing Press/i }),
  ).toBeTruthy();
  expect(
    within(main).queryByRole('link', { name: /Julius Caesar/i }),
  ).toBeNull();

  fireEvent.click(within(main).getByRole('button', { name: 'All (3)' }));
  const input = within(main).getByRole('searchbox', {
    name: 'Filter profiles',
  });
  fireEvent.change(input, { target: { value: 'movable-type' } });
  expect(
    within(main).getByRole('link', { name: /Printing Press/i }),
  ).toBeTruthy();
  expect(within(main).queryByRole('link', { name: /World War I/i })).toBeNull();
});

test('renders Russian directory links and language switch', () => {
  overwriteGetLocale(() => 'ru');
  const loader = createMemoryDatasetLoader({ core: dataset });
  render(<ProfilesIndexPage datasetLoader={loader} />);

  expect(
    screen.getByRole('link', { name: /Julius Caesar/i }).getAttribute('href'),
  ).toBe('/ru/julius-caesar/');
  expect(
    screen.getByRole('link', { name: 'Шкала времени' }).getAttribute('href'),
  ).toBe('/ru/timeline/');
  expect(
    document.querySelector('[data-switch-language]')?.getAttribute('href'),
  ).toBe('/profiles/');
});
