import type { EntityDetails, Profile } from '@o-tempora/shared-types';
import {
  act,
  cleanup,
  fireEvent,
  render,
  waitFor,
  within,
} from '@testing-library/react';
import { Suspense } from 'react';
import { hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { afterEach, expect, test, vi } from 'vitest';
import {
  createMemoryDatasetLoader,
  createMemoryEntityContentStore,
  type LocaleDatasets,
} from '../../shared/api';
import * as routes from '../../shared/config';
import { overwriteGetLocale } from '../../shared/paraglide/runtime.js';
import type { Person } from '../../shared/types';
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

const base: LocaleDatasets = {
  people: [ada],
  conflicts: [],
  milestones: [],
};

const extended: LocaleDatasets = {
  people: [shelley, babbage],
  conflicts: [],
  milestones: [],
};

const adaProfile: Profile = {
  overview: 'First computer programmer.',
  keyMoments: [
    {
      date: '1843',
      at: { year: 1843 },
      title: 'Notes on the Analytical Engine',
      text: 'Published the first algorithm.',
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

const babbageDetails: EntityDetails = {
  description: 'Charles Babbage originated the concept of a digital computer.',
  wikipediaUrl: 'https://en.wikipedia.org/wiki/Charles_Babbage',
};

async function renderProfilePage(
  url: string,
  contentStore: ReturnType<typeof createMemoryEntityContentStore>,
  datasetLoader = createMemoryDatasetLoader({
    core: base,
    extended,
    waitForRequest: true,
  }),
) {
  window.history.replaceState(null, '', url);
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
  overwriteGetLocale(() => 'en');
  document.title = 'O Tempora';
  vi.restoreAllMocks();
  window.history.replaceState(null, '', '/');
});

test('loads the Profile through the injected EntityContentStore and DatasetLoader with footer and no Help button', async () => {
  const store = createMemoryEntityContentStore({
    profiles: { 'en/ada-lovelace': adaProfile },
  });
  const { container } = await renderProfilePage('/ada-lovelace/', store);
  const view = within(container);

  await waitFor(() =>
    expect(container.textContent).toContain('First computer programmer.'),
  );
  expect(container.textContent).toContain('Ada Lovelace');
  expect(view.queryByRole('button', { name: 'Help & About' })).toBeNull();
  expect(view.getByRole('contentinfo').textContent).toContain(
    'Data & licenses',
  );

  // Pressing ? does not open a Help dialog on Profile Pages
  fireEvent.keyDown(document, { key: '?' });
  expect(view.queryByRole('dialog')).toBeNull();
});

test('defers extended dataset on core Profile Pages until Search focus', async () => {
  const loader = createMemoryDatasetLoader({
    core: base,
    extended,
    waitForRequest: true,
  });
  const requestSpy = vi.spyOn(loader, 'requestExtended');
  const store = createMemoryEntityContentStore({
    profiles: { 'en/ada-lovelace': adaProfile },
    eager: true,
  });

  const { container } = await renderProfilePage(
    '/ada-lovelace/',
    store,
    loader,
  );
  const view = within(container);

  expect(requestSpy).not.toHaveBeenCalled();

  fireEvent.focus(view.getByRole('combobox'));
  expect(requestSpy).toHaveBeenCalledTimes(1);

  await waitFor(() =>
    expect(container.textContent).toContain('Charles Babbage'),
  );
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

test('/entry/?s=<profiled-slug> redirects via replaceLocation to /<slug>/', async () => {
  const replaceSpy = vi
    .spyOn(routes, 'replaceLocation')
    .mockImplementation(() => {});
  const store = createMemoryEntityContentStore();

  await renderProfilePage('/entry/?s=ada-lovelace', store);

  await waitFor(() =>
    expect(replaceSpy).toHaveBeenCalledWith('/ada-lovelace/'),
  );
});

test('/entry/?s=<unprofiled-slug> renders Overview Page, updates document.title, and recovers from detail error', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  const loader = vi
    .fn<() => Promise<EntityDetails | null>>()
    .mockRejectedValueOnce(new Error('500'))
    .mockResolvedValueOnce(babbageDetails);
  const store = createMemoryEntityContentStore({
    details: { 'en/charles-babbage': loader },
  });

  const { container } = await renderProfilePage(
    '/entry/?s=charles-babbage',
    store,
  );
  const view = within(container);

  await waitFor(() =>
    expect(document.title).toBe('Charles Babbage — O Tempora'),
  );
  expect(
    view.getByRole('heading', { level: 1, name: 'Charles Babbage' }),
  ).toBeTruthy();
  expect(container.querySelector('[data-profile-timeline]')).toBeTruthy();
  expect(view.getByRole('contentinfo').textContent).toContain(
    'Data & licenses',
  );

  const retryButton = await view.findByRole('button', { name: 'Try again' });
  await act(async () => {
    fireEvent.click(retryButton);
  });

  await waitFor(() =>
    expect(container.textContent).toContain(
      'Charles Babbage originated the concept of a digital computer.',
    ),
  );
  expect(
    view
      .getByRole('link', { name: 'Read on Wikipedia ↗' })
      .getAttribute('href'),
  ).toBe('https://en.wikipedia.org/wiki/Charles_Babbage');
  expect(container.textContent).not.toMatch(/from Wikipedia/i);
});

test('/entry/ with missing or unknown slug shows fallback links to Landing and Timeline', async () => {
  const store = createMemoryEntityContentStore();
  const { container } = await renderProfilePage('/entry/', store);
  const view = within(container);

  expect(container.textContent).toContain(
    'Search for a person, conflict, or milestone to explore.',
  );
  expect(
    view.getByRole('link', { name: 'Back to home' }).getAttribute('href'),
  ).toBe('/');
  expect(
    view
      .getByRole('link', { name: 'Explore the timeline →' })
      .getAttribute('href'),
  ).toBe('/timeline/');

  cleanup();
  const unknown = await renderProfilePage('/entry/?s=no-such-entity', store);
  await waitFor(() =>
    expect(unknown.container.textContent).toContain('Entry not found.'),
  );
});

test('renders Overview Page in Russian locale with Russian footer and Wikipedia link', async () => {
  overwriteGetLocale(() => 'ru');
  const store = createMemoryEntityContentStore({
    details: {
      'ru/charles-babbage': {
        description: 'Английский математик и изобретатель.',
        wikipediaUrl: 'https://ru.wikipedia.org/wiki/Бэббидж,_Чарльз',
      },
    },
  });

  const { container } = await renderProfilePage(
    '/ru/entry/?s=charles-babbage',
    store,
  );
  const view = within(container);

  await waitFor(() =>
    expect(container.textContent).toContain(
      'Английский математик и изобретатель.',
    ),
  );
  expect(view.getByRole('link', { name: 'Читать в Википедии ↗' })).toBeTruthy();
  expect(view.getByRole('contentinfo').textContent).toContain(
    'Данные и лицензии',
  );
  expect(
    container.querySelector('[data-switch-language]')?.getAttribute('href'),
  ).toBe('/entry/?s=charles-babbage');
  expect(container.querySelector('header a')?.getAttribute('href')).toBe(
    '/ru/',
  );
  expect(
    view.getByRole('link', { name: /Эпоха на шкале/i }).getAttribute('href'),
  ).toBe('/ru/timeline/?e=charles-babbage');
});

test('prerendered Profile HTML hydrates cleanly without mismatches, including #moment-1 arrivals', async () => {
  const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
  const ssrLoader = createMemoryDatasetLoader({
    core: base,
    extended,
    waitForRequest: true,
  });
  const ssrStore = createMemoryEntityContentStore({
    profiles: { 'en/ada-lovelace': adaProfile },
    eager: true,
  });

  const ssrHtml = renderToString(
    <ProfilePageApp
      datasetLoader={ssrLoader}
      contentStore={ssrStore}
      initialSlug="ada-lovelace"
      hasSiblingLocale
    />,
  );
  expect(ssrHtml).toContain('Ada Lovelace');
  expect(ssrHtml).toContain('First computer programmer.');
  expect(ssrHtml).toContain('href="/ru/ada-lovelace/"');

  const altLink = document.createElement('link');
  altLink.rel = 'alternate';
  altLink.hreflang = 'ru';
  altLink.href = 'https://otempora.info/ru/ada-lovelace/';
  document.head.appendChild(altLink);

  const container = document.createElement('div');
  container.innerHTML = ssrHtml;
  document.body.appendChild(container);
  window.history.replaceState(null, '', '/ada-lovelace/#moment-1');

  const clientLoader = createMemoryDatasetLoader({
    core: base,
    extended,
    waitForRequest: true,
  });
  const clientStore = createMemoryEntityContentStore({
    profiles: { 'en/ada-lovelace': adaProfile },
    eager: true,
  });

  let root!: ReturnType<typeof hydrateRoot>;
  try {
    await act(async () => {
      root = hydrateRoot(
        container,
        <ProfilePageApp
          datasetLoader={clientLoader}
          contentStore={clientStore}
        />,
      );
    });

    expect(errorSpy).not.toHaveBeenCalled();
    await waitFor(() =>
      expect(
        container.querySelector('#moment-1')?.getAttribute('data-anchored'),
      ).toBe('true'),
    );
  } finally {
    await act(async () => {
      root?.unmount();
    });
    container.remove();
    altLink.remove();
  }
});
