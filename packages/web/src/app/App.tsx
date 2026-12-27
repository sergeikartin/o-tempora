import { Suspense, useMemo } from 'react';
import { useTimelineFilters } from '../features/filter-timeline';
import { type DatasetLoader, defaultDatasetLoader } from '../shared/api';
import { m } from '../shared/paraglide/messages.js';
import { ErrorBoundary } from '../shared/ui';
import { TimelineCanvas } from '../widgets/timeline-canvas';
import { TopBar } from '../widgets/top-bar';
import styles from './App.module.css';
import { AppChrome } from './AppChrome';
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
  const { datasets, pinnedSlug } = navigation;
  const timelineFilters = useTimelineFilters();

  const activeFilters = useMemo(
    () => timelineFilters.toActiveFilters(pinnedSlug),
    [timelineFilters, pinnedSlug],
  );

  return (
    <AppChrome>
      {(openHelp) => (
        <div className={styles.layout}>
          <TopBar
            datasetLoader={datasetLoader}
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
