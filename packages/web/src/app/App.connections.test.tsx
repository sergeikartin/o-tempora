import type { Profile } from '@o-tempora/shared-types';
import {
  act,
  cleanup,
  fireEvent,
  render,
  waitFor,
  within,
} from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { createMemoryEntityContentStore } from '../shared/api';
import type { Person } from '../shared/types';
import { App } from './App';
import { createMemoryDatasetLoader, type LocaleDatasets } from './datasets';

function person(
  id: string,
  fameScore: number,
  occupationDomain: Person['occupationDomain'] = 'institutions',
): Person {
  return {
    id,
    slug: `slug-of-${id}`,
    name: id,
    lifespan: { start: { year: 1800 }, end: { year: 1850 } },
    occupationDomain,
    regionTags: [],
    fameScore,
    tagline: `tagline of ${id}`,
    hasProfile: true,
  };
}

const empty = { conflicts: [], milestones: [] };
const base: LocaleDatasets = {
  people: [
    person('origin', 95),
    person('shown', 92),
    // Hidden by any Domain filter that excludes 'arts'.
    person('artist', 93, 'arts'),
  ],
  ...empty,
};
const extended: LocaleDatasets = { people: [person('deeper', 86)], ...empty };

const connection = (id: string) => ({
  slug: `slug-of-${id}`,
  name: id,
  reason: `why ${id}`,
  lane: 'people' as const,
});

const profiles: Record<string, Profile> = {
  'slug-of-origin': {
    overview: 'overview of origin',
    wikipediaUrl: 'https://en.wikipedia.org/wiki/Origin',
    keyMoments: [],
    interestingFacts: [],
    connections: [
      connection('shown'),
      connection('artist'),
      connection('deeper'),
    ],
  },
  'slug-of-shown': {
    overview: 'overview of shown',
    wikipediaUrl: 'https://en.wikipedia.org/wiki/Shown',
    keyMoments: [],
    interestingFacts: [],
    connections: [connection('origin')],
  },
  'slug-of-deeper': {
    overview: 'overview of deeper',
    wikipediaUrl: 'https://en.wikipedia.org/wiki/Deeper',
    keyMoments: [],
    interestingFacts: [],
    connections: [],
  },
};

async function renderApp({ delayExtended = false } = {}) {
  let resolveExtended = () => {};
  const extendedEntry = delayExtended
    ? new Promise<LocaleDatasets>((resolve) => {
        resolveExtended = () => resolve(extended);
      })
    : extended;
  const datasetLoader = createMemoryDatasetLoader({
    core: base,
    extended: extendedEntry,
  });
  const requestExtended = vi.spyOn(datasetLoader, 'requestExtended');
  const contentStore = createMemoryEntityContentStore({ profiles });
  let view!: ReturnType<typeof render>;
  await act(async () => {
    view = render(
      <App datasetLoader={datasetLoader} contentStore={contentStore} />,
    );
  });
  return { ...view, requestExtended, resolveExtended };
}

function panelText(container: HTMLElement) {
  return Array.from(container.querySelectorAll('aside'))
    .filter((aside) => !aside.hasAttribute('inert'))
    .map((aside) => aside.textContent)
    .join(' ');
}

function isLevelSelected(container: HTMLElement, label: string) {
  const trigger = container.querySelector(
    'fieldset[aria-label="Detail Level"] > button',
  );
  return trigger?.textContent?.includes(label) ?? false;
}

function connectionButton(container: HTMLElement, name: string) {
  const button = Array.from(
    container.querySelectorAll('aside:not([inert]) button'),
  ).find((candidate) => candidate.textContent?.includes(`why ${name}`));
  expect(button, `Connection to ${name}`).toBeTruthy();
  return button as Element;
}

