import type { EntityDetails } from '@o-tempora/shared-types';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { createMemoryEntityContentStore } from '../../../shared/api';
import type { TimelineEntity } from '../../../shared/lib/entity';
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

const sampleDetails: EntityDetails = {
  description: 'A lead paragraph.',
  wikipediaUrl: 'https://en.wikipedia.org/wiki/Sample',
};

test('is undefined for null selection and never loads from the store', () => {
  const store = createMemoryEntityContentStore();
  const loadDetails = vi.spyOn(store, 'loadDetails');

  const { result } = renderHook(() => useDetailPanelContent(null, store));
  expect(result.current.content).toBeUndefined();
  expect(loadDetails).not.toHaveBeenCalled();
});

test('loads EntityDetails for non-Profile entities and caches synchronously', async () => {
  const loader = vi.fn(() => sampleDetails);
  const store = createMemoryEntityContentStore({
    details: { 'en/sample-slug-a': loader },
  });

  const entityA = makePerson({ slug: 'sample-slug-a' });
  const { result } = renderHook(() => useDetailPanelContent(entityA, store));
  expect(result.current.content).toEqual({ status: 'loading' });
  await waitFor(() =>
    expect(result.current.content).toEqual({
      status: 'details',
      details: sampleDetails,
    }),
  );
  expect(loader).toHaveBeenCalledTimes(1);

  const second = renderHook(() => useDetailPanelContent(entityA, store));
  expect(second.result.current.content).toEqual({
    status: 'details',
    details: sampleDetails,
  });
  expect(loader).toHaveBeenCalledTimes(1);
});

test('fails on load rejection and refetches on retry()', async () => {
  const loader = vi
    .fn<() => Promise<EntityDetails | null>>()
    .mockRejectedValueOnce(new Error('500'))
    .mockResolvedValueOnce(sampleDetails);
  const store = createMemoryEntityContentStore({
    details: { 'en/retry-slug': loader },
  });

  const selected = makePerson({ slug: 'retry-slug' });
  const { result } = renderHook(() => useDetailPanelContent(selected, store));
  await waitFor(() =>
    expect(result.current.content).toEqual({ status: 'failed' }),
  );

  act(() => result.current.retry());
  await waitFor(() =>
    expect(result.current.content).toEqual({
      status: 'details',
      details: sampleDetails,
    }),
  );
  expect(loader).toHaveBeenCalledTimes(2);
});

test('ignores a stale response when selection changes mid-flight', async () => {
  let resolveFirst!: (value: EntityDetails | null) => void;
  const firstPromise = new Promise<EntityDetails | null>((resolve) => {
    resolveFirst = resolve;
  });

  const store = createMemoryEntityContentStore({
    details: {
      'en/slow-first': firstPromise,
      'en/fast-second': { ...sampleDetails, description: 'Second entity.' },
    },
  });

  const first = makePerson({ id: 'Q1', slug: 'slow-first' });
  const second = makePerson({ id: 'Q2', slug: 'fast-second' });

  const { result, rerender } = renderHook(
    ({ entity }: { entity: TimelineEntity }) =>
      useDetailPanelContent(entity, store),
    { initialProps: { entity: first } },
  );
  expect(result.current.content).toEqual({ status: 'loading' });

  rerender({ entity: second });
  await waitFor(() => expect(result.current.content?.status).toBe('details'));
  if (result.current.content?.status === 'details') {
    expect(result.current.content.details?.description).toBe('Second entity.');
  }

  // Late resolution of the first request must not overwrite the second entity
  await act(async () => {
    resolveFirst({ ...sampleDetails, description: 'Stale first.' });
    await Promise.resolve();
  });
  if (result.current.content?.status === 'details') {
    expect(result.current.content.details?.description).toBe('Second entity.');
  }
});
