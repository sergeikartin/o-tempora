import { Suspense, useEffect, useMemo, useState } from 'react';
import { useTimelineFilters } from '../features/filter-timeline';
import { useTimelineSearch } from '../features/search-timeline-entities';
import { m } from '../shared/paraglide/messages.js';
import { ErrorBoundary } from '../shared/ui';
import { TimelineCanvas } from '../widgets/timeline-canvas';
import { TopBar } from '../widgets/top-bar';
import styles from './App.module.css';
import { AppChrome } from './AppChrome';
import { type DatasetLoader, defaultDatasetLoader } from './datasets';
import { useSelectionNavigation } from './use-selection-navigation';

interface AppProps {
  datasetLoader?: DatasetLoader;
}

export function App({ datasetLoader }: AppProps = {}) {
  return (
    <>
      <h1 className={styles.srOnly}>{m.timelinePageHeading()}</h1>
      <Suspense fallback={<div className={styles.loading} />}>
        <AppContent datasetLoader={datasetLoader} />
      </Suspense>
    </>
  );
}

function AppContent({ datasetLoader = defaultDatasetLoader }: AppProps) {
  const navigation = useSelectionNavigation(datasetLoader);
  const { datasets, extendedStatus, requestExtended, pinnedSlug } = navigation;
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
  });

  const activeFilters = useMemo(
    () => timelineFilters.toActiveFilters(pinnedSlug),
    [timelineFilters, pinnedSlug],
  );

  return (
    <AppChrome>
      {(openHelp) => (
        <div className={styles.layout}>
          <TopBar
            searchQuery={searchQuery}
            onSearchQueryChange={setSearchQuery}
            searchStatus={searchStatus}
            searchResults={searchResults}
            onSelectSearchResult={navigation.openSearchResult}
            onSearchFocus={requestExtended}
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
                onClearFilters={timelineFilters.clearAll}
                onEntityClick={navigation.openMark}
                eraHighlight={navigation.eraHighlight}
                onClearEra={navigation.clearEra}
              />
            </ErrorBoundary>
          </main>
        </div>
      )}
    </AppChrome>
  );
}
