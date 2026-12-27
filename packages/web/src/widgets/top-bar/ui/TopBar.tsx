import { useCallback, useState } from 'react';
import type { TimelineFilters } from '../../../features/filter-timeline';
import { SearchBar } from '../../../features/search-timeline-entities';
import type { DatasetLoader } from '../../../shared/api';
import { LANDING_HREF } from '../../../shared/config';
import { m } from '../../../shared/paraglide/messages.js';
import { LanguageSwitch, Logo } from '../../../shared/ui';
import { FiltersPanel } from './FiltersPanel';
import styles from './TopBar.module.css';

interface TopBarProps {
  datasetLoader?: DatasetLoader;
  filters?: TimelineFilters;
  onOpenHelp?: () => void;
  switchLanguageHref: string;
}

export function TopBar({
  datasetLoader,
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
        <SearchBar datasetLoader={datasetLoader} />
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
            aria-label={m.helpHeading()}
            title={m.helpHeading()}
            aria-keyshortcuts="?"
            onClick={onOpenHelp}
          >
            <span aria-hidden="true">?</span>
          </button>
        )}
        <LanguageSwitch
          className={styles.languageSwitch}
          href={switchLanguageHref}
        />
      </div>
    </header>
  );
}
