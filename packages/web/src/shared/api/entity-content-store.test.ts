import { expect, test, vi } from 'vitest';
import { detailBucketForSlug, type Profile } from '../types';
import {
  createHttpEntityContentStore,
  createMemoryEntityContentStore,
} from './entity-content-store';

const sampleProfile: Profile = {
  overview: 'Overview.',
  keyMoments: [],
  interestingFacts: [],
  connections: [],
  wikipediaUrl: 'https://en.wikipedia.org/wiki/Sample',
};

const sampleDetails = {
  description: 'A lead paragraph.',
  wikipediaUrl: 'https://en.wikipedia.org/wiki/Sample',
};

test('HTTP store respects baseUrl, deduplicates in-flight Profile loads, and caches synchronously', async () => {
  let resolveFetch!: (value: Response) => void;
  const fetchImpl = vi.fn(
    () =>
      new Promise<Response>((resolve) => {
        resolveFetch = resolve;
      }),
  );
  const store = createHttpEntityContentStore({
    baseUrl: '/o-tempora',
    fetchImpl,
  });

  expect(store.getCachedProfile('en', 'ada-lovelace')).toBeUndefined();

  const first = store.loadProfile('en', 'ada-lovelace');
  const second = store.loadProfile('en', 'ada-lovelace');
  expect(fetchImpl).toHaveBeenCalledTimes(1);
  expect(fetchImpl).toHaveBeenCalledWith(
    '/o-tempora/profiles/en/ada-lovelace.json',
  );

  resolveFetch({
    ok: true,
    json: () => Promise.resolve(sampleProfile),
  } as Response);

  const [a, b] = await Promise.all([first, second]);
  expect(a).toEqual(sampleProfile);
  expect(b).toEqual(sampleProfile);
  expect(store.getCachedProfile('en', 'ada-lovelace')).toEqual(sampleProfile);

  // Subsequent load resolves from cache without another fetch.
  await expect(store.loadProfile('en', 'ada-lovelace')).resolves.toEqual(
    sampleProfile,
  );
  expect(fetchImpl).toHaveBeenCalledTimes(1);
});

test('HTTP store fetches deterministic Detail buckets and shares them across slugs in the same bucket', async () => {
  const slugA = 'sample-slug-a';
  const bucket = detailBucketForSlug(slugA);
  let slugB = 'sample-slug-b';
  let slugMissing = 'missing-slug';
  for (let i = 0; i < 400; i += 1) {
    const candidate = `same-bucket-${i}`;
    if (detailBucketForSlug(candidate) === bucket) {
      if (slugB === 'sample-slug-b') slugB = candidate;
      else {
        slugMissing = candidate;
        break;
      }
    }
  }
  const detailsB = {
    description: 'Second entity.',
    wikipediaUrl: 'https://en.wikipedia.org/wiki/Second',
  };

  const fetchImpl = vi.fn().mockResolvedValue({
    ok: true,
    json: () => Promise.resolve({ [slugA]: sampleDetails, [slugB]: detailsB }),
  } as Response);
  const store = createHttpEntityContentStore({ baseUrl: '/', fetchImpl });

  expect(store.getCachedDetails('en', slugA)).toBeUndefined();
  await expect(store.loadDetails('en', slugA)).resolves.toEqual(sampleDetails);
  expect(fetchImpl).toHaveBeenCalledWith(`/details/en/${bucket}.json`);
  expect(fetchImpl).toHaveBeenCalledTimes(1);

  // Another slug in the same bucket hits the synchronous cache.
  expect(store.getCachedDetails('en', slugB)).toEqual(detailsB);
  expect(store.getCachedDetails('en', slugMissing)).toBeNull();
  await expect(store.loadDetails('en', slugB)).resolves.toEqual(detailsB);
  expect(fetchImpl).toHaveBeenCalledTimes(1);
});

test('HTTP store evicts failed requests so retry refetches', async () => {
  const fetchImpl = vi
    .fn()
    .mockResolvedValueOnce({ ok: false, status: 500 } as Response)
    .mockResolvedValueOnce({
      ok: true,
      json: () => Promise.resolve(sampleProfile),
    } as Response);
  const store = createHttpEntityContentStore({ baseUrl: '/', fetchImpl });

  await expect(store.loadProfile('en', 'retry-me')).rejects.toThrow('500');
  expect(store.getCachedProfile('en', 'retry-me')).toBeUndefined();

  await expect(store.loadProfile('en', 'retry-me')).resolves.toEqual(
    sampleProfile,
  );
  expect(fetchImpl).toHaveBeenCalledTimes(2);
});

test('memory store supports async caching, eager mode, locale keys, and failure-then-retry', async () => {
  let attempts = 0;
  const store = createMemoryEntityContentStore({
    profiles: {
      'ru/localized': { ...sampleProfile, overview: 'Russian.' },
      localized: { ...sampleProfile, overview: 'Fallback.' },
      flaky: () => {
        attempts += 1;
        if (attempts === 1) return Promise.reject(new Error('transient'));
        return sampleProfile;
      },
    },
    details: {
      'en/detail-slug': sampleDetails,
    },
  });

  // Async mode starts uncached, then caches synchronously after resolution.
  expect(store.getCachedProfile('ru', 'localized')).toBeUndefined();
  await expect(store.loadProfile('ru', 'localized')).resolves.toMatchObject({
    overview: 'Russian.',
  });
  expect(store.getCachedProfile('ru', 'localized')?.overview).toBe('Russian.');
  await expect(store.loadProfile('en', 'localized')).resolves.toMatchObject({
    overview: 'Fallback.',
  });

  // Failure is not cached; retry succeeds.
  await expect(store.loadProfile('en', 'flaky')).rejects.toThrow('transient');
  await expect(store.loadProfile('en', 'flaky')).resolves.toEqual(
    sampleProfile,
  );

  // Missing details resolve to null and cache; missing profiles reject.
  await expect(store.loadDetails('en', 'detail-slug')).resolves.toEqual(
    sampleDetails,
  );
  expect(store.getCachedDetails('en', 'detail-slug')).toEqual(sampleDetails);
  await expect(store.loadDetails('en', 'absent')).resolves.toBeNull();
  expect(store.getCachedDetails('en', 'absent')).toBeNull();
  await expect(store.loadProfile('en', 'missing')).rejects.toThrow(
    'Profile not found',
  );

  // Eager mode exposes plain values synchronously.
  const eagerStore = createMemoryEntityContentStore({
    profiles: { ready: sampleProfile },
    eager: true,
  });
  expect(eagerStore.getCachedProfile('en', 'ready')).toEqual(sampleProfile);
});
