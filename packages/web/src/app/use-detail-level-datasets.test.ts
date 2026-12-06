import { act, renderHook, waitFor } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import type { LocaleDatasets } from './locale-datasets';
import { useDetailLevelDatasets } from './use-detail-level-datasets';

const mocks = vi.hoisted(() => {
  let resolveExtended: (data: LocaleDatasets) => void = () => {};
  const extendedDatasetPromise = new Promise<LocaleDatasets>((resolve) => {
    resolveExtended = resolve;
  });
  return {
    extendedDatasetPromise,
    resolveExtended: (data: LocaleDatasets) => resolveExtended(data),
    requestExtendedLoad: vi.fn(),
  };
});

vi.mock('./locale-datasets', () => ({
  extendedDatasetPromise: mocks.extendedDatasetPromise,
  requestExtendedLoad: mocks.requestExtendedLoad,
}));

const base: LocaleDatasets = {
  people: [{ id: 'p1' } as never],
  conflicts: [],
  milestones: [],
};
const extendedData: LocaleDatasets = {
  people: [{ id: 'p3' } as never, { id: 'p4' } as never],
  conflicts: [],
  milestones: [],
};

test('starts with only the core dataset, showing specialized and deep-cut as loading', () => {
  const { result } = renderHook(() => useDetailLevelDatasets(base));

  expect(result.current.datasets.people).toEqual([{ id: 'p1' }]);
  expect(result.current.extendedStatus).toBe('loading');
  expect(result.current.loadingLevelIds).toEqual(['specialized', 'deep-cut']);
});

test('merges extended in once it resolves, leaving nothing loading', async () => {
  const { result } = renderHook(() => useDetailLevelDatasets(base));

  await act(async () => {
    mocks.resolveExtended(extendedData);
  });

  await waitFor(() => {
    expect(result.current.datasets.people).toEqual([
      { id: 'p1' },
      { id: 'p3' },
      { id: 'p4' },
    ]);
  });
  expect(result.current.extendedStatus).toBe('ready');
  expect(result.current.loadingLevelIds).toEqual([]);
});

test('requestLevel triggers extended load for specialized/deep-cut, and is a no-op for legendary/mainstream', () => {
  const { result } = renderHook(() => useDetailLevelDatasets(base));

  act(() => result.current.requestLevel('specialized'));
  expect(mocks.requestExtendedLoad).toHaveBeenCalledTimes(1);

  act(() => result.current.requestLevel('deep-cut'));
  expect(mocks.requestExtendedLoad).toHaveBeenCalledTimes(2);

  act(() => result.current.requestLevel('mainstream'));
  act(() => result.current.requestLevel('legendary'));
  expect(mocks.requestExtendedLoad).toHaveBeenCalledTimes(2);
});
