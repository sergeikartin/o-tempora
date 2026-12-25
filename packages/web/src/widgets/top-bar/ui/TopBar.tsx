import { useCallback, useState } from 'react';
import { DetailLevelSwitch } from '../../../features/filter-by-fame-score';
import type { TimelineFilters } from '../../../features/filter-timeline';
import {
  SearchBar,
  type SearchResult,
} from '../../../features/search-timeline-entities';
import {
  type DetailLevel,
  type DetailLevelId,
  LANDING_HREF,
} from '../../../shared/config';
import { m } from '../../../shared/paraglide/messages.js';
import { getLocale } from '../../../shared/paraglide/runtime.js';
import { Logo } from '../../../shared/ui';
import { FiltersPanel } from './FiltersPanel';
import styles from './TopBar.module.css';

interface TopBarProps {
  selectedLevelId?: DetailLevelId;
  onSelectDetailLevel?: (level: DetailLevel) => void;
  loadingLevelIds?: DetailLevelId[];
  searchQuery: string;
  onSearchQueryChange: (query: string) => void;
  searchResults: SearchResult[];
  searchStatus?: 'loading' | 'ready' | 'unavailable';
  searchOpenStatus?: 'opening' | 'open-failed';
  onSelectSearchResult: (result: SearchResult) => void;
  filters?: TimelineFilters;
  onOpenHelp: () => void;
  switchLanguageHref: string;
}

export function TopBar({
  selectedLevelId,
  onSelectDetailLevel,
  loadingLevelIds = [],
  searchQuery,
  onSearchQueryChange,
  searchResults,
  searchStatus,
  searchOpenStatus,
  onSelectSearchResult,
  filters,
  onOpenHelp,
  switchLanguageHref,
}: TopBarProps) {
  const [isFiltersOpen, setIsFiltersOpen] = useState(false);
  const closeFilters = useCallback(() => setIsFiltersOpen(false), []);
  const showDetailLevel = Boolean(selectedLevelId && onSelectDetailLevel);

  return (
    <header className={styles.topBar}>
      <a className={styles.logo} href={LANDING_HREF}>
        <Logo />
      </a>
      <div className={styles.search}>
        <SearchBar
          query={searchQuery}
          onQueryChange={onSearchQueryChange}
          results={searchResults}
          status={searchQuery.trim() ? searchStatus : searchOpenStatus}
          onSelectResult={onSelectSearchResult}
        />
      </div>
      {showDetailLevel && selectedLevelId && onSelectDetailLevel && (
        <div className={styles.detailLevel}>
          <DetailLevelSwitch
            selectedLevelId={selectedLevelId}
            onSelectLevel={onSelectDetailLevel}
            loadingLevelIds={loadingLevelIds}
          />
        </div>
      )}
      {filters && (
        <div className={styles.filtersAnchor}>
          <button
            type="button"
            className={styles.button}
            aria-haspopup="dialog"
            aria-expanded={isFiltersOpen}
            aria-label={
              filters.activeCount > 0
                ? m.filtersActiveAriaLabel({ count: filters.activeCount })
                : undefined
            }
            onClick={() => setIsFiltersOpen((open) => !open)}
          >
            {m.filtersLabel()}
            {filters.activeCount > 0 && (
              <span className={styles.badge} aria-hidden="true">
                {filters.activeCount}
              </span>
            )}
          </button>
          {isFiltersOpen && (
            <FiltersPanel onClose={closeFilters} filters={filters} />
          )}
        </div>
      )}
      <button
        type="button"
        className={`${styles.button} ${styles.helpButton}`}
        aria-label={m.helpLabel()}
        aria-keyshortcuts="?"
        onClick={onOpenHelp}
      >
        ?
      </button>
      <a
        className={`${styles.button} ${styles.languageLink}`}
        href={switchLanguageHref}
        lang={getLocale() === 'ru' ? 'en' : 'ru'}
        data-switch-language
      >
        {m.switchLanguageLabel()}
      </a>
    </header>
  );
}
