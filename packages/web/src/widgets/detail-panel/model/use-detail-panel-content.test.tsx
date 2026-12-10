import { detailBucketForSlug, type Profile } from '@o-tempora/shared-types';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import type { Person } from '../../../shared/types';
import {
  type DetailPanelEntity,
  LANE_FALLBACK_COLOR,
  laneColor,
} from '../lib/build-drawer-content';
import {
  clearDetailPanelCache,
  useDetailPanelContent,
} from './use-detail-panel-content';

afterEach(() => {
  cleanup();
  clearDetailPanelCache();
  vi.unstubAllGlobals();
});

function makePerson(overrides: Partial<Person> = {}): DetailPanelEntity {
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

test('is undefined for null selection and never fetches', () => {
  const fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
  const { result } = renderHook(() => useDetailPanelContent(null, findNone));
  expect(result.current.content).toBeUndefined();
  expect(result.current.connectionSlugs).toEqual([]);
  expect(fetchMock).not.toHaveBeenCalled();
});

test('loads a Profile, resolves Connection colors with fallback, exposes slugs, and caches synchronously', async () => {
  const fetchMock = vi.fn().mockResolvedValue({
    ok: true,
    json: () => Promise.resolve(sampleProfile),
  });
  vi.stubGlobal('fetch', fetchMock);

  const selected = makePerson({ slug: 'profiled-slug', hasProfile: true });
  const knownTarget = makePerson({
    id: 'Q2',
    slug: 'known-target',
    occupationDomain: 'arts',
  });
  const findBySlug = (slug: string) =>
    slug === 'known-target' ? knownTarget : null;

  const { result } = renderHook(() =>
    useDetailPanelContent(selected, findBySlug),
  );
  expect(result.current.content).toEqual({
    status: 'loading',
    kind: 'profile',
  });

  await waitFor(() => expect(result.current.content?.status).toBe('profile'));
  expect(fetchMock).toHaveBeenCalledWith('/profiles/en/profiled-slug.json');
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
    color: laneColor(selected),
    connections: [
      {
        slug: 'known-target',
        name: 'Known Target',
        reason: 'Shared work.',
        color: laneColor(knownTarget),
      },
      {
        slug: 'unloaded-conflict',
        name: 'Unloaded Conflict',
        reason: 'Contemporaneous war.',
        color: LANE_FALLBACK_COLOR.conflicts,
      },
    ],
  });

  // Reopening hits the synchronous cache without refetching
  const second = renderHook(() => useDetailPanelContent(selected, findBySlug));
  expect(second.result.current.content?.status).toBe('profile');
  expect(fetchMock).toHaveBeenCalledTimes(1);
});

test('fetches the deterministic Detail bucket and caches it for other slugs in the same bucket', async () => {
  const slugA = 'sample-slug-a';
  const bucket = detailBucketForSlug(slugA);
  // Find another slug hashing to the same bucket
  let slugB = 'sample-slug-b';
  for (let i = 0; i < 200; i += 1) {
    const candidate = `same-bucket-${i}`;
    if (detailBucketForSlug(candidate) === bucket) {
      slugB = candidate;
      break;
    }
  }
  const detailsB = {
    description: 'Second entity.',
    wikipediaUrl: 'https://en.wikipedia.org/wiki/Second',
  };

  const fetchMock = vi.fn().mockResolvedValue({
    ok: true,
    json: () => Promise.resolve({ [slugA]: sampleDetails, [slugB]: detailsB }),
  });
  vi.stubGlobal('fetch', fetchMock);

  const entityA = makePerson({ slug: slugA });
  const { result } = renderHook(() => useDetailPanelContent(entityA, findNone));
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
  expect(fetchMock).toHaveBeenCalledWith(`/details/en/${bucket}.json`);
  expect(fetchMock).toHaveBeenCalledTimes(1);

  const entityB = makePerson({ id: 'Q2', slug: slugB });
  const second = renderHook(() => useDetailPanelContent(entityB, findNone));
  expect(second.result.current.content).toEqual({
    status: 'details',
    details: detailsB,
  });
  expect(fetchMock).toHaveBeenCalledTimes(1);
});

test('fails on a non-OK response and refetches on retry()', async () => {
  const fetchMock = vi
    .fn()
    .mockResolvedValueOnce({ ok: false, status: 500 })
    .mockResolvedValueOnce({
      ok: true,
      json: () => Promise.resolve(sampleProfile),
    });
  vi.stubGlobal('fetch', fetchMock);

  const selected = makePerson({ slug: 'retry-slug', hasProfile: true });
  const { result } = renderHook(() =>
    useDetailPanelContent(selected, findNone),
  );
  await waitFor(() =>
    expect(result.current.content).toEqual({ status: 'failed' }),
  );

  act(() => result.current.retry());
  await waitFor(() => expect(result.current.content?.status).toBe('profile'));
  expect(fetchMock).toHaveBeenCalledTimes(2);
});

test('ignores a stale response when selection changes mid-flight', async () => {
  let resolveFirst!: (value: unknown) => void;
  const firstPromise = new Promise((resolve) => {
    resolveFirst = resolve;
  });

  const fetchMock = vi
    .fn()
    .mockReturnValueOnce(firstPromise)
    .mockResolvedValueOnce({
      ok: true,
      json: () =>
        Promise.resolve({ ...sampleProfile, overview: 'Second entity.' }),
    });
  vi.stubGlobal('fetch', fetchMock);

  const first = makePerson({ id: 'Q1', slug: 'slow-first', hasProfile: true });
  const second = makePerson({
    id: 'Q2',
    slug: 'fast-second',
    hasProfile: true,
  });

  const { result, rerender } = renderHook(
    ({ entity }: { entity: DetailPanelEntity }) =>
      useDetailPanelContent(entity, findNone),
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
    resolveFirst({
      ok: true,
      json: () =>
        Promise.resolve({ ...sampleProfile, overview: 'Stale first.' }),
    });
    await Promise.resolve();
  });
  if (result.current.content?.status === 'profile') {
    expect(result.current.content.profile.overview).toBe('Second entity.');
  }
});
