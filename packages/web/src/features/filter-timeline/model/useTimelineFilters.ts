import { useCallback, useMemo, useState } from 'react';
import type { ConflictsMilestonesFilterValue } from '../../../shared/config';
import {
  type ActiveFilters,
  buildActiveFilters,
  type TimelineFilterSelection,
} from '../../../shared/lib/entity';
import { trackEvent } from '../../../shared/lib/track-event';
import type { OccupationDomain, Region } from '../../../shared/types';

function useMultiSelectFilter<T extends string>(filterName: string) {
  const [selected, setSelected] = useState<T[]>([]);

  const toggle = useCallback(
    (value: T) => {
      setSelected((current) =>
        current.includes(value)
          ? current.filter((item) => item !== value)
          : [...current, value],
      );
      trackEvent('filter_toggle', { filter: filterName, value });
    },
    [filterName],
  );

  return [selected, toggle] as const;
}

export interface TimelineFilters {
  selection: TimelineFilterSelection;
  activeCount: number;
  toggleDomain: (domain: OccupationDomain) => void;
  toggleRegion: (region: Region) => void;
  toggleConflictsMilestonesValue: (
    value: ConflictsMilestonesFilterValue,
  ) => void;
  toActiveFilters: (
    fameScoreValues: ActiveFilters['fameScoreValues'],
    surfacedSlugs?: ReadonlySet<string>,
  ) => ActiveFilters;
}

export function useTimelineFilters(): TimelineFilters {
  const [selectedDomains, toggleDomain] =
    useMultiSelectFilter<OccupationDomain>('occupation_domain');
  const [selectedRegions, toggleRegion] =
    useMultiSelectFilter<Region>('region');
  const [selectedConflictsMilestonesValues, toggleConflictsMilestonesValue] =
    useMultiSelectFilter<ConflictsMilestonesFilterValue>(
      'conflicts_milestones',
    );

  const selection = useMemo<TimelineFilterSelection>(
    () => ({
      selectedDomains,
      selectedRegions,
      selectedConflictsMilestonesValues,
    }),
    [selectedDomains, selectedRegions, selectedConflictsMilestonesValues],
  );

  const activeCount =
    selectedDomains.length +
    selectedRegions.length +
    selectedConflictsMilestonesValues.length;

  const toActiveFilters = useCallback(
    (
      fameScoreValues: ActiveFilters['fameScoreValues'],
      surfacedSlugs?: ReadonlySet<string>,
    ): ActiveFilters =>
      buildActiveFilters(fameScoreValues, selection, surfacedSlugs),
    [selection],
  );

  return useMemo(
    () => ({
      selection,
      activeCount,
      toggleDomain,
      toggleRegion,
      toggleConflictsMilestonesValue,
      toActiveFilters,
    }),
    [
      selection,
      activeCount,
      toggleDomain,
      toggleRegion,
      toggleConflictsMilestonesValue,
      toActiveFilters,
    ],
  );
}
