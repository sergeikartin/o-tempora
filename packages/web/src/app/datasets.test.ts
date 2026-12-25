import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, expect, test, vi } from 'vitest';
import { logError } from '../shared/lib/log-error';
import type { Person } from '../shared/types';
import {
  createMemoryDatasetLoader,
  createViteDatasetLoader,
  type LocaleDatasets,
  mergeDatasets,
  useLocaleDatasets,
  validateEntries,
} from './datasets';

vi.mock('../shared/lib/log-error', () => ({ logError: vi.fn() }));

function person(overrides: Partial<Person> = {}): Person {
  return {
    id: 'Q1',
    slug: 'Q1',
    name: 'Ada Lovelace',
    fameScore: 50,
    tagline: 'Mathematician',
    occupationDomain: 'science-technology',
    regionTags: ['western-europe'],
    lifespan: { start: { year: 1815 }, end: { year: 1852 } },
    ...overrides,
  };
}

const base: LocaleDatasets = {
  people: [person({ id: 'p1', slug: 'p1', name: 'P1' })],
  conflicts: [],
  milestones: [],
};

const extendedData: LocaleDatasets = {
  people: [
    person({ id: 'p3', slug: 'p3', name: 'P3' }),
    person({ id: 'p4', slug: 'p4', name: 'P4' }),
  ],
  conflicts: [],
  milestones: [],
};

beforeEach(() => {
  vi.mocked(logError).mockClear();
});

test('validateEntries keeps well-formed entries', () => {
  const entries = [person()];
  expect(validateEntries(entries, 'person')).toEqual(entries);
});

test('validateEntries drops an entry missing an id', () => {
  const entries = [person({ id: '' })];
  expect(validateEntries(entries, 'person')).toEqual([]);
});

test('validateEntries drops an entry with a non-finite primary year', () => {
  const entries = [person({ lifespan: { start: { year: Number.NaN } } })];
  expect(validateEntries(entries, 'person')).toEqual([]);
});

test('mergeDatasets concatenates tiers and returns base when extra is null', () => {
  expect(mergeDatasets(base, null)).toBe(base);
  expect(mergeDatasets(base, extendedData).people.map((p) => p.id)).toEqual([
    'p1',
    'p3',
    'p4',
  ]);
});

test('useLocaleDatasets starts with core, shows specialized/deep-cut loading, then merges extended', async () => {
  let resolveExtended!: (data: LocaleDatasets) => void;
  const loader = createMemoryDatasetLoader({
    core: base,
    extended: new Promise<LocaleDatasets>((resolve) => {
      resolveExtended = resolve;
    }),
  });

  const { result } = renderHook(() => useLocaleDatasets(loader));

  expect(result.current.datasets.people.map((p) => p.id)).toEqual(['p1']);
  expect(result.current.extendedStatus).toBe('loading');
  expect(result.current.loadingLevelIds).toEqual(['specialized', 'deep-cut']);

  await act(async () => {
    resolveExtended(extendedData);
  });

  await waitFor(() => {
    expect(result.current.datasets.people.map((p) => p.id)).toEqual([
      'p1',
      'p3',
      'p4',
    ]);
  });
  expect(result.current.extendedStatus).toBe('ready');
  expect(result.current.loadingLevelIds).toEqual([]);
});

test('requestLevel triggers extended load for specialized/deep-cut, and is a no-op for legendary/mainstream', () => {
  const loader = createMemoryDatasetLoader({
    core: base,
    extended: extendedData,
    waitForRequest: true,
  });
  const spy = vi.spyOn(loader, 'requestExtended');

  const { result } = renderHook(() => useLocaleDatasets(loader));

  act(() => result.current.requestLevel('specialized'));
  expect(spy).toHaveBeenCalledTimes(1);

  act(() => result.current.requestLevel('deep-cut'));
  expect(spy).toHaveBeenCalledTimes(2);

  act(() => result.current.requestLevel('mainstream'));
  act(() => result.current.requestLevel('legendary'));
  expect(spy).toHaveBeenCalledTimes(2);
});

