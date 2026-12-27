import { useEffect, useId, useRef, useState } from 'react';
import type { EntityType } from '../../../shared/lib/entity';
import { m } from '../../../shared/paraglide/messages.js';
import { splitOnMatch } from '../lib/highlight-match';
import type { SearchResult } from '../model/useTimelineSearch';
import styles from './SearchBar.module.css';

export interface SearchBarProps {
  query: string;
  onQueryChange: (query: string) => void;
  results: SearchResult[];
  status?: 'loading' | 'ready' | 'unavailable';
  onSelectResult: (result: SearchResult) => void;
  onFocus?: () => void;
  variant?: 'compact' | 'prominent';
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
  query,
  onQueryChange,
  results,
  status = 'ready',
  onSelectResult,
  onFocus,
  variant = 'compact',
}: SearchBarProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [isDismissed, setIsDismissed] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const pointerDownInsideRef = useRef(false);
  const listId = useId();
  const hasQuery = query.trim().length > 0;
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

  function selectResult(result: SearchResult) {
    onSelectResult(result);
    onQueryChange('');
    setActiveIndex(0);
    setIsDismissed(false);
  }

  function handleClear() {
    onQueryChange('');
    setActiveIndex(0);
    setIsDismissed(false);
    inputRef.current?.focus();
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Escape') {
      if (!isOpen && query.length === 0) return;
      event.preventDefault();
      event.stopPropagation();
      onQueryChange('');
      setActiveIndex(0);
      setIsDismissed(false);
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
            onFocus?.();
          }}
          onClick={() => setIsDismissed(false)}
          onChange={(event) => {
            setIsDismissed(false);
            onQueryChange(event.target.value);
            setActiveIndex(0);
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
