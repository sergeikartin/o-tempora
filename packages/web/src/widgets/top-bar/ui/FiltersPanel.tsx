import { useRef } from 'react';
import {
  TimelineFilterSections,
  type TimelineFilters,
} from '../../../features/filter-timeline';
import { useModalFocus } from '../../../shared/lib/useModalFocus';
import { m } from '../../../shared/paraglide/messages.js';
import { XIcon } from '../../../shared/ui';
import styles from './FiltersPanel.module.css';

interface FiltersPanelProps {
  onClose: () => void;
  filters: TimelineFilters;
}

export function FiltersPanel({ onClose, filters }: FiltersPanelProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  useModalFocus({
    isOpen: true,
    panelRef,
    initialFocusRef: closeButtonRef,
    onClose,
  });

  function handleClearAll() {
    filters.clearAll();
    closeButtonRef.current?.focus();
  }

  return (
    <>
      <button
        type="button"
        className={styles.backdrop}
        aria-label={m.closeAriaLabel()}
        tabIndex={-1}
        data-modal-backdrop=""
        onClick={onClose}
      />
      <div
        ref={panelRef}
        className={styles.panel}
        role="dialog"
        aria-modal="true"
        aria-label={m.filtersLabel()}
      >
        <div className={styles.header}>
          <h2 className={styles.title}>{m.filtersLabel()}</h2>
          <div className={styles.headerActions}>
            {filters.activeCount > 0 && (
              <button
                type="button"
                className={styles.clearButton}
                onClick={handleClearAll}
              >
                {m.filtersClearAll()}
              </button>
            )}
            <button
              ref={closeButtonRef}
              type="button"
              className={styles.closeButton}
              aria-label={m.closeFiltersAriaLabel()}
              onClick={onClose}
            >
              <XIcon size={16} />
            </button>
          </div>
        </div>
        <div className={styles.body}>
          <TimelineFilterSections filters={filters} />
        </div>
      </div>
    </>
  );
}
