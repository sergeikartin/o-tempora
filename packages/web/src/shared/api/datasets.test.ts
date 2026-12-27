import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import * as logErrorModule from '../lib/log-error';
import type { Person } from '../types';
import {
  createMemoryDatasetLoader,
  createViteDatasetLoader,
  type LocaleDatasets,
  mergeDatasets,
  useLocaleDatasets,
  validateEntries,
} from './datasets';

let logError: ReturnType<typeof vi.spyOn>;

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
  logError = vi.spyOn(logErrorModule, 'logError').mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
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

test('useLocaleDatasets starts with core, reports loading, then merges extended', async () => {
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

test('createViteDatasetLoader evicts rejected core and extended promises so retries refetch without looping idle prefetch', async () => {
  let coreAttempts = 0;
  let extendedAttempts = 0;
  const idleCallbacks: Array<() => void> = [];
  const failure = new Error('chunk 404');

  const coreEn = vi.fn(async () => {
    coreAttempts += 1;
    if (coreAttempts === 1) throw failure;
    return { default: base };
  });
  const extendedEn = vi.fn(async () => {
    extendedAttempts += 1;
    if (extendedAttempts === 1) throw failure;
    return { default: extendedData };
  });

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

  await expect(loader.loadCore()).rejects.toThrow('chunk 404');
  expect(loader.getCachedCore()).toBeUndefined();

  const core = await loader.loadCore();
  expect(core.people.map((p) => p.id)).toEqual(['p1']);
  expect(coreEn).toHaveBeenCalledTimes(2);
  expect(idleCallbacks).toHaveLength(1);

  const firstExtended = loader.loadExtended();
  idleCallbacks[0]?.();
  await expect(firstExtended).rejects.toThrow('chunk 404');
  expect(logError).toHaveBeenCalledWith(failure, { detailLevel: 'extended' });
  expect(idleCallbacks).toHaveLength(1);

  const retryExtended = loader.loadExtended();
  loader.requestExtended();
  const ext = await retryExtended;
  expect(ext.people.map((p) => p.id)).toEqual(['p3', 'p4']);
  expect(extendedEn).toHaveBeenCalledTimes(2);
  expect(idleCallbacks).toHaveLength(1);
});

test('createMemoryDatasetLoader evicts rejected core and extended factories so retries succeed', async () => {
  let coreAttempts = 0;
  let extendedAttempts = 0;
  const loader = createMemoryDatasetLoader({
    core: () => {
      coreAttempts += 1;
      if (coreAttempts === 1) return Promise.reject(new Error('offline'));
      return base;
    },
    extended: () => {
      extendedAttempts += 1;
      if (extendedAttempts === 1) return Promise.reject(new Error('offline'));
      return extendedData;
    },
    waitForRequest: true,
  });

  await expect(loader.loadCore()).rejects.toThrow('offline');
  expect(loader.getCachedCore()).toBeUndefined();
  const core = await loader.loadCore();
  expect(core.people.map((p) => p.id)).toEqual(['p1']);

  const firstExtended = loader.loadExtended();
  loader.requestExtended();
  await expect(firstExtended).rejects.toThrow('offline');

  const retryExtended = loader.loadExtended();
  loader.requestExtended();
  const ext = await retryExtended;
  expect(ext.people.map((p) => p.id)).toEqual(['p3', 'p4']);
});
