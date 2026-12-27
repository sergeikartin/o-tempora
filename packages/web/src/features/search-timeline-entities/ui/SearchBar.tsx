import { useCallback, useEffect, useId, useRef, useState } from 'react';
import {
  type DatasetLoader,
  defaultDatasetLoader,
  type LocaleDatasets,
  mergeDatasets,
} from '../../../shared/api';
import { entityPageHref, navigateTo } from '../../../shared/config';
import type { EntityType } from '../../../shared/lib/entity';
import { trackEvent } from '../../../shared/lib/track-event';
import { m } from '../../../shared/paraglide/messages.js';
import { splitOnMatch } from '../lib/highlight-match';
import {
  type SearchResult,
  useTimelineSearch,
} from '../model/useTimelineSearch';
import styles from './SearchBar.module.css';

export interface SearchBarProps {
  datasetLoader?: DatasetLoader;
  variant?: 'compact' | 'prominent';
}

type LoadStatus = 'idle' | 'loading' | 'ready' | 'failed';

interface SearchLoadState {
  loader: DatasetLoader;
  status: LoadStatus;
  index: LocaleDatasets | null;
}

const ENTITY_TYPE_LABEL: Record<EntityType, () => string> = {
  person: m.searchEntityTypePerson,
  conflict: m.searchEntityTypeConflict,
  milestone: m.searchEntityTypeMilestone,
};

const STATUS_MESSAGE = {
  loading: m.searchLoading,
  unavailable: m.searchUnavailable,
};