beforeEach(() => {
  window.history.replaceState(null, '', '/?e=slug-of-origin');
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

test('opening a Connection pushes a history entry and Back returns to the previous panel', async () => {
  const { container } = await renderApp();
  await waitFor(() =>
    expect(panelText(container)).toContain('overview of origin'),
  );
  const lengthBefore = window.history.length;

  await act(async () => {
    fireEvent.click(connectionButton(container, 'shown'));
  });
  await waitFor(() =>
    expect(panelText(container)).toContain('overview of shown'),
  );
  expect(window.location.search).toBe('?e=slug-of-shown');
  expect(window.history.length).toBe(lengthBefore + 1);

  await act(async () => {
    window.history.back();
    await new Promise((resolve) => setTimeout(resolve, 50));
  });
  await waitFor(() =>
    expect(panelText(container)).toContain('overview of origin'),
  );
  expect(window.location.search).toBe('?e=slug-of-origin');
});

test('a Connection clicked before its dataset arrives opens when the target loads', async () => {
  const { container, requestExtended, resolveExtended } = await renderApp({
    delayExtended: true,
  });
  await waitFor(() =>
    expect(panelText(container)).toContain('overview of origin'),
  );
  const lengthBefore = window.history.length;
  requestExtended.mockClear();

  await act(async () => {
    fireEvent.click(connectionButton(container, 'deeper'));
  });
  expect(requestExtended).toHaveBeenCalled();
  expect(window.location.search).toBe('?e=slug-of-origin');
  expect(window.history.length).toBe(lengthBefore);

  await act(async () => resolveExtended());
  await waitFor(() =>
    expect(panelText(container)).toContain('overview of deeper'),
  );
  expect(isLevelSelected(container, 'Mainstream')).toBe(true);
  expect(window.location.search).toBe('?e=slug-of-deeper');

  window.history.back();
  await waitFor(() => expect(window.location.search).toBe('?e=slug-of-origin'));
  await waitFor(() =>
    expect(panelText(container)).toContain('overview of origin'),
  );
});

test('a newer Connection supersedes one waiting on its dataset', async () => {
  const { container, resolveExtended } = await renderApp({
    delayExtended: true,
  });
  await waitFor(() =>
    expect(panelText(container)).toContain('overview of origin'),
  );

  await act(async () => {
    fireEvent.click(connectionButton(container, 'deeper'));
  });
  await act(async () => {
    fireEvent.click(connectionButton(container, 'shown'));
  });
  await waitFor(() =>
    expect(panelText(container)).toContain('overview of shown'),
  );

  await act(async () => resolveExtended());
  expect(panelText(container)).toContain('overview of shown');
  expect(window.location.search).toBe('?e=slug-of-shown');
});

test('a Connection below the current Detail Level shows no level badge, surfaces on the timeline, and opens without raising Detail Level', async () => {
  const { container } = await renderApp();
  await waitFor(() =>
    expect(panelText(container)).toContain('overview of origin'),
  );
  expect(isLevelSelected(container, 'Mainstream')).toBe(true);
  expect(connectionButton(container, 'deeper').textContent).not.toContain(
    'Appears at',
  );
  expect(connectionButton(container, 'shown').textContent).not.toContain(
    'Appears at',
  );
  // Surfaced because it is a Connection of the active Selection.
  await waitFor(() =>
    expect(container.querySelector('[data-entity-id="deeper"]')).toBeTruthy(),
  );

  await act(async () => {
    fireEvent.click(connectionButton(container, 'deeper'));
  });
  await waitFor(() =>
    expect(panelText(container)).toContain('overview of deeper'),
  );
  expect(isLevelSelected(container, 'Mainstream')).toBe(true);
  expect(window.location.search).toBe('?e=slug-of-deeper');
  expect(container.querySelector('[data-entity-id="deeper"]')).toBeTruthy();

  await act(async () => {
    fireEvent.click(
      container.querySelector('button[aria-label="Close"]') as Element,
    );
  });
  await waitFor(() =>
    expect(container.querySelector('[data-entity-id="deeper"]')).toBeNull(),
  );
});

test('a Filter that hides a Connection target does not remove it from the list', async () => {
  const { container } = await renderApp();
  await waitFor(() =>
    expect(panelText(container)).toContain('overview of origin'),
  );

  await act(async () => {
    fireEvent.click(
      within(container).getByRole('button', { name: /^Filters/ }),
    );
  });
  await act(async () => {
    fireEvent.click(within(container).getByLabelText('Filter by Sports'));
  });
  await waitFor(() =>
    expect(container.querySelector('[data-entity-id="artist"]')).toBeNull(),
  );

  expect(connectionButton(container, 'artist')).toBeTruthy();
  expect(connectionButton(container, 'shown')).toBeTruthy();
});
