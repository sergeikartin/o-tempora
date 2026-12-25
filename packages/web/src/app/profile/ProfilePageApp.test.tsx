import type { Profile } from '@o-tempora/shared-types';
import { act, cleanup, waitFor } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { createMemoryEntityContentStore } from '../../shared/api';
import type { Person } from '../../shared/types';
import type { LocaleDatasets } from '../locale-datasets';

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

const base: LocaleDatasets = {
  people: [ada],
  conflicts: [],
  milestones: [],
};

const empty: LocaleDatasets = {
  people: [],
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

async function renderProfilePage(
  pathname: string,
  contentStore: ReturnType<typeof createMemoryEntityContentStore>,
) {
  window.history.replaceState(null, '', pathname);
  vi.resetModules();
  vi.doMock('../locale-datasets', () => ({
    localeDatasetsPromise: Promise.resolve(base),
    extendedDatasetPromise: Promise.resolve(empty),
    requestExtendedLoad: () => {},
  }));
  const rtl = await import('@testing-library/react');
  const { Suspense } = await import('react');
  const { ProfilePageApp } = await import('./ProfilePageApp');
  let view!: ReturnType<typeof rtl.render>;
  await act(async () => {
    view = rtl.render(
      <Suspense fallback={null}>
        <ProfilePageApp contentStore={contentStore} />
      </Suspense>,
    );
  });
  return { ...view, rtl };
}

afterEach(() => {
  cleanup();
  vi.doUnmock('../locale-datasets');
  vi.restoreAllMocks();
});

test('loads the Profile through the injected EntityContentStore', async () => {
  const store = createMemoryEntityContentStore({
    profiles: { 'en/ada-lovelace': adaProfile },
  });
  const { container } = await renderProfilePage('/ada-lovelace/', store);

  await waitFor(() =>
    expect(container.textContent).toContain('First computer programmer.'),
  );
  expect(container.textContent).toContain('Ada Lovelace');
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

  const { container, rtl } = await renderProfilePage('/ada-lovelace/', store);
  const view = rtl.within(container);

  const retryButton = await view.findByRole('button', { name: 'Try again' });
  expect(container.textContent).toContain('Couldn’t load details.');

  await act(async () => {
    rtl.fireEvent.click(retryButton);
  });

  await waitFor(() =>
    expect(container.textContent).toContain('First computer programmer.'),
  );
  expect(loader).toHaveBeenCalledTimes(2);
});

test('shows Profile not found for an unknown slug without offering retry', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  const store = createMemoryEntityContentStore();
  const { container, rtl } = await renderProfilePage('/no-such-slug/', store);
  const view = rtl.within(container);

  await waitFor(() =>
    expect(container.textContent).toContain('Profile not found.'),
  );
  expect(view.queryByRole('button', { name: 'Try again' })).toBeNull();
});
