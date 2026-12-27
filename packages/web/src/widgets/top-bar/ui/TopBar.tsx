import { useCallback, useState } from 'react';
import type { TimelineFilters } from '../../../features/filter-timeline';
import {
  SearchBar,
  type SearchResult,
} from '../../../features/search-timeline-entities';
import { LANDING_HREF } from '../../../shared/config';
import { m } from '../../../shared/paraglide/messages.js';
import { getLocale } from '../../../shared/paraglide/runtime.js';
import { Logo } from '../../../shared/ui';
import { FiltersPanel } from './FiltersPanel';
import styles from './TopBar.module.css';

interface TopBarProps {
  searchQuery: string;
  onSearchQueryChange: (query: string) => void;
  searchResults: SearchResult[];
  searchStatus?: 'loading' | 'ready' | 'unavailable';
  onSelectSearchResult: (result: SearchResult) => void;
  onSearchFocus?: () => void;
  filters?: TimelineFilters;
  onOpenHelp?: () => void;
  switchLanguageHref: string;
}

export function TopBar({
  searchQuery,
  onSearchQueryChange,
  searchResults,
  searchStatus,
  onSelectSearchResult,
  onSearchFocus,
  filters,
  onOpenHelp,
  switchLanguageHref,
}: TopBarProps) {
  const [isFiltersOpen, setIsFiltersOpen] = useState(false);
  const closeFilters = useCallback(() => setIsFiltersOpen(false), []);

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
          status={searchQuery.trim() ? searchStatus : undefined}
          onSelectResult={onSelectSearchResult}
          onFocus={onSearchFocus}
        />
      </div>
      <div className={styles.actions}>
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
        {onOpenHelp && (
          <button
            type="button"
            className={`${styles.button} ${styles.helpButton}`}
            aria-label={m.helpLabel()}
            aria-keyshortcuts="?"
            onClick={onOpenHelp}
          >
            <span aria-hidden="true">?</span>
          </button>
        )}
        <a
          className={`${styles.button} ${styles.languageLink}`}
          href={switchLanguageHref}
          lang={getLocale() === 'ru' ? 'en' : 'ru'}
          data-switch-language
        >
          {m.switchLanguageLabel()}
        </a>
      </div>
    </header>
  );
}
