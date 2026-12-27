import { useCallback, useMemo, useState } from 'react';
import {
  type ConflictsMilestonesFilterValue,
  MACRO_REGION_SUBREGIONS,
  type MacroRegion,
} from '../../../shared/config';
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

  return [selected, toggle, setSelected] as const;
}

export interface TimelineFilters {
  selection: TimelineFilterSelection;
  activeCount: number;
  toggleDomain: (domain: OccupationDomain) => void;
  toggleRegion: (region: Region) => void;
  toggleMacroRegion: (macroRegion: MacroRegion) => void;
  toggleConflictsMilestonesValue: (
    value: ConflictsMilestonesFilterValue,
  ) => void;
  clearAll: () => void;
  toActiveFilters: (pinnedSlug?: string | null) => ActiveFilters;
}

export function useTimelineFilters(): TimelineFilters {
  const [selectedDomains, toggleDomain, setSelectedDomains] =
    useMultiSelectFilter<OccupationDomain>('occupation_domain');
  const [selectedRegions, toggleRegion, setSelectedRegions] =
    useMultiSelectFilter<Region>('region');
  const [
    selectedConflictsMilestonesValues,
    toggleConflictsMilestonesValue,
    setSelectedConflictsMilestonesValues,
  ] = useMultiSelectFilter<ConflictsMilestonesFilterValue>(
    'conflicts_milestones',
  );

  const toggleMacroRegion = useCallback(
    (macroRegion: MacroRegion) => {
      const subregions = MACRO_REGION_SUBREGIONS[macroRegion];
      setSelectedRegions((current) => {
        const allSelected = subregions.every((region) =>
          current.includes(region),
        );
        if (allSelected) {
          return current.filter((region) => !subregions.includes(region));
        }
        const missing = subregions.filter(
          (region) => !current.includes(region),
        );
        return [...current, ...missing];
      });
      trackEvent('filter_toggle', {
        filter: 'macro_region',
        value: macroRegion,
      });
    },
    [setSelectedRegions],
  );

  const clearAll = useCallback(() => {
    setSelectedDomains([]);
    setSelectedRegions([]);
    setSelectedConflictsMilestonesValues([]);
    trackEvent('filter_toggle', { filter: 'all', value: 'clear' });
  }, [
    setSelectedDomains,
    setSelectedRegions,
    setSelectedConflictsMilestonesValues,
  ]);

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
    (pinnedSlug?: string | null): ActiveFilters =>
      buildActiveFilters(selection, pinnedSlug),
    [selection],
  );

  return useMemo(
    () => ({
      selection,
      activeCount,
      toggleDomain,
      toggleRegion,
      toggleMacroRegion,
      toggleConflictsMilestonesValue,
      clearAll,
      toActiveFilters,
    }),
    [
      selection,
      activeCount,
      toggleDomain,
      toggleRegion,
      toggleMacroRegion,
      toggleConflictsMilestonesValue,
      clearAll,
      toActiveFilters,
    ],
  );
}
