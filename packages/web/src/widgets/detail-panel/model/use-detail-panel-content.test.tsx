import type { Profile } from '@o-tempora/shared-types';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { createMemoryEntityContentStore } from '../../../shared/api';
import {
  entityColor,
  LANE_FALLBACK_COLOR,
  type TimelineEntity,
} from '../../../shared/lib/entity';
import type { Person } from '../../../shared/types';
import { useDetailPanelContent } from './use-detail-panel-content';

afterEach(() => {
  cleanup();
});

function makePerson(overrides: Partial<Person> = {}): TimelineEntity {
  return {
    entityType: 'person',
    entity: {
      id: 'Q1',
      slug: 'sample-person',
      name: 'Sample Person',
      lifespan: { start: { year: 1800 }, end: { year: 1870 } },
      occupationDomain: 'science-technology',
      regionTags: [],
      fameScore: 90,
      tagline: 'Sample tagline',
      ...overrides,
    },
  };
}

const sampleProfile: Profile = {
  overview: 'Overview.',
  keyMoments: [],
  interestingFacts: [],
  connections: [
    {
      slug: 'known-target',
      name: 'Known Target',
      lane: 'people',
      reason: 'Shared work.',
    },
    {
      slug: 'unloaded-conflict',
      name: 'Unloaded Conflict',
      lane: 'conflicts',
      reason: 'Contemporaneous war.',
    },
  ],
  wikipediaUrl: 'https://en.wikipedia.org/wiki/Sample',
};

const sampleDetails = {
  description: 'A lead paragraph.',
  wikipediaUrl: 'https://en.wikipedia.org/wiki/Sample',
};

const findNone = () => null;

test('is undefined for null selection and never loads from the store', () => {
  const store = createMemoryEntityContentStore();
  const loadProfile = vi.spyOn(store, 'loadProfile');
  const loadDetails = vi.spyOn(store, 'loadDetails');

  const { result } = renderHook(() =>
    useDetailPanelContent(null, findNone, store),
  );
  expect(result.current.content).toBeUndefined();
  expect(result.current.connectionSlugs).toEqual([]);
  expect(loadProfile).not.toHaveBeenCalled();
  expect(loadDetails).not.toHaveBeenCalled();
});

test('loads a Profile, resolves Connection colors with fallback, exposes slugs, and caches synchronously', async () => {
  const loader = vi.fn(() => sampleProfile);
  const store = createMemoryEntityContentStore({
    profiles: { 'en/profiled-slug': loader },
  });

  const selected = makePerson({ slug: 'profiled-slug', hasProfile: true });
  const knownTarget = makePerson({
    id: 'Q2',
    slug: 'known-target',
    occupationDomain: 'arts',
  });
  const findBySlug = (slug: string) =>
    slug === 'known-target' ? knownTarget : null;

  const { result } = renderHook(() =>
    useDetailPanelContent(selected, findBySlug, store),
  );
  expect(result.current.content).toEqual({
    status: 'loading',
    kind: 'profile',
  });

  await waitFor(() => expect(result.current.content?.status).toBe('profile'));
  expect(result.current.connectionSlugs).toEqual([
    'known-target',
    'unloaded-conflict',
  ]);
  expect(result.current.content).toEqual({
    status: 'profile',
    profile: {
      overview: 'Overview.',
      keyMoments: [],
      interestingFacts: [],
      wikipediaUrl: 'https://en.wikipedia.org/wiki/Sample',
    },
    color: entityColor(selected),
    connections: [
      {
        slug: 'known-target',
        name: 'Known Target',
        reason: 'Shared work.',
        color: entityColor(knownTarget),
      },
      {
        slug: 'unloaded-conflict',
        name: 'Unloaded Conflict',
        reason: 'Contemporaneous war.',
        color: LANE_FALLBACK_COLOR.conflicts,
      },
    ],
  });

  // Reopening hits the synchronous cache without calling the loader again.
  const second = renderHook(() =>
    useDetailPanelContent(selected, findBySlug, store),
  );
  expect(second.result.current.content?.status).toBe('profile');
  expect(loader).toHaveBeenCalledTimes(1);
});

test('loads EntityDetails for non-Profile entities and caches synchronously', async () => {
  const loader = vi.fn(() => sampleDetails);
  const store = createMemoryEntityContentStore({
    details: { 'en/sample-slug-a': loader },
  });

  const entityA = makePerson({ slug: 'sample-slug-a' });
  const { result } = renderHook(() =>
    useDetailPanelContent(entityA, findNone, store),
  );
  expect(result.current.content).toEqual({
    status: 'loading',
    kind: 'details',
  });
  await waitFor(() =>
    expect(result.current.content).toEqual({
      status: 'details',
      details: sampleDetails,
    }),
  );
  expect(loader).toHaveBeenCalledTimes(1);

  const second = renderHook(() =>
    useDetailPanelContent(entityA, findNone, store),
  );
  expect(second.result.current.content).toEqual({
    status: 'details',
    details: sampleDetails,
  });
  expect(loader).toHaveBeenCalledTimes(1);
});

test('fails on load rejection and refetches on retry()', async () => {
  const loader = vi
    .fn<() => Promise<Profile>>()
    .mockRejectedValueOnce(new Error('500'))
    .mockResolvedValueOnce(sampleProfile);
  const store = createMemoryEntityContentStore({
    profiles: { 'en/retry-slug': loader },
  });

  const selected = makePerson({ slug: 'retry-slug', hasProfile: true });
  const { result } = renderHook(() =>
    useDetailPanelContent(selected, findNone, store),
  );
  await waitFor(() =>
    expect(result.current.content).toEqual({ status: 'failed' }),
  );

  act(() => result.current.retry());
  await waitFor(() => expect(result.current.content?.status).toBe('profile'));
  expect(loader).toHaveBeenCalledTimes(2);
});

test('ignores a stale response when selection changes mid-flight', async () => {
  let resolveFirst!: (value: Profile) => void;
  const firstPromise = new Promise<Profile>((resolve) => {
    resolveFirst = resolve;
  });

  const store = createMemoryEntityContentStore({
    profiles: {
      'en/slow-first': firstPromise,
      'en/fast-second': { ...sampleProfile, overview: 'Second entity.' },
    },
  });

  const first = makePerson({ id: 'Q1', slug: 'slow-first', hasProfile: true });
  const second = makePerson({
    id: 'Q2',
    slug: 'fast-second',
    hasProfile: true,
  });

  const { result, rerender } = renderHook(
    ({ entity }: { entity: TimelineEntity }) =>
      useDetailPanelContent(entity, findNone, store),
    { initialProps: { entity: first } },
  );
  expect(result.current.content).toEqual({
    status: 'loading',
    kind: 'profile',
  });

  rerender({ entity: second });
  await waitFor(() => expect(result.current.content?.status).toBe('profile'));
  if (result.current.content?.status === 'profile') {
    expect(result.current.content.profile.overview).toBe('Second entity.');
  }

  // Late resolution of the first request must not overwrite the second entity
  await act(async () => {
    resolveFirst({ ...sampleProfile, overview: 'Stale first.' });
    await Promise.resolve();
  });
  if (result.current.content?.status === 'profile') {
    expect(result.current.content.profile.overview).toBe('Second entity.');
  }
});
