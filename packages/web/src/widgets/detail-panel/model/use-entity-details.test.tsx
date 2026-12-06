import { detailBucketForSlug } from '@o-tempora/shared-types';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import {
  clearEntityDetailsCache,
  useEntityDetails,
} from './use-entity-details';

afterEach(() => {
  cleanup();
  clearEntityDetailsCache();
  vi.unstubAllGlobals();
});

const details = {
  description: 'A lead paragraph.',
  wikipediaUrl: 'https://en.wikipedia.org/wiki/Sample',
};

test('is undefined for null slug and never fetches', () => {
  const fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
  const { result } = renderHook(() => useEntityDetails(null));
  expect(result.current.state).toBeUndefined();
  expect(fetchMock).not.toHaveBeenCalled();
});

test('fetches the slug’s deterministic bucket and caches it for other slugs in the same bucket', async () => {
  const slugA = 'sample-slug-a';
  const bucket = detailBucketForSlug(slugA);
  const fetchMock = vi.fn().mockResolvedValue({
    ok: true,
    json: () => Promise.resolve({ [slugA]: details }),
  });
  vi.stubGlobal('fetch', fetchMock);

  const { result } = renderHook(() => useEntityDetails(slugA));
  expect(result.current.state).toEqual({ status: 'loading' });
  await waitFor(() =>
    expect(result.current.state).toEqual({ status: 'ready', details }),
  );
  expect(fetchMock).toHaveBeenCalledWith(`/details/en/${bucket}.json`);
  expect(fetchMock).toHaveBeenCalledTimes(1);

  const second = renderHook(() => useEntityDetails(slugA));
  expect(second.result.current.state).toEqual({ status: 'ready', details });
  expect(fetchMock).toHaveBeenCalledTimes(1);
});

test('fails on a non-OK response and refetches on retry()', async () => {
  const slug = 'retry-detail-slug';
  const fetchMock = vi
    .fn()
    .mockResolvedValueOnce({ ok: false, status: 500 })
    .mockResolvedValueOnce({
      ok: true,
      json: () => Promise.resolve({ [slug]: details }),
    });
  vi.stubGlobal('fetch', fetchMock);

  const { result } = renderHook(() => useEntityDetails(slug));
  await waitFor(() => expect(result.current.state?.status).toBe('failed'));

  act(() => result.current.retry());
  await waitFor(() =>
    expect(result.current.state).toEqual({ status: 'ready', details }),
  );
  expect(fetchMock).toHaveBeenCalledTimes(2);
});