test('useLocaleDatasets with eagerExtended requests extended on mount and reports failures', async () => {
  const loader = createMemoryDatasetLoader({
    core: base,
    extended: () => Promise.reject(new Error('network down')),
    waitForRequest: true,
  });
  const spy = vi.spyOn(loader, 'requestExtended');

  const { result } = renderHook(() =>
    useLocaleDatasets(loader, { eagerExtended: true }),
  );

  expect(spy).toHaveBeenCalledTimes(1);
  await waitFor(() => {
    expect(result.current.extendedStatus).toBe('failed');
  });
  expect(result.current.loadingLevelIds).toEqual([]);
  expect(result.current.datasets.people.map((p) => p.id)).toEqual(['p1']);
});

test('createViteDatasetLoader defers loading until called, caches core, and idle-prefetches extended', async () => {
  const coreEn = vi.fn(async () => ({ default: base }));
  const extendedEn = vi.fn(async () => ({ default: extendedData }));
  const idleCallbacks: Array<() => void> = [];

  const loader = createViteDatasetLoader({
    locale: 'en',
    importers: {
      core: { en: coreEn, ru: coreEn },
      extended: { en: extendedEn, ru: extendedEn },
    },
    isSlowConnection: () => false,
    scheduleIdle: (cb) => {
      idleCallbacks.push(cb);
    },
  });

  expect(coreEn).not.toHaveBeenCalled();
  expect(extendedEn).not.toHaveBeenCalled();
  expect(loader.getCachedCore()).toBeUndefined();

  const core = await loader.loadCore();
  expect(core.people.map((p) => p.id)).toEqual(['p1']);
  expect(loader.getCachedCore()).toBe(core);
  expect(coreEn).toHaveBeenCalledTimes(1);
  expect(extendedEn).not.toHaveBeenCalled();
  expect(idleCallbacks).toHaveLength(1);

  const extendedPromise = loader.loadExtended();
  idleCallbacks[0]?.();
  const ext = await extendedPromise;
  expect(ext.people.map((p) => p.id)).toEqual(['p3', 'p4']);
  expect(extendedEn).toHaveBeenCalledTimes(1);
});

test('createViteDatasetLoader skips idle prefetch on Save-Data and loads on requestExtended', async () => {
  const coreEn = vi.fn(async () => ({ default: base }));
  const extendedEn = vi.fn(async () => ({ default: extendedData }));
  const scheduleIdle = vi.fn();

  const loader = createViteDatasetLoader({
    locale: 'en',
    importers: {
      core: { en: coreEn, ru: coreEn },
      extended: { en: extendedEn, ru: extendedEn },
    },
    isSlowConnection: () => true,
    scheduleIdle,
  });

  await loader.loadCore();
  expect(scheduleIdle).not.toHaveBeenCalled();
  expect(extendedEn).not.toHaveBeenCalled();

  const extendedPromise = loader.loadExtended();
  loader.requestExtended();
  const ext = await extendedPromise;
  expect(ext.people.map((p) => p.id)).toEqual(['p3', 'p4']);
  expect(extendedEn).toHaveBeenCalledTimes(1);
});

test('createViteDatasetLoader logs extended prefetch failures once', async () => {
  const failure = new Error('chunk 404');
  const loader = createViteDatasetLoader({
    locale: 'en',
    importers: {
      core: {
        en: async () => ({ default: base }),
        ru: async () => ({ default: base }),
      },
      extended: {
        en: async () => {
          throw failure;
        },
        ru: async () => {
          throw failure;
        },
      },
    },
    isSlowConnection: () => true,
  });

  const promise = loader.loadExtended();
  loader.requestExtended();
  await expect(promise).rejects.toThrow('chunk 404');
  expect(logError).toHaveBeenCalledWith(failure, { detailLevel: 'extended' });
});
