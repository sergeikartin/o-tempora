import { useRef } from 'react';
import {
  TimelineFilterSections,
  type TimelineFilters,
} from '../../../features/filter-timeline';
import { useModalFocus } from '../../../shared/lib/useModalFocus';
import { m } from '../../../shared/paraglide/messages.js';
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

  return (
    <>
      <button
        type="button"
        className={styles.backdrop}
        aria-label={m.closeAriaLabel()}
        tabIndex={-1}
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
          <button
            ref={closeButtonRef}
            type="button"
            className={styles.closeButton}
            aria-label={m.closeFiltersAriaLabel()}
            onClick={onClose}
          >
            ×
          </button>
        </div>
        <div className={styles.body}>
          <TimelineFilterSections filters={filters} />
        </div>
      </div>
    </>
  );
}
