import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { useProfile } from './use-profile';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const profile = {
  overview: 'o',
  keyMoments: [],
  interestingFacts: [],
  connections: [],
  wikipediaUrl: 'https://en.wikipedia.org/wiki/Test',
};

test('is undefined for an entity without a Profile and never fetches', () => {
  const fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
  const { result } = renderHook(() => useProfile(null));
  expect(result.current.state).toBeUndefined();
  expect(fetchMock).not.toHaveBeenCalled();
});

test('loads, then holds the fetched Profile', async () => {
  const fetchMock = vi.fn().mockResolvedValue({
    ok: true,
    json: () => Promise.resolve(profile),
  });
  vi.stubGlobal('fetch', fetchMock);
  const { result } = renderHook(() => useProfile('ok-slug'));
  expect(result.current.state).toEqual({ status: 'loading' });
  await waitFor(() =>
    expect(result.current.state).toEqual({ status: 'ready', profile }),
  );
  expect(fetchMock).toHaveBeenCalledWith('/profiles/en/ok-slug.json');
});

test('fails on a non-OK response, and retries on retry() or next open', async () => {
  const fetchMock = vi
    .fn()
    .mockResolvedValueOnce({ ok: false, status: 404 })
    .mockResolvedValueOnce({ ok: true, json: () => Promise.resolve(profile) });
  vi.stubGlobal('fetch', fetchMock);
  const { result } = renderHook(() => useProfile('retry-slug'));
  await waitFor(() => expect(result.current.state?.status).toBe('failed'));

  act(() => result.current.retry());
  await waitFor(() => expect(result.current.state?.status).toBe('ready'));
  expect(fetchMock).toHaveBeenCalledTimes(2);
});
