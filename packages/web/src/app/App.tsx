import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { useTimelineFilters } from '../features/filter-timeline';
import { useTimelineSearch } from '../features/search-timeline-entities';
import {
  defaultEntityContentStore,
  type EntityContentStore,
} from '../shared/api';
import {
  type ActiveFilters,
  entitySpan,
  spanYears,
  type TimelineEntity,
  visibleConflicts,
  visibleMilestones,
  visiblePeople,
} from '../shared/lib/entity';
import { m } from '../shared/paraglide/messages.js';
import { ErrorBoundary } from '../shared/ui';
import {
  type DetailPanelMember,
  useDetailPanelContent,
} from '../widgets/detail-panel';
import { TimelineCanvas } from '../widgets/timeline-canvas';
import { TopBar } from '../widgets/top-bar';
import styles from './App.module.css';
import { AppChrome } from './AppChrome';
import { type DatasetLoader, defaultDatasetLoader } from './datasets';
import { useSelectionNavigation } from './use-selection-navigation';

// Paints nothing until an entity is opened; lazy-loading keeps its code out of
// the bundle that must parse and execute before the initial timeline paint.
const DetailPanel = lazy(() =>
  import('../widgets/detail-panel').then((mod) => ({
    default: mod.DetailPanel,
  })),
);

// The prerender includes the closed detail panel. Its CSS must be in the main bundle
// to keep it offscreen on first paint. Referencing a class prevents tree shaking.
import detailPanelStyles from '../widgets/detail-panel/ui/DetailPanel.module.css';

void detailPanelStyles.panel;

interface AppProps {
  datasetLoader?: DatasetLoader;
  contentStore?: EntityContentStore;
}

export function App({ datasetLoader, contentStore }: AppProps = {}) {
  return (
    <>
      <h1 className={styles.srOnly}>{m.siteTitle()}</h1>
      <Suspense fallback={<div className={styles.loading} />}>
        <AppContent datasetLoader={datasetLoader} contentStore={contentStore} />
      </Suspense>
    </>
  );
}

function isEntityHidden(selection: TimelineEntity, filters: ActiveFilters) {
  switch (selection.entityType) {
    case 'person':
      return visiblePeople([selection.entity], filters).length === 0;
    case 'conflict':
      return visibleConflicts([selection.entity], filters).length === 0;
    case 'milestone':
      return visibleMilestones([selection.entity], filters).length === 0;
  }
}

function AppContent({
  datasetLoader = defaultDatasetLoader,
  contentStore = defaultEntityContentStore,
}: AppProps) {
  const navigation = useSelectionNavigation(datasetLoader);
  const {
    datasets,
    detailLevel,
    extendedStatus,
    fameScoreValues,
    requestExtended,
    selectedEntity,
  } = navigation;
  const timelineFilters = useTimelineFilters();
  const [searchQuery, setSearchQuery] = useState('');
  const hasSearchQuery = searchQuery.trim().length > 0;

  useEffect(() => {
    if (hasSearchQuery) requestExtended();
  }, [hasSearchQuery, requestExtended]);

  const searchStatus = !hasSearchQuery
    ? undefined
    : extendedStatus === 'ready'
      ? 'ready'
      : extendedStatus === 'failed'
        ? 'unavailable'
        : 'loading';

  const searchResults = useTimelineSearch({
    query: searchQuery,
    index: extendedStatus === 'ready' ? datasets : null,
    filters: timelineFilters.selection,
  });

  const { anchor, findBySlug } = navigation;
  const {
    content: detailContent,
    retry: retryDetail,
    connectionSlugs,
  } = useDetailPanelContent(selectedEntity, findBySlug, contentStore);

  // On Save-Data/2G, `extended` does not idle-prefetch. If an open Profile has
  // Connections in `extended`, load it so their Marks surface on the timeline.
  useEffect(() => {
    if (connectionSlugs.some((slug) => !findBySlug(slug))) {
      requestExtended();
    }
  }, [connectionSlugs, findBySlug, requestExtended]);

  const surfacedSlugs = useMemo(() => {
    if (!selectedEntity) return undefined;
    const slugs = new Set<string>([selectedEntity.entity.slug]);
    for (const slug of connectionSlugs) {
      slugs.add(slug);
    }
    return slugs;
  }, [selectedEntity, connectionSlugs]);

  const activeFilters = useMemo(
    () => timelineFilters.toActiveFilters(fameScoreValues, surfacedSlugs),
    [timelineFilters, fameScoreValues, surfacedSlugs],
  );

  const panelMember = useMemo<DetailPanelMember | null>(() => {
    if (!selectedEntity) return null;
    return {
      entity: selectedEntity,
      isHidden: isEntityHidden(selectedEntity, activeFilters),
      content: detailContent,
      onRetry: retryDetail,
      anchor: anchor ?? undefined,
    };
  }, [selectedEntity, detailContent, retryDetail, anchor, activeFilters]);

  const selectedSpan = useMemo(
    () =>
      selectedEntity ? spanYears(entitySpan(selectedEntity.entity)) : null,
    [selectedEntity],
  );

  return (
    <AppChrome>
      {(openHelp) => (
        <div className={styles.layout}>
          <TopBar
            selectedLevelId={detailLevel.id}
            onSelectDetailLevel={navigation.selectDetailLevel}
            loadingLevelIds={navigation.loadingLevelIds}
            searchQuery={searchQuery}
            onSearchQueryChange={(query) => {
              if (query.trim()) navigation.clearSearchOpenError();
              setSearchQuery(query);
            }}
            searchStatus={searchStatus}
            searchOpenStatus={
              navigation.isOpeningSearchResult
                ? 'opening'
                : navigation.searchOpenFailed
                  ? 'open-failed'
                  : undefined
            }
            searchResults={searchResults}
            onSelectSearchResult={navigation.openSearchResult}
            filters={timelineFilters}
            switchLanguageHref={navigation.siblingLocaleHref}
            onOpenHelp={openHelp}
          />
          <main className={styles.main}>
            <ErrorBoundary
              fallback={
                <div className={styles.timelineError}>
                  {m.timelineErrorFallback()}
                </div>
              }
            >
              <TimelineCanvas
                people={datasets.people}
                conflicts={datasets.conflicts}
                milestones={datasets.milestones}
                filters={activeFilters}
                onEntityClick={navigation.openMark}
                selectedEntity={navigation.selectedRef}
                selectedSpan={selectedSpan}
                searchJumpTarget={navigation.panTarget}
                arrivalFit={navigation.arrivalFit}
              />
            </ErrorBoundary>
          </main>
          <Suspense fallback={null}>
            <DetailPanel
              member={panelMember}
              onOpenConnection={navigation.openConnection}
              onClose={navigation.close}
            />
          </Suspense>
        </div>
      )}
    </AppChrome>
  );
}
