import type { Profile } from '@o-tempora/shared-types';
import {
  act,
  cleanup,
  fireEvent,
  render,
  waitFor,
  within,
} from '@testing-library/react';
import { Suspense } from 'react';
import { afterEach, expect, test, vi } from 'vitest';
import { createMemoryEntityContentStore } from '../../shared/api';
import type { Person } from '../../shared/types';
import { createMemoryDatasetLoader, type LocaleDatasets } from '../datasets';
import { ProfilePageApp } from './ProfilePageApp';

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

const shelley: Person = {
  id: 'p-shelley',
  slug: 'mary-shelley',
  name: 'Mary Shelley',
  lifespan: { start: { year: 1797 }, end: { year: 1851 } },
  occupationDomain: 'arts',
  regionTags: ['northern-europe'],
  fameScore: 79.4,
  tagline: 'Author of Frankenstein',
  hasProfile: true,
};

const base: LocaleDatasets = {
  people: [ada],
  conflicts: [],
  milestones: [],
};

const extended: LocaleDatasets = {
  people: [shelley],
  conflicts: [],
  milestones: [],
};

const adaProfile: Profile = {
  overview: 'First computer programmer.',
  keyMoments: [
    {
      date: '1843',
      title: 'Notes on the Analytical Engine',
      text: 'Published the first algorithm.',
      startYear: 1843,
    },
  ],
  interestingFacts: [],
  connections: [],
  wikipediaUrl: 'https://en.wikipedia.org/wiki/Ada_Lovelace',
};

const shelleyProfile: Profile = {
  overview: 'Wrote Frankenstein at eighteen.',
  keyMoments: [],
  interestingFacts: [],
  connections: [],
  wikipediaUrl: 'https://en.wikipedia.org/wiki/Mary_Shelley',
};

async function renderProfilePage(
  pathname: string,
  contentStore: ReturnType<typeof createMemoryEntityContentStore>,
  datasetLoader = createMemoryDatasetLoader({
    core: base,
    extended,
    waitForRequest: true,
  }),
) {
  window.history.replaceState(null, '', pathname);
  let view!: ReturnType<typeof render>;
  await act(async () => {
    view = render(
      <Suspense fallback={null}>
        <ProfilePageApp
          datasetLoader={datasetLoader}
          contentStore={contentStore}
        />
      </Suspense>,
    );
  });
  return view;
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

test('loads the Profile through the injected EntityContentStore and DatasetLoader', async () => {
  const store = createMemoryEntityContentStore({
    profiles: { 'en/ada-lovelace': adaProfile },
  });
  const { container } = await renderProfilePage('/ada-lovelace/', store);

  await waitFor(() =>
    expect(container.textContent).toContain('First computer programmer.'),
  );
  expect(container.textContent).toContain('Ada Lovelace');
});

test('eagerly requests extended datasets so extended-tier subjects load', async () => {
  const store = createMemoryEntityContentStore({
    profiles: { 'en/mary-shelley': shelleyProfile },
  });
  const { container } = await renderProfilePage('/mary-shelley/', store);

  await waitFor(() =>
    expect(container.textContent).toContain('Wrote Frankenstein at eighteen.'),
  );
  expect(container.textContent).toContain('Mary Shelley');
});

test('shows a retry button when loading fails and recovers on retry', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  const loader = vi
    .fn<() => Promise<Profile>>()
    .mockRejectedValueOnce(new Error('500'))
    .mockResolvedValueOnce(adaProfile);
  const store = createMemoryEntityContentStore({
    profiles: { 'en/ada-lovelace': loader },
  });

  const { container } = await renderProfilePage('/ada-lovelace/', store);
  const view = within(container);

  const retryButton = await view.findByRole('button', { name: 'Try again' });
  expect(container.textContent).toContain('Couldn’t load details.');

  await act(async () => {
    fireEvent.click(retryButton);
  });

  await waitFor(() =>
    expect(container.textContent).toContain('First computer programmer.'),
  );
  expect(loader).toHaveBeenCalledTimes(2);
});

test('shows Profile not found for an unknown slug without offering retry', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  const store = createMemoryEntityContentStore();
  const { container } = await renderProfilePage('/no-such-slug/', store);
  const view = within(container);

  await waitFor(() =>
    expect(container.textContent).toContain('Profile not found.'),
  );
  expect(view.queryByRole('button', { name: 'Try again' })).toBeNull();
});

test('? keyboard shortcut opens the Help modal through shared AppChrome', async () => {
  const store = createMemoryEntityContentStore({
    profiles: { 'en/ada-lovelace': adaProfile },
  });
  const { container } = await renderProfilePage('/ada-lovelace/', store);
  await waitFor(() =>
    expect(container.textContent).toContain('First computer programmer.'),
  );

  fireEvent.keyDown(document, { key: '?' });
  const dialog = await within(container).findByRole('dialog');
  expect(dialog.textContent).toContain('About');
});
