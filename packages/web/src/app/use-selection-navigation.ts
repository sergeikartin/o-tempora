import { useCallback, useEffect, useMemo, useState } from 'react';
import type { SearchResult } from '../features/search-timeline-entities';
import {
  entityPageHref,
  navigateTo,
  switchLanguageHref,
} from '../shared/config';
import { formatYearMonth } from '../shared/lib/date';
import {
  entityLinkSearch,
  entitySpan,
  findEntity,
  readEntityLinkSlug,
  type SelectedEntityRef,
} from '../shared/lib/entity';
import { trackEvent } from '../shared/lib/track-event';
import type { EraHighlight } from '../widgets/timeline-canvas';
import {
  type DatasetLoader,
  defaultDatasetLoader,
  useLocaleDatasets,
} from './datasets';

function stripEraSlugFromLocation() {
  if (typeof window === 'undefined') return;
  const { pathname, search, hash } = window.location;
  if (!readEntityLinkSlug(search)) return;
  const nextUrl = pathname + entityLinkSearch(null, search) + hash;
  window.history.replaceState(window.history.state, '', nextUrl);
}

export function useSelectionNavigation(
  datasetLoader: DatasetLoader = defaultDatasetLoader,
) {
  const { datasets, extendedStatus, requestExtended } =
    useLocaleDatasets(datasetLoader);

  // Read `?e=<slug>` after mount so build-time SSR and client hydration share
  // the exact same default viewport before applying an era lens.
  const [eraSlug, setEraSlug] = useState<string | null>(null);
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const slug = readEntityLinkSlug(window.location.search);
    if (slug) setEraSlug(slug);
  }, []);

  const eraEntity = useMemo(
    () => (eraSlug ? findEntity(datasets, { slug: eraSlug }) : null),
    [datasets, eraSlug],
  );

  // If `?e=<slug>` isn't in `marks.core`, request `marks.extended` on demand.
  // If it still doesn't exist once extended resolves (or fails), strip `?e=`.
  useEffect(() => {
    if (!eraSlug || eraEntity) return;
    if (extendedStatus === 'loading') {
      requestExtended();
      return;
    }
    setEraSlug(null);
    stripEraSlugFromLocation();
  }, [eraSlug, eraEntity, extendedStatus, requestExtended]);

  const clearEra = useCallback(() => {
    setEraSlug(null);
    stripEraSlugFromLocation();
  }, []);

  const eraHighlight = useMemo<EraHighlight | null>(() => {
    if (!eraEntity) return null;
    const { entity, entityType } = eraEntity;
    const span = entitySpan(entity);
    return {
      ref: { id: entity.id, entityType },
      slug: entity.slug,
      name: entity.name,
      startYear: span.start.year,
      endYear: span.end.year,
      isPoint: span.isPoint,
      dateLabel: formatYearMonth({
        year: span.start.year,
        approximate: span.start.approximate,
      }),
      hasProfile: Boolean(entity.hasProfile),
    };
  }, [eraEntity]);

  const openMark = useCallback(
    (ref: SelectedEntityRef) => {
      const target = findEntity(datasets, ref);
      if (!target) return;
      navigateTo(entityPageHref(target.entity));
    },
    [datasets],
  );

  const openSearchResult = useCallback((result: SearchResult) => {
    trackEvent('search_jump', { entityType: result.entityType });
    navigateTo(entityPageHref(result));
  }, []);

  return {
    datasets,
    extendedStatus,
    requestExtended,
    eraSlug,
    eraHighlight,
    clearEra,
    pinnedSlug: eraHighlight?.slug ?? null,
    siblingLocaleHref: switchLanguageHref(eraSlug),
    openMark,
    openSearchResult,
  };
}
