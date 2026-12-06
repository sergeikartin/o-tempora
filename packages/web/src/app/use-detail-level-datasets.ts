import { useCallback, useEffect, useMemo, useState } from 'react';
import type { DetailLevelId } from '../shared/config';
import {
  extendedDatasetPromise,
  type LocaleDatasets,
  requestExtendedLoad,
} from './locale-datasets';

export type ExtendedDatasetStatus = 'loading' | 'ready' | 'failed';

interface DetailLevelDatasetsResult {
  datasets: LocaleDatasets;
  extendedStatus: ExtendedDatasetStatus;
  loadingLevelIds: DetailLevelId[];
  failedLevelIds: DetailLevelId[];
  requestLevel: (levelId: DetailLevelId) => void;
  requestExtended: () => void;
}

function mergeDatasets(
  base: LocaleDatasets,
  extra: LocaleDatasets | null,
): LocaleDatasets {
  if (!extra) return base;
  return {
    people: base.people.concat(extra.people),
    conflicts: base.conflicts.concat(extra.conflicts),
    milestones: base.milestones.concat(extra.milestones),
  };
}

const EXTENDED_LEVEL_IDS: DetailLevelId[] = ['specialized', 'deep-cut'];

// Chunk membership controls delivery (`core` eager, `extended` idle/on-demand).
// The Fame Score filter alone controls visibility.
export function useDetailLevelDatasets(
  base: LocaleDatasets,
): DetailLevelDatasetsResult {
  const [extended, setExtended] = useState<LocaleDatasets | 'failed' | null>(
    null,
  );

  useEffect(() => {
    let cancelled = false;
    extendedDatasetPromise.then(
      (data) => {
        if (!cancelled) setExtended(data);
      },
      () => {
        if (!cancelled) setExtended('failed');
      },
    );
    return () => {
      cancelled = true;
    };
  }, []);

  const requestExtended = useCallback(() => {
    requestExtendedLoad();
  }, []);

  const requestLevel = useCallback((levelId: DetailLevelId) => {
    if (levelId === 'specialized' || levelId === 'deep-cut') {
      requestExtendedLoad();
    }
  }, []);

  const datasets = useMemo(
    () => mergeDatasets(base, extended === 'failed' ? null : extended),
    [base, extended],
  );

  const extendedStatus: ExtendedDatasetStatus =
    extended === null ? 'loading' : extended === 'failed' ? 'failed' : 'ready';

  const loadingLevelIds: DetailLevelId[] =
    extended === null ? EXTENDED_LEVEL_IDS : [];

  const failedLevelIds: DetailLevelId[] =
    extended === 'failed' ? EXTENDED_LEVEL_IDS : [];

  return {
    datasets,
    extendedStatus,
    loadingLevelIds,
    failedLevelIds,
    requestLevel,
    requestExtended,
  };
}
