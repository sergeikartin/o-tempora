import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import * as routes from '../../shared/config';
import { entityLinkHash } from '../../shared/lib/entity';
import * as trackEventModule from '../../shared/lib/track-event';
import { overwriteGetLocale } from '../../shared/paraglide/runtime.js';
import type { Person } from '../../shared/types';
import { createMemoryDatasetLoader, type DatasetLoader } from '../datasets';
import { CURIOSITIES, formatCuriositySpan } from './curiosities';
import { LandingPage } from './LandingPage';

let trackEvent: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  trackEvent = vi
    .spyOn(trackEventModule, 'trackEvent')
    .mockImplementation(() => {});
});

afterEach(() => {
  cleanup();
  overwriteGetLocale(() => 'en');
  vi.clearAllMocks();
  vi.restoreAllMocks();
  document.head.innerHTML = '';
  window.history.replaceState(null, '', '/');
});

test('header keeps only Logo and language switch, while main body holds Search, 5 featured profiles, and panoramic Timeline band', () => {
  render(<LandingPage />);
  const header = screen.getByRole('banner');
  expect(within(header).queryByRole('combobox')).toBeNull();
  const headerLinks = within(header).getAllByRole('link');
  expect(headerLinks).toHaveLength(1);
  expect(headerLinks[0]?.textContent).toBe('RU');
  expect(headerLinks[0]?.getAttribute('href')).toBe('/ru/');
  expect(
    within(header).getByRole('navigation', { name: 'Language' }).textContent,
  ).toBe('EN/RU');

  const main = screen.getByRole('main');
  expect(within(main).getByRole('combobox')).toBeTruthy();
  expect(
    within(main)
      .getByRole('link', { name: 'Open the full timeline' })
      .getAttribute('href'),
  ).toBe('/timeline/');
});

test('global Search in the hero lazily loads datasets on focus/type and routes profiled & unprofiled results', async () => {
  const navSpy = vi.spyOn(routes, 'navigateTo').mockImplementation(() => {});
  const ada: Person = {
    id: 'p-ada',
    slug: 'ada-lovelace',
    name: 'Ada Lovelace',
    lifespan: { start: { year: 1815 }, end: { year: 1852 } },
    occupationDomain: 'science-technology',
    regionTags: ['northern-europe'],
    fameScore: 95,
    tagline: 'English mathematician',
    hasProfile: true,
  };
  const babbage: Person = {
    id: 'p-babbage',
    slug: 'charles-babbage',
    name: 'Charles Babbage',
    lifespan: { start: { year: 1791 }, end: { year: 1871 } },
    occupationDomain: 'science-technology',
    regionTags: ['northern-europe'],
    fameScore: 84,
    tagline: 'English polymath and inventor',
  };
  const loader = createMemoryDatasetLoader({
    core: { people: [ada], conflicts: [], milestones: [] },
    extended: { people: [babbage], conflicts: [], milestones: [] },
    waitForRequest: true,
  });
  const loadCoreSpy = vi.spyOn(loader, 'loadCore');

  render(<LandingPage datasetLoader={loader} />);
  expect(loadCoreSpy).not.toHaveBeenCalled();

  const search = screen.getByRole('combobox');
  fireEvent.focus(search);
  expect(loadCoreSpy).toHaveBeenCalledTimes(1);

  fireEvent.change(search, { target: { value: 'Babbage' } });
  const option = await screen.findByRole('option', {
    name: /Charles Babbage/i,
  });
  fireEvent.click(option.querySelector('button') as HTMLElement);
  expect(navSpy).toHaveBeenCalledWith('/entry/?s=charles-babbage');
  expect(trackEvent).toHaveBeenLastCalledWith('search_jump', {
    entityType: 'person',
  });

  fireEvent.change(search, { target: { value: 'Ada' } });
  const adaOption = await screen.findByRole('option', {
    name: /Ada Lovelace/i,
  });
  expect(adaOption.textContent).toContain('Profile');
  fireEvent.click(adaOption.querySelector('button') as HTMLElement);
  await waitFor(() => expect(navSpy).toHaveBeenCalledWith('/ada-lovelace/'));
});

test('retries loading the Search dataset after a failure once the visitor clears and types again', async () => {
  let attempt = 0;
  const ada: Person = {
    id: 'p-ada',
    slug: 'ada-lovelace',
    name: 'Ada Lovelace',
    lifespan: { start: { year: 1815 }, end: { year: 1852 } },
    occupationDomain: 'science-technology',
    regionTags: ['northern-europe'],
    fameScore: 95,
    tagline: 'English mathematician',
    hasProfile: true,
  };
  const empty = { people: [], conflicts: [], milestones: [] };
  const loader: DatasetLoader = {
    getCachedCore: () => undefined,
    loadCore: vi.fn(async () => {
      attempt += 1;
      if (attempt === 1) throw new Error('offline');
      return { people: [ada], conflicts: [], milestones: [] };
    }),
    loadExtended: vi.fn(async () => empty),
    requestExtended: vi.fn(),
  };

  render(<LandingPage datasetLoader={loader} />);
  const search = screen.getByRole('combobox');
  fireEvent.change(search, { target: { value: 'Ada' } });
  expect(await screen.findByText(/Search is unavailable/i)).toBeTruthy();

  fireEvent.change(search, { target: { value: '' } });
  fireEvent.change(search, { target: { value: 'Ada' } });
  expect(
    await screen.findByRole('option', { name: /Ada Lovelace/i }),
  ).toBeTruthy();
  expect(loader.loadCore).toHaveBeenCalledTimes(2);
});

