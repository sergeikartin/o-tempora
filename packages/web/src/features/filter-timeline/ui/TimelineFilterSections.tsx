import {
  CONFLICTS_MILESTONES_FILTER_COLORS,
  CONFLICTS_MILESTONES_FILTER_LABELS,
  CONFLICTS_MILESTONES_FILTER_VALUES,
  DOMAIN_COLORS,
  DOMAIN_LABELS,
} from '../../../shared/config';
import { m } from '../../../shared/paraglide/messages.js';
import { OCCUPATION_DOMAINS } from '../../../shared/types';
import type { TimelineFilters } from '../model/useTimelineFilters';
import { FilterPillList } from './FilterPillList';
import { RegionFilterGroups } from './RegionFilterGroups';
import styles from './TimelineFilterSections.module.css';

interface TimelineFilterSectionsProps {
  filters: TimelineFilters;
}

export function TimelineFilterSections({
  filters,
}: TimelineFilterSectionsProps) {
  const {
    selection,
    toggleDomain,
    toggleRegion,
    toggleMacroRegion,
    toggleConflictsMilestonesValue,
  } = filters;

  return (
    <>
      <section className={styles.section}>
        <h3 className={styles.heading}>{m.occupationHeading()}</h3>
        <FilterPillList
          values={OCCUPATION_DOMAINS}
          selected={selection.selectedDomains}
          onToggle={toggleDomain}
          labelOf={(domain) => DOMAIN_LABELS[domain]}
          colorOf={(domain) => DOMAIN_COLORS[domain]}
          layout="wrap"
        />
      </section>
      <section className={styles.section}>
        <h3 className={styles.heading}>{m.conflictsMilestonesHeading()}</h3>
        <FilterPillList
          values={CONFLICTS_MILESTONES_FILTER_VALUES}
          selected={selection.selectedConflictsMilestonesValues}
          onToggle={toggleConflictsMilestonesValue}
          labelOf={(value) => CONFLICTS_MILESTONES_FILTER_LABELS[value]}
          colorOf={(value) => CONFLICTS_MILESTONES_FILTER_COLORS[value]}
          layout="wrap"
        />
      </section>
      <section className={styles.section}>
        <h3 className={styles.heading}>{m.regionHeading()}</h3>
        <RegionFilterGroups
          selected={selection.selectedRegions}
          onToggleRegion={toggleRegion}
          onToggleMacroRegion={toggleMacroRegion}
        />
      </section>
    </>
  );
}
