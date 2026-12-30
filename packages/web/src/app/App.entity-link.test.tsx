import {
  act,
  cleanup,
  fireEvent,
  render,
  waitFor,
  within,
} from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { createMemoryDatasetLoader, type LocaleDatasets } from '../shared/api';
import * as routes from '../shared/config';
import type { Milestone, Person } from '../shared/types';
import { App } from './App';

const maryShelley: Person = {
  id: 'p-shelley',
  slug: 'mary-shelley',
  name: 'Mary Shelley',
  lifespan: { start: { year: 1797 }, end: { year: 1851 } },
  occupationDomain: 'arts',
  regionTags: ['northern-europe'],
  fameScore: 89,
  tagline: 'Author of Frankenstein',
  hasProfile: true,
};

const napoleon: Person = {
  id: 'p-napoleon',
  slug: 'napoleon',
  name: 'Napoleon',
  lifespan: { start: { year: 1769 }, end: { year: 1821 } },
  occupationDomain: 'institutions',
  regionTags: ['western-europe'],
  fameScore: 98,
  tagline: 'French military leader',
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

const yearWithoutASummer: Milestone = {
  id: 'm-ywas',
  slug: 'year-without-a-summer',
  name: 'Year Without a Summer',
  at: { year: 1816 },
  categoryGroup: 'social-culture',
  regionTags: ['western-europe'],
  fameScore: 72,
  tagline: '1816 volcanic winter',
};

const adaLovelace: Person = {
  id: 'p-ada',
  slug: 'ada-lovelace',
  name: 'Ada Lovelace',
  lifespan: { start: { year: 1815 }, end: { year: 1852 } },
  occupationDomain: 'science-technology',
  regionTags: ['northern-europe'],
  fameScore: 86,
  tagline: 'English mathematician and writer',
  hasProfile: true,
};

const core: LocaleDatasets = {
  people: [maryShelley, napoleon, adaLovelace],
  conflicts: [],
  milestones: [],
};

const extended: LocaleDatasets = {
  people: [babbage],
  conflicts: [],
  milestones: [yearWithoutASummer],
};

async function renderApp({
  delayExtended = false,
}: {
  delayExtended?: boolean;
} = {}) {
  let resolveExtended: () => void = () => {};
  const extendedEntry = delayExtended
    ? new Promise<LocaleDatasets>((resolve) => {
        resolveExtended = () => resolve(extended);
      })
    : extended;
  const datasetLoader = createMemoryDatasetLoader({
    core,
    extended: extendedEntry,
    waitForRequest: true,
  });
  const requestExtended = vi.spyOn(datasetLoader, 'requestExtended');
  let view!: ReturnType<typeof render>;
  await act(async () => {
    view = render(<App datasetLoader={datasetLoader} />);
  });
  return { ...view, requestExtended, resolveExtended };
}

beforeEach(() => {
  window.history.replaceState(null, '', '/timeline/');
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  window.history.replaceState(null, '', '/');
});

test('renders L1+L2 curated Profiles only, no Detail Level switch, no zoom buttons, and clicking a mark opens its Profile Page', async () => {
  const navSpy = vi.spyOn(routes, 'navigateTo').mockImplementation(() => {});
  const { container } = await renderApp();
  const view = within(container);

  expect(view.queryByRole('button', { name: /^Detail Level/ })).toBeNull();
  expect(view.queryByLabelText('Zoom in')).toBeNull();
  expect(container.querySelector('[data-entity-id="p-shelley"]')).toBeTruthy();
  expect(container.querySelector('[data-entity-id="p-ada"]')).toBeNull();
  expect(container.querySelector('[data-entity-id="p-babbage"]')).toBeNull();

  const mark = container.querySelector(
    '[data-entity-id="p-shelley"]',
  ) as Element;
  fireEvent.click(mark);
  expect(navSpy).toHaveBeenCalledWith('/mary-shelley/');
});

test('?e=<specialized-profiled-slug> pins a Specialized Profile without fetching extended data and links Back to profile', async () => {
  window.history.replaceState(null, '', '/timeline/?e=ada-lovelace');
  const navSpy = vi.spyOn(routes, 'navigateTo').mockImplementation(() => {});
  const { container, requestExtended } = await renderApp();
  const view = within(container);

  await waitFor(() =>
    expect(container.querySelector('[data-era-banner]')).toBeTruthy(),
  );
  expect(requestExtended).not.toHaveBeenCalled();
  expect(
    view.getByRole('link', { name: 'Back to profile' }).getAttribute('href'),
  ).toBe('/ada-lovelace/');
  const pinnedMark = container.querySelector('[data-entity-id="p-ada"]');
  expect(pinnedMark).toBeTruthy();
  fireEvent.click(pinnedMark as Element);
  expect(navSpy).toHaveBeenCalledWith('/ada-lovelace/');

  fireEvent.click(view.getByRole('button', { name: 'Clear' }));
  await waitFor(() =>
    expect(container.querySelector('[data-entity-id="p-ada"]')).toBeNull(),
  );
});

test('Search ignores active Timeline filters, loads extended data on demand, and routes to /<slug>/ or /entry/?s=<slug>', async () => {
  const navSpy = vi.spyOn(routes, 'navigateTo').mockImplementation(() => {});
  const { container, requestExtended, resolveExtended } = await renderApp({
    delayExtended: true,
  });
  const view = within(container);

  // Activate an Occupation filter that excludes Charles Babbage
  fireEvent.click(view.getByRole('button', { name: 'Filters' }));
  fireEvent.click(view.getByLabelText('Filter by Arts'));
  fireEvent.click(view.getByLabelText('Close filters'));

  const search = view.getByRole('combobox');
  fireEvent.focus(search);
  expect(requestExtended).toHaveBeenCalled();

  fireEvent.change(search, { target: { value: 'Babbage' } });
  await act(async () => resolveExtended());

  const option = await view.findByRole('option', { name: /Charles Babbage/i });
  expect(option).toBeTruthy();

  fireEvent.keyDown(search, { key: 'ArrowDown' });
  fireEvent.keyDown(search, { key: 'Enter' });
  expect(navSpy).toHaveBeenCalledWith('/entry/?s=charles-babbage');
});

test('?e=<profiled-slug> highlights the era band, shows banner with Back to profile, persists across filters, and clears ?e= on dismiss', async () => {
  window.history.replaceState(null, '', '/timeline/?e=mary-shelley');
  const { container, requestExtended } = await renderApp();
  const view = within(container);

  await waitFor(() =>
    expect(container.querySelector('[data-era-banner]')).toBeTruthy(),
  );
  expect(requestExtended).not.toHaveBeenCalled();
  expect(container.querySelector('[data-era-highlight="band"]')).toBeTruthy();
  expect(container.querySelector('[data-era-bound="start"]')).toBeTruthy();
  expect(container.querySelector('[data-era-bound="end"]')).toBeTruthy();
  expect(
    view.getByRole('link', { name: 'Back to profile' }).getAttribute('href'),
  ).toBe('/mary-shelley/');
  expect(
    view.getByRole('link', { name: 'RU — Русский' }).getAttribute('href'),
  ).toBe('/ru/timeline/?e=mary-shelley');

  // Filtering out Arts still keeps Mary Shelley pinned and the era lens active
  fireEvent.click(view.getByRole('button', { name: 'Filters' }));
  fireEvent.click(view.getByLabelText('Filter by Politics & Religion'));
  fireEvent.click(view.getByLabelText('Close filters'));
  expect(container.querySelector('[data-entity-id="p-shelley"]')).toBeTruthy();
  expect(container.querySelector('[data-era-banner]')).toBeTruthy();

  // Dismissing clears the band, banner, and ?e= from the URL
  fireEvent.click(view.getByRole('button', { name: 'Clear' }));
  expect(container.querySelector('[data-era-banner]')).toBeNull();
  expect(container.querySelector('[data-era-highlight]')).toBeNull();
  expect(window.location.search).toBe('');
  expect(
    view.getByRole('link', { name: 'RU — Русский' }).getAttribute('href'),
  ).toBe('/ru/timeline/');
});

test('?e=<unprofiled-point-milestone> loads extended data, draws crisp vertical line, pins temporary mark, and routes click to /entry/?s=<slug>', async () => {
  window.history.replaceState(null, '', '/timeline/?e=year-without-a-summer');
  const navSpy = vi.spyOn(routes, 'navigateTo').mockImplementation(() => {});
  const { container, requestExtended } = await renderApp();
  const view = within(container);

  await waitFor(() =>
    expect(
      container.querySelector('[data-era-highlight="point"]'),
    ).toBeTruthy(),
  );
  expect(requestExtended).toHaveBeenCalled();
  expect(container.querySelector('[data-era-banner]')?.textContent).toContain(
    'Viewing Year Without a Summer (1816)',
  );
  expect(
    view.getByRole('link', { name: 'Back to overview' }).getAttribute('href'),
  ).toBe('/entry/?s=year-without-a-summer');

  const pinnedMark = container.querySelector('[data-entity-id="m-ywas"]');
  expect(pinnedMark).toBeTruthy();
  fireEvent.click(pinnedMark as Element);
  expect(navSpy).toHaveBeenCalledWith('/entry/?s=year-without-a-summer');

  // Dismissing removes the temporary pinned mark too
  fireEvent.click(view.getByRole('button', { name: 'Clear' }));
  expect(container.querySelector('[data-era-banner]')).toBeNull();
  await waitFor(() =>
    expect(container.querySelector('[data-entity-id="m-ywas"]')).toBeNull(),
  );
});

test('unknown ?e=<slug> silently strips ?e= from URL', async () => {
  window.history.replaceState(null, '', '/timeline/?e=no-such-slug');
  const { container, requestExtended } = await renderApp();

  await waitFor(() => expect(window.location.search).toBe(''));
  expect(requestExtended).toHaveBeenCalled();
  expect(container.querySelector('[data-era-banner]')).toBeNull();
});

test('Help button and ? shortcut open the combined Help & About modal', async () => {
  const { container } = await renderApp();
  const view = within(container);

  fireEvent.keyDown(document, { key: '?' });
  const dialog = await view.findByRole('dialog', { name: 'Help & About' });
  expect(dialog.textContent).toContain('How to read the timeline');
  expect(dialog.textContent).toContain('Pantheon 2.0');
  expect(dialog.textContent).toContain('MIT');
});
