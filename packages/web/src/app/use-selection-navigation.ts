import { useCallback, useEffect, useMemo, useState } from 'react';
import { useFameScoreFilters } from '../features/filter-by-fame-score';
import type { SearchResult } from '../features/search-timeline-entities';
import { useSelection } from '../features/select-timeline-entity';
import {
  type DetailLevel,
  navigateTo,
  profilePageHref,
  switchLanguageHref,
} from '../shared/config';
import {
  entitySpan,
  type SelectedEntityRef,
  type SelectionMember,
  spanYears,
} from '../shared/lib/entity';
import { trackEvent } from '../shared/lib/track-event';
import type { DetailPanelEntity } from '../widgets/detail-panel';
import type { ArrivalFit } from '../widgets/timeline-canvas';
import type { LocaleDatasets } from './locale-datasets';
import { useDetailLevelDatasets } from './use-detail-level-datasets';

function findEntity(
  datasets: LocaleDatasets,
  query: { slug: string } | SelectedEntityRef,
): DetailPanelEntity | null {
  const entityType = 'slug' in query ? undefined : query.entityType;
  const matches = (entity: { id: string; slug: string }) =>
    'slug' in query ? entity.slug === query.slug : entity.id === query.id;
  if (!entityType || entityType === 'person') {
    const entity = datasets.people.find(matches);
    if (entity) return { entityType: 'person', entity };
  }
  if (!entityType || entityType === 'conflict') {
    const entity = datasets.conflicts.find(matches);
    if (entity) return { entityType: 'conflict', entity };
  }
  if (!entityType || entityType === 'milestone') {
    const entity = datasets.milestones.find(matches);
    if (entity) return { entityType: 'milestone', entity };
  }
  return null;
}

type ViewportMove =
  | { kind: 'pan'; target: SelectedEntityRef }
  | { kind: 'fit'; target: ArrivalFit };

export function useSelectionNavigation(base: LocaleDatasets) {
  const {
    datasets,
    extendedStatus,
    loadingLevelIds,
    requestLevel,
    requestExtended,
  } = useDetailLevelDatasets(base);

  const { values: fameScoreValues, level, setLevel } = useFameScoreFilters();
  const {
    member,
    anchor,
    pending,
    replace,
    follow,
    openLink,
    clear,
    requestConnection,
    requestSearch,
    cancelPending,
  } = useSelection();
  const [move, setMove] = useState<ViewportMove | null>(null);
  const [searchOpenFailed, setSearchOpenFailed] = useState(false);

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
      if (pending.via === 'search') {
        cancelPending();
        setSearchOpenFailed(true);
        return;
      }
      if (pending.via === 'link') clear();
      else cancelPending();
      return;
    }

    const selection: SelectionMember = {
      ref: { id: target.entity.id, entityType: target.entityType },
      slug: target.entity.slug,
    };
    if (pending.via === 'link') {
      openLink(selection);
      setMove({
        kind: 'fit',
        target: {
          years: spanYears(entitySpan(target.entity)),
          entity: selection.ref,
        },
      });
    } else {
      if (pending.via === 'search') {
        trackEvent('search_jump', { entityType: target.entityType });
        if (target.entityType === 'person' && target.entity.hasProfile) {
          cancelPending();
          navigateTo(profilePageHref(target.entity.slug));
          return;
        }
        replace(selection);
      } else {
        follow(selection);
      }
      setMove({ kind: 'pan', target: selection.ref });
    }
  }, [
    pending,
    findBySlug,
    extendedStatus,
    requestExtended,
    openLink,
    follow,
    replace,
    clear,
    cancelPending,
  ]);

  const openMark = useCallback(
    (ref: SelectedEntityRef) => {
      const target = findEntity(datasets, ref);
      if (!target) return;
      if (target.entityType === 'person' && target.entity.hasProfile) {
        navigateTo(profilePageHref(target.entity.slug));
        return;
      }
      replace({ ref, slug: target.entity.slug });
    },
    [datasets, replace],
  );

  const openSearchResult = useCallback(
    ({ slug, detailLevel }: SearchResult) => {
      setSearchOpenFailed(false);
      requestSearch(slug, detailLevel);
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
    selectDetailLevel: (nextLevel: DetailLevel) => {
      if (pending?.via === 'search') cancelPending();
      selectDetailLevel(nextLevel);
    },
    selectedEntity,
    selectedRef: member?.ref ?? null,
    anchor,
    findBySlug,
    siblingLocaleHref: switchLanguageHref(
      (pending?.via === 'link' ? pending.slug : member?.slug) ?? null,
    ),
    openMark,
    openSearchResult,
    isOpeningSearchResult: pending?.via === 'search',
    searchOpenFailed,
    clearSearchOpenError: () => setSearchOpenFailed(false),
    openConnection: requestConnection,
    close: clear,
    panTarget: move?.kind === 'pan' ? move.target : null,
    arrivalFit: move?.kind === 'fit' ? move.target : null,
  };
}
