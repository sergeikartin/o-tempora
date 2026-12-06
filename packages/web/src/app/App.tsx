import { lazy, Suspense, use, useEffect, useMemo, useState } from 'react';
import { useOccupationDomainFilter } from '../features/filter-by-occupation-domain';
import { useRegionFilter } from '../features/filter-by-region';
import { useConflictsMilestonesFilter } from '../features/filter-conflicts-milestones';
import { useTimelineSearch } from '../features/search-timeline-entities';
import type { FameScoreLane } from '../shared/config';
import {
  type ActiveFilters,
  entitySpan,
  spanYears,
  visibleConflicts,
  visibleMilestones,
  visiblePeople,
} from '../shared/lib/entity';
import { trackEvent } from '../shared/lib/track-event';
import { m } from '../shared/paraglide/messages.js';
import { ErrorBoundary } from '../shared/ui';
import {
  type DetailPanelEntity,
  type DetailPanelMember,
  laneColor,
  type ProfileViewState,
  type ResolvedConnection,
  useEntityDetails,
  useProfile,
} from '../widgets/detail-panel';
import { TimelineCanvas } from '../widgets/timeline-canvas';
import { TopBar } from '../widgets/top-bar';
import styles from './App.module.css';
import { type LocaleDatasets, localeDatasetsPromise } from './locale-datasets';
import { useSelectionNavigation } from './use-selection-navigation';

// Both paint nothing until opened; lazy-loading keeps their code out of the
// bundle that must parse and execute before the initial timeline paint.
const AboutPanel = lazy(() =>
  import('../widgets/about-panel').then((mod) => ({
    default: mod.AboutPanel,
  })),
);
const HelpPanel = lazy(() =>
  import('../widgets/help-panel').then((mod) => ({
    default: mod.HelpPanel,
  })),
);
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
  // Only the prerender supplies datasets directly. It cannot use runtime locale detection.
  initialDatasets?: LocaleDatasets;
}

export function App({ initialDatasets }: AppProps = {}) {
  return (
    <>
      <h1 className={styles.srOnly}>{m.siteTitle()}</h1>
      <Suspense fallback={<div className={styles.loading} />}>
        <AppContent initialDatasets={initialDatasets} />
      </Suspense>
    </>
  );
}

const LANE_FALLBACK_COLOR: Record<FameScoreLane, string> = {
  people: 'var(--color-domain-public-figure)',
  conflicts: 'var(--color-conflict)',
  milestones: 'var(--color-text-secondary)',
};

function isEntityHidden(selection: DetailPanelEntity, filters: ActiveFilters) {
  switch (selection.entityType) {
    case 'person':
      return visiblePeople([selection.entity], filters).length === 0;
    case 'conflict':
      return visibleConflicts([selection.entity], filters).length === 0;
    case 'milestone':
      return visibleMilestones([selection.entity], filters).length === 0;
  }
}