test('renders all 5 featured profile hooks linking directly to their anchored Profile Page passages', () => {
  render(<LandingPage />);
  const hooksRegion = screen.getByRole('region', {
    name: 'Five stories from the timeline',
  });
  const links = within(hooksRegion).getAllByRole('link');
  expect(links).toHaveLength(5);

  for (const [index, item] of CURIOSITIES.entries()) {
    const link = links[index];
    expect(link?.getAttribute('href')).toBe(
      `/${item.lead}/${entityLinkHash(item.anchor)}`,
    );
    expect(link?.textContent).toContain(formatCuriositySpan(item));
    expect(link?.textContent).toContain(item.name());
    expect(link?.textContent).toContain(item.lede());
  }
});

test('prefetches Profile Page assets, highlights marks on the panorama band, and tracks clicks', () => {
  const manifest = document.createElement('script');
  manifest.type = 'application/json';
  manifest.id = 'profile-prefetch';
  manifest.textContent = JSON.stringify([
    { href: '/assets/profile-abc.js', as: 'script' },
    { href: '/assets/profile-abc.css', as: 'style' },
  ]);
  document.head.append(manifest);
  const { container } = render(<LandingPage />);
  expect(document.head.querySelectorAll('link[rel="prefetch"]')).toHaveLength(
    0,
  );
  expect(container.querySelectorAll('[data-highlighted="true"]')).toHaveLength(
    0,
  );

  const michelangeloLink = screen.getByRole('link', {
    name: /Michelangelo/i,
  });
  fireEvent.focus(michelangeloLink);

  // Lead overlap highlights both Michelangelo and Leonardo da Vinci on the panorama.
  expect(container.querySelectorAll('[data-highlighted="true"]')).toHaveLength(
    2,
  );

  const hrefs = () =>
    [...document.head.querySelectorAll('link[rel="prefetch"]')].map((link) =>
      link.getAttribute('href'),
    );
  expect(hrefs()).toEqual([
    '/assets/profile-abc.js',
    '/assets/profile-abc.css',
    '/michelangelo/',
    '/profiles/en/michelangelo.json',
  ]);

  fireEvent.click(michelangeloLink);
  expect(trackEvent).toHaveBeenLastCalledWith('landing_cta_click', {
    curiosity: 'michelangelo-leonardo',
  });

  fireEvent.blur(michelangeloLink);
  expect(container.querySelectorAll('[data-highlighted="true"]')).toHaveLength(
    0,
  );

  const hagiaLink = screen.getByRole('link', {
    name: /Hagia Sophia/i,
  });
  fireEvent.pointerEnter(hagiaLink);
  expect(container.querySelectorAll('[data-highlighted="true"]')).toHaveLength(
    1,
  );
  expect(hrefs()).toEqual([
    '/assets/profile-abc.js',
    '/assets/profile-abc.css',
    '/michelangelo/',
    '/profiles/en/michelangelo.json',
    '/hagia-sophia/',
    '/profiles/en/hagia-sophia.json',
  ]);
});

test('renders the panoramic timeline band with the shared YearAxis and SVG marks in EN and RU', () => {
  const { container } = render(<LandingPage />);
  expect(container.querySelector('.year-axis-ruler')).toBeTruthy();
  expect(container.querySelectorAll('svg line').length).toBeGreaterThanOrEqual(
    1,
  );
  expect(
    container.querySelectorAll('svg circle').length,
  ).toBeGreaterThanOrEqual(1);
  const enLabels = Array.from(
    container.querySelectorAll('.year-axis-label'),
  ).map((el) => el.textContent);
  expect(enLabels).toContain('600 BCE');
  expect(enLabels).toContain('400 BCE');
  expect(enLabels).toContain('200 BCE');
  expect(enLabels).toContain('1 BCE');

  cleanup();
  overwriteGetLocale(() => 'ru');
  const ruRender = render(<LandingPage />);
  const ruLabels = Array.from(
    ruRender.container.querySelectorAll('.year-axis-label'),
  ).map((el) => el.textContent);
  expect(ruLabels).toContain('600 до н. э.');
  expect(ruLabels).toContain('400 до н. э.');
  expect(ruLabels).toContain('200 до н. э.');
  expect(ruLabels).toContain('1 до н. э.');
});
