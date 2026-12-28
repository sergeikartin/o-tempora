import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { useTimelineFilters } from '../features/filter-timeline';
import {
  type DatasetLoader,
  defaultDatasetLoader,
  type LocaleDatasets,
  useLocaleDatasets,
} from '../shared/api';
import {
  entityLinkSearch,
  entityPageHref,
  navigateTo,
  readEntityLinkSlug,
  switchLanguageTimelineHref,
} from '../shared/config';
import { formatYearMonth } from '../shared/lib/date';
import {
  entitySpan,
  findEntity,
  type SelectedEntityRef,
} from '../shared/lib/entity';
import { trackEvent } from '../shared/lib/track-event';
import { m } from '../shared/paraglide/messages.js';
import { ErrorBoundary } from '../shared/ui';
import { type EraHighlight, TimelineCanvas } from '../widgets/timeline-canvas';
import { TopBar } from '../widgets/top-bar';
import styles from './App.module.css';

// Paints nothing until opened; lazy-loading keeps its code out of the
// bundle that must parse and execute before the initial paint.
const HelpPanel = lazy(() =>
  import('../widgets/help-panel').then((mod) => ({
    default: mod.HelpPanel,
  })),
);

function stripEraSlugFromLocation() {
  if (typeof window === 'undefined') return;
  const { pathname, search, hash } = window.location;
  if (!readEntityLinkSlug(search)) return;
  const nextUrl = pathname + entityLinkSearch(null, search) + hash;
  window.history.replaceState(window.history.state, '', nextUrl);
}

function useEraLens(
  datasets: LocaleDatasets,
  extendedStatus: 'loading' | 'ready' | 'failed',
  requestExtended: () => void,
) {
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

  return { eraSlug, eraHighlight, clearEra };
}

interface AppProps {
  datasetLoader?: DatasetLoader;
}

export function App({ datasetLoader }: AppProps = {}) {
  return (
    <Suspense
      fallback={
        <main className={styles.loading}>
          <h1 className={styles.srOnly}>{m.timelinePageHeading()}</h1>
        </main>
      }
    >
      <AppContent datasetLoader={datasetLoader} />
    </Suspense>
  );
}

function AppContent({ datasetLoader = defaultDatasetLoader }: AppProps) {
  const { datasets, extendedStatus, requestExtended } =
    useLocaleDatasets(datasetLoader);
  const { eraSlug, eraHighlight, clearEra } = useEraLens(
    datasets,
    extendedStatus,
    requestExtended,
  );
  const timelineFilters = useTimelineFilters();
  const [isHelpOpen, setIsHelpOpen] = useState(false);

  const openHelp = useCallback(() => {
    setIsHelpOpen(true);
    trackEvent('help_open', { via: 'link' });
  }, []);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key !== '?' || event.ctrlKey || event.metaKey || event.altKey)
        return;
      const target = event.target;
      if (
        target instanceof HTMLElement &&
        (target.isContentEditable ||
          ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))
      )
        return;
      if (document.querySelector('[aria-modal="true"]')) return;
      setIsHelpOpen(true);
      trackEvent('help_open', { via: 'key' });
    }
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, []);

  const pinnedSlug = eraHighlight?.slug ?? null;
  const activeFilters = useMemo(
    () => timelineFilters.toActiveFilters(pinnedSlug),
    [timelineFilters, pinnedSlug],
  );

  const openMark = useCallback(
    (ref: SelectedEntityRef) => {
      const target = findEntity(datasets, ref);
      if (!target) return;
      navigateTo(entityPageHref(target.entity));
    },
    [datasets],
  );

  return (
    <>
      <div className={styles.layout}>
        <TopBar
          datasetLoader={datasetLoader}
          filters={timelineFilters}
          switchLanguageHref={switchLanguageTimelineHref(eraSlug)}
          onOpenHelp={openHelp}
        />
        <main className={styles.main}>
          <h1 className={styles.srOnly}>{m.timelinePageHeading()}</h1>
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
              onEntityClick={openMark}
              eraHighlight={eraHighlight}
              onClearEra={clearEra}
            />
          </ErrorBoundary>
        </main>
      </div>
      <Suspense fallback={null}>
        {isHelpOpen && (
          <HelpPanel isOpen={isHelpOpen} onClose={() => setIsHelpOpen(false)} />
        )}
      </Suspense>
    </>
  );
}