export function SearchBar({
  datasetLoader = defaultDatasetLoader,
  variant = 'compact',
}: SearchBarProps = {}) {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const [isDismissed, setIsDismissed] = useState(false);
  const [loadState, setLoadState] = useState<SearchLoadState>({
    loader: datasetLoader,
    status: 'idle',
    index: null,
  });
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const pointerDownInsideRef = useRef(false);
  const requestIdRef = useRef(0);
  const inFlightLoaderRef = useRef<DatasetLoader | null>(null);
  const listId = useId();

  const currentStatus: LoadStatus =
    loadState.loader === datasetLoader ? loadState.status : 'idle';
  const currentIndex =
    loadState.loader === datasetLoader ? loadState.index : null;

  useEffect(() => {
    return () => {
      requestIdRef.current += 1;
      if (inFlightLoaderRef.current === datasetLoader) {
        inFlightLoaderRef.current = null;
      }
    };
  }, [datasetLoader]);

  const ensureSearchIndex = useCallback(() => {
    if (currentIndex !== null || inFlightLoaderRef.current === datasetLoader) {
      return;
    }
    const requestId = ++requestIdRef.current;
    inFlightLoaderRef.current = datasetLoader;
    setLoadState({ loader: datasetLoader, status: 'loading', index: null });

    const corePromise = datasetLoader.loadCore();
    const extendedPromise = datasetLoader.loadExtended();
    datasetLoader.requestExtended();

    Promise.all([corePromise, extendedPromise]).then(
      ([core, extended]) => {
        if (requestIdRef.current !== requestId) return;
        inFlightLoaderRef.current = null;
        setLoadState({
          loader: datasetLoader,
          status: 'ready',
          index: mergeDatasets(core, extended),
        });
      },
      () => {
        if (requestIdRef.current !== requestId) return;
        inFlightLoaderRef.current = null;
        setLoadState({
          loader: datasetLoader,
          status: 'failed',
          index: null,
        });
      },
    );
  }, [currentIndex, datasetLoader]);

  const results = useTimelineSearch({
    query,
    index: currentIndex,
  });

  const hasQuery = query.trim().length > 0;
  const status: 'loading' | 'ready' | 'unavailable' = !hasQuery
    ? 'ready'
    : currentStatus === 'ready'
      ? 'ready'
      : currentStatus === 'failed'
        ? 'unavailable'
        : 'loading';
  const isOpen = hasQuery && !isDismissed;
  const statusMessage =
    status === 'ready'
      ? isOpen && results.length === 0
        ? m.searchNoResults()
        : null
      : STATUS_MESSAGE[status]();
  const showDropdown = !isDismissed && (isOpen || Boolean(statusMessage));
  const clampedActiveIndex =
    results.length === 0
      ? -1
      : activeIndex >= 0 && activeIndex < results.length
        ? activeIndex
        : 0;

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    function handlePointerDownCapture() {
      pointerDownInsideRef.current = true;
      const reset = () => {
        pointerDownInsideRef.current = false;
      };
      window.addEventListener('pointerup', reset, { once: true });
      window.addEventListener('pointercancel', reset, { once: true });
    }
    function handleFocusOut(event: FocusEvent) {
      if (pointerDownInsideRef.current) return;
      const next = event.relatedTarget;
      if (next instanceof Node && container?.contains(next)) return;
      setIsDismissed(true);
    }
    container.addEventListener('pointerdown', handlePointerDownCapture, {
      capture: true,
    });
    container.addEventListener('focusout', handleFocusOut);
    return () => {
      container.removeEventListener('pointerdown', handlePointerDownCapture, {
        capture: true,
      });
      container.removeEventListener('focusout', handleFocusOut);
    };
  }, []);

  useEffect(() => {
    if (!showDropdown) return;
    function handleOutsidePointerDown(event: PointerEvent) {
      const container = containerRef.current;
      if (
        container &&
        event.target instanceof Node &&
        !container.contains(event.target)
      ) {
        setIsDismissed(true);
      }
    }
    document.addEventListener('pointerdown', handleOutsidePointerDown);
    return () =>
      document.removeEventListener('pointerdown', handleOutsidePointerDown);
  }, [showDropdown]);

  function resetFailedLoad() {
    if (currentStatus === 'failed') {
      setLoadState({ loader: datasetLoader, status: 'idle', index: null });
    }
  }

  function selectResult(result: SearchResult) {
    trackEvent('search_jump', { entityType: result.entityType });
    navigateTo(entityPageHref(result));
    setQuery('');
    setActiveIndex(0);
    setIsDismissed(false);
  }

  function handleClear() {
    setQuery('');
    setActiveIndex(0);
    setIsDismissed(false);
    resetFailedLoad();
    inputRef.current?.focus();
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Escape') {
      if (!isOpen && query.length === 0) return;
      event.preventDefault();
      event.stopPropagation();
      setQuery('');
      setActiveIndex(0);
      setIsDismissed(false);
      resetFailedLoad();
      return;
    }
    if (!hasQuery || results.length === 0) return;
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (isDismissed) {
        setIsDismissed(false);
        setActiveIndex(0);
        return;
      }
      setActiveIndex((clampedActiveIndex + 1) % results.length);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (isDismissed) {
        setIsDismissed(false);
        setActiveIndex(results.length - 1);
        return;
      }
      setActiveIndex(
        (clampedActiveIndex - 1 + results.length) % results.length,
      );
    } else if (event.key === 'Enter') {
      if (!isOpen) return;
      const result = results[clampedActiveIndex];
      if (!result) return;
      event.preventDefault();
      selectResult(result);
    }
  }

  const isProminent = variant === 'prominent';
  const hasClearButton = query.length > 0;

  return (
    <div
      ref={containerRef}
      className={
        isProminent
          ? `${styles.container} ${styles.prominent}`
          : styles.container
      }
    >
      <div className={styles.inputWrapper}>
        <svg
          className={
            isProminent
              ? `${styles.searchIcon} ${styles.searchIconProminent}`
              : styles.searchIcon
          }
          width={isProminent ? 18 : 14}
          height={isProminent ? 18 : 14}
          viewBox="0 0 20 20"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <circle cx="9" cy="9" r="5.5" />
          <path d="m13.2 13.2 3.3 3.3" />
        </svg>
        <input
          ref={inputRef}
          type="text"
          className={[
            styles.input,
            isProminent && styles.inputProminent,
            hasClearButton && styles.inputWithClear,
          ]
            .filter(Boolean)
            .join(' ')}
          value={query}
          onFocus={() => {
            setIsDismissed(false);
            ensureSearchIndex();
          }}
          onClick={() => setIsDismissed(false)}
          onChange={(event) => {
            const nextQuery = event.target.value;
            setIsDismissed(false);
            setQuery(nextQuery);
            setActiveIndex(0);
            if (nextQuery.trim().length > 0) {
              if (currentStatus === 'idle') ensureSearchIndex();
            } else {
              resetFailedLoad();
            }
          }}
          onKeyDown={handleKeyDown}
          placeholder={m.searchPlaceholder()}
          aria-label={m.searchInputAriaLabel()}
          role="combobox"
          aria-expanded={isOpen}
          aria-controls={isOpen ? listId : undefined}
          aria-activedescendant={
            isOpen && clampedActiveIndex >= 0
              ? `${listId}-${clampedActiveIndex}`
              : undefined
          }
          autoComplete="off"
        />
        {hasClearButton && (
          <button
            type="button"
            className={
              isProminent
                ? `${styles.clearButton} ${styles.clearButtonProminent}`
                : styles.clearButton
            }
            aria-label={m.searchClearAriaLabel()}
            onClick={handleClear}
          >
            <svg
              width={isProminent ? 16 : 14}
              height={isProminent ? 16 : 14}
              viewBox="0 0 20 20"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.75"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M5.5 5.5 14.5 14.5M14.5 5.5 5.5 14.5" />
            </svg>
          </button>
        )}
      </div>
      {showDropdown && (
        <div className={styles.dropdown}>
          {statusMessage && (
            <div role="status" className={styles.status}>
              {statusMessage}
            </div>
          )}
          {isOpen && (
            <div
              id={listId}
              role="listbox"
              aria-label={m.searchResultsAriaLabel()}
              aria-busy={status === 'loading'}
            >
              {results.map((result, index) => {
                const nameSplit = splitOnMatch(result.name, query);
                const isActive = index === clampedActiveIndex;
                return (
                  <div
                    key={`${result.entityType}-${result.id}`}
                    id={`${listId}-${index}`}
                    role="option"
                    aria-selected={isActive}
                    // Not in tab order: the input keeps focus and points at the
                    // active option via aria-activedescendant.
                    tabIndex={-1}
                  >
                    <button
                      type="button"
                      className={[
                        styles.result,
                        isActive && styles.resultActive,
                      ]
                        .filter(Boolean)
                        .join(' ')}
                      onMouseEnter={() => setActiveIndex(index)}
                      onClick={() => selectResult(result)}
                    >
                      <span className={styles.badge}>
                        {ENTITY_TYPE_LABEL[result.entityType]()}
                      </span>
                      <span className={styles.resultText}>
                        <span className={styles.name}>
                          {nameSplit ? (
                            <>
                              {nameSplit.before}
                              <strong>{nameSplit.match}</strong>
                              {nameSplit.after}
                            </>
                          ) : (
                            result.name
                          )}
                        </span>
                      </span>
                      {result.hasProfile && (
                        <span className={styles.profileBadge}>
                          {m.searchProfileBadge()}
                        </span>
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