function AppContent({ initialDatasets }: AppProps) {
  const coreDatasets = initialDatasets ?? use(localeDatasetsPromise);
  const navigation = useSelectionNavigation(coreDatasets);
  const {
    datasets,
    detailLevel,
    extendedStatus,
    fameScoreValues,
    requestExtended,
    selectedEntity,
  } = navigation;
  const { selectedDomains, toggleDomain } = useOccupationDomainFilter();
  const { selectedRegions, toggleRegion } = useRegionFilter();
  const {
    selectedValues: selectedConflictsMilestonesValues,
    toggleValue: toggleConflictsMilestonesValue,
  } = useConflictsMilestonesFilter();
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
    selectedDomains,
    selectedRegions,
    selectedConflictsMilestonesValues,
  });
  const [isAboutOpen, setIsAboutOpen] = useState(false);
  const [isHelpOpen, setIsHelpOpen] = useState(false);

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

  const hasProfile = Boolean(selectedEntity?.entity.hasProfile);
  const { state: profileState, retry: retryProfile } = useProfile(
    hasProfile && selectedEntity ? selectedEntity.entity.slug : null,
  );
  const { state: detailsState, retry: retryDetails } = useEntityDetails(
    !hasProfile && selectedEntity ? selectedEntity.entity.slug : null,
  );
  const { anchor, findBySlug } = navigation;

  // On Save-Data/2G, `extended` does not idle-prefetch. If an open Profile has
  // Connections in `extended`, load it so their Marks surface on the timeline.
  useEffect(() => {
    if (profileState?.status !== 'ready') return;
    if (
      profileState.profile.connections.some((conn) => !findBySlug(conn.slug))
    ) {
      requestExtended();
    }
  }, [profileState, findBySlug, requestExtended]);

  const surfacedSlugs = useMemo(() => {
    if (!selectedEntity) return undefined;
    const slugs = new Set<string>([selectedEntity.entity.slug]);
    if (profileState?.status === 'ready') {
      for (const connection of profileState.profile.connections) {
        slugs.add(connection.slug);
      }
    }
    return slugs;
  }, [selectedEntity, profileState]);

  const filters = useMemo<ActiveFilters>(
    () => ({
      fameScoreValues,
      selectedDomains,
      selectedRegions,
      selectedConflictsMilestonesValues,
      surfacedSlugs,
    }),
    [
      fameScoreValues,
      selectedDomains,
      selectedRegions,
      selectedConflictsMilestonesValues,
      surfacedSlugs,
    ],
  );

  const panelMember = useMemo<DetailPanelMember | null>(() => {
    if (!selectedEntity) return null;
    let profileView: ProfileViewState | undefined;
    if (profileState?.status === 'ready') {
      const { connections: shipped, ...profile } = profileState.profile;
      const connections: ResolvedConnection[] = shipped.map((connection) => {
        const target = findBySlug(connection.slug);
        return {
          slug: connection.slug,
          name: connection.name,
          reason: connection.reason,
          color: target
            ? laneColor(target)
            : LANE_FALLBACK_COLOR[connection.lane],
        };
      });
      profileView = {
        status: 'ready',
        profile,
        color: laneColor(selectedEntity),
        connections,
      };
    } else {
      profileView = profileState;
    }
    return {
      entity: selectedEntity,
      isHidden: isEntityHidden(selectedEntity, filters),
      profileView,
      detailsView: hasProfile ? undefined : detailsState,
      onRetry: hasProfile ? retryProfile : retryDetails,
      anchor: anchor ?? undefined,
    };
  }, [
    selectedEntity,
    profileState,
    detailsState,
    hasProfile,
    retryProfile,
    retryDetails,
    findBySlug,
    anchor,
    filters,
  ]);

  const selectedSpan = useMemo(
    () =>
      selectedEntity ? spanYears(entitySpan(selectedEntity.entity)) : null,
    [selectedEntity],
  );

  return (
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
        selectedDomains={selectedDomains}
        onToggleDomain={toggleDomain}
        selectedRegions={selectedRegions}
        onToggleRegion={toggleRegion}
        selectedConflictsMilestonesValues={selectedConflictsMilestonesValues}
        onToggleConflictsMilestonesValue={toggleConflictsMilestonesValue}
        switchLanguageHref={navigation.siblingLocaleHref}
        onOpenHelp={() => {
          setIsHelpOpen(true);
          trackEvent('help_open', { via: 'link' });
        }}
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
            fameScoreValues={fameScoreValues}
            selectedDomains={selectedDomains}
            selectedRegions={selectedRegions}
            selectedConflictsMilestonesValues={
              selectedConflictsMilestonesValues
            }
            surfacedSlugs={surfacedSlugs}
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
      <Suspense fallback={null}>
        <HelpPanel
          isOpen={isHelpOpen}
          onClose={() => setIsHelpOpen(false)}
          onOpenAbout={() => {
            setIsHelpOpen(false);
            setIsAboutOpen(true);
            trackEvent('about_open');
          }}
        />
      </Suspense>
      <Suspense fallback={null}>
        <AboutPanel
          isOpen={isAboutOpen}
          onClose={() => setIsAboutOpen(false)}
        />
      </Suspense>
    </div>
  );
}
