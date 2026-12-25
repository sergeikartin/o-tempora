import type { Profile } from '@o-tempora/shared-types';
import {
  act,
  cleanup,
  fireEvent,
  render,
  waitFor,
} from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { createMemoryEntityContentStore } from '../shared/api';
import type { Person } from '../shared/types';
import { App } from './App';
import { createMemoryDatasetLoader, type LocaleDatasets } from './datasets';

function person(id: string, fameScore: number): Person {
  return {
    id,
    slug: `slug-of-${id}`,
    name: id,
    lifespan: { start: { year: 1800 }, end: { year: 1850 } },
    occupationDomain: 'institutions',
    regionTags: [],
    fameScore,
    tagline: `tagline of ${id}`,
    hasProfile: true,
  };
}

const empty = { conflicts: [], milestones: [] };
const base: LocaleDatasets = {
  people: [person('origin', 95), person('shown', 92)],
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
    connections: [connection('shown'), connection('deeper')],
  },
};

async function renderApp() {
  const datasetLoader = createMemoryDatasetLoader({
    core: base,
    extended,
  });
  const contentStore = createMemoryEntityContentStore({ profiles });
  let view!: ReturnType<typeof render>;
  await act(async () => {
    view = render(
      <App datasetLoader={datasetLoader} contentStore={contentStore} />,
    );
  });
  return view;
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

beforeEach(() => {
  window.history.replaceState(null, '', '/?e=slug-of-origin');
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

test('a profiled Selection surfaces off-level Connections on the timeline without raising Detail Level, and removes them on close', async () => {
  const { container } = await renderApp();
  await waitFor(() =>
    expect(panelText(container)).toContain('overview of origin'),
  );
  expect(isLevelSelected(container, 'Mainstream')).toBe(true);
  await waitFor(() =>
    expect(container.querySelector('[data-entity-id="deeper"]')).toBeTruthy(),
  );

  await act(async () => {
    fireEvent.click(
      container.querySelector('button[aria-label="Close"]') as Element,
    );
  });
  await waitFor(() =>
    expect(container.querySelector('[data-entity-id="deeper"]')).toBeNull(),
  );
});
