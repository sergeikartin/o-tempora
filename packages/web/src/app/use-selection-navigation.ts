import { meetsFameScoreFloor } from '@o-tempora/shared-types';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useFameScoreFilters } from '../features/filter-by-fame-score';
import type { SearchResult } from '../features/search-timeline-entities';
import { useSelection } from '../features/select-timeline-entity';
import {
  DETAIL_LEVELS,
  type DetailLevel,
  type FameScoreLane,
  navigateTo,
  profilePageHref,
  replaceLocation,
  switchLanguageHref,
} from '../shared/config';
import {
  type EraRange,
  eraRangeSearch,
  findEntity,
  readEntityLinkSlug,
  readEraRange,
  type SelectedEntityRef,
  type SelectionMember,
  type TimelineEntity,
} from '../shared/lib/entity';
import { trackEvent } from '../shared/lib/track-event';
import {
  type DatasetLoader,
  defaultDatasetLoader,
  useLocaleDatasets,
} from './datasets';

function laneOf(entityType: TimelineEntity['entityType']): FameScoreLane {
  if (entityType === 'person') return 'people';
  return entityType === 'conflict' ? 'conflicts' : 'milestones';
}

function detailLevelIndex(level: DetailLevel): number {
  return DETAIL_LEVELS.findIndex((candidate) => candidate.id === level.id);
}

// Minimum Detail Level whose Fame Score floor includes `target`. Falls back to
// Deep Cut for rare unprofiled entities below Deep Cut's floor.
function minimumDetailLevelFor(target: TimelineEntity): {
  level: DetailLevel;
  belowDeepCut: boolean;
} {
  const lane = laneOf(target.entityType);
  for (const candidate of DETAIL_LEVELS) {
    if (meetsFameScoreFloor(target.entity, lane, candidate.values[lane])) {
      return { level: candidate, belowDeepCut: false };
    }
  }
  return { level: DETAIL_LEVELS[3], belowDeepCut: true };
}

function clearEraRangeFromLocation() {
  if (typeof window === 'undefined') return;
  const { pathname, search, hash } = window.location;
  if (readEraRange(search) === null) return;
  const nextUrl = pathname + eraRangeSearch(null, search) + hash;
  window.history.replaceState(window.history.state, '', nextUrl);
}

export function useSelectionNavigation(
  datasetLoader: DatasetLoader = defaultDatasetLoader,
) {
  const {
    datasets,
    extendedStatus,
    loadingLevelIds,
    requestLevel,
    requestExtended,
  } = useLocaleDatasets(datasetLoader);

  const { values: fameScoreValues, level, setLevel } = useFameScoreFilters();
  const {
    member,
    pending,
    replace,
    openLink,
    clear,
    requestSearch,
    cancelPending,
  } = useSelection();
  const [panTarget, setPanTarget] = useState<SelectedEntityRef | null>(null);
  const [panRange, setPanRange] = useState<EraRange | null>(null);
  const [eraRange, setEraRange] = useState<EraRange | null>(null);
  // Slugs of unprofiled entities below Deep Cut's floor opened in this visit
  // (e.g. from a Profile Page's "All peers" list) so closing DetailPanel keeps
  // them visible until the visitor manually changes Detail Level.
  const [surfacedSlugs, setSurfacedSlugs] = useState<ReadonlySet<string>>(
    () => new Set(),
  );

  // Read `?from=<start>&to=<end>` after mount (when `?e=` is absent) so the
  // initial render matches the prerendered default viewport before framing the era.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (readEntityLinkSlug(window.location.search)) return;
    const range = readEraRange(window.location.search);
    if (range !== null) {
      setEraRange(range);
      setPanRange(range);
    }
  }, []);

  const clearEraRange = useCallback(() => {
    setEraRange(null);
    clearEraRangeFromLocation();
  }, []);

  const selectDetailLevel = useCallback(
    (nextLevel: DetailLevel) => {
      requestLevel(nextLevel.id);
      setLevel(nextLevel);
    },
    [requestLevel, setLevel],
  );
  const findBySlug = useCallback(
    (slug: string) => findEntity(datasets, { slug }),
    [datasets],
  );
  const selectedEntity = useMemo(
    () => (member ? findEntity(datasets, member.ref) : null),
    [datasets, member],
  );

  useEffect(() => {
    if (!pending) return;
    const target = findBySlug(pending.slug);
    if (!target) {
      if (extendedStatus === 'loading') {
        requestExtended();
        return;
      }
      if (pending.via === 'link') clear();
      else cancelPending();
      return;
    }

    if (target.entity.hasProfile) {
      if (pending.via === 'search') {
        trackEvent('search_jump', { entityType: target.entityType });
        cancelPending();
        navigateTo(profilePageHref(target.entity.slug));
        return;
      }
      cancelPending();
      replaceLocation(profilePageHref(target.entity.slug));
      return;
    }

    const { level: neededLevel, belowDeepCut } = minimumDetailLevelFor(target);
    if (detailLevelIndex(neededLevel) > detailLevelIndex(level)) {
      selectDetailLevel(neededLevel);
    }
    if (belowDeepCut) {
      setSurfacedSlugs((prev) => {
        if (prev.has(target.entity.slug)) return prev;
        const next = new Set(prev);
        next.add(target.entity.slug);
        return next;
      });
    }

    setEraRange(null);
    const selection: SelectionMember = {
      ref: { id: target.entity.id, entityType: target.entityType },
      slug: target.entity.slug,
    };
    if (pending.via === 'link') {
      openLink(selection);
    } else {
      trackEvent('search_jump', { entityType: target.entityType });
      replace(selection);
    }
    setPanTarget(selection.ref);
  }, [
    pending,
    findBySlug,
    extendedStatus,
    requestExtended,
    openLink,
    replace,
    clear,
    cancelPending,
    level,
    selectDetailLevel,
  ]);

  const openMark = useCallback(
    (ref: SelectedEntityRef) => {
      const target = findEntity(datasets, ref);
      if (!target) return;
      if (target.entity.hasProfile) {
        navigateTo(profilePageHref(target.entity.slug));
        return;
      }
      setEraRange(null);
      replace({ ref, slug: target.entity.slug });
    },
    [datasets, replace],
  );

  const openSearchResult = useCallback(
    ({ slug }: SearchResult) => {
      requestSearch(slug);
    },
    [requestSearch],
  );

  return {
    datasets,
    extendedStatus,
    requestExtended,
    detailLevel: level,
    fameScoreValues,
    loadingLevelIds,
    surfacedSlugs: surfacedSlugs.size > 0 ? surfacedSlugs : undefined,
    selectDetailLevel: (nextLevel: DetailLevel) => {
      if (pending?.via === 'search') cancelPending();
      setSurfacedSlugs((prev) => (prev.size > 0 ? new Set() : prev));
      selectDetailLevel(nextLevel);
    },
    selectedEntity,
    selectedRef: member?.ref ?? null,
    findBySlug,
    siblingLocaleHref: switchLanguageHref(
      (pending?.via === 'link' ? pending.slug : member?.slug) ?? null,
      eraRange,
    ),
    openMark,
    openSearchResult,
    close: clear,
    panTarget,
    panRange,
    onViewportInteract: clearEraRange,
  };
}
