import {
  DOMAIN_COLORS,
  DOMAIN_LABELS,
  EVENT_CATEGORY_GROUP_COLORS,
  EVENT_CATEGORY_GROUP_LABELS,
} from '../../../shared/config';
import { m } from '../../../shared/paraglide/messages.js';
import {
  EVENT_CATEGORY_GROUPS,
  OCCUPATION_DOMAINS,
} from '../../../shared/types';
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
    toggleEventGroup,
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
        <h3 className={styles.heading}>{m.eventsHeading()}</h3>
        <FilterPillList
          values={EVENT_CATEGORY_GROUPS}
          selected={selection.selectedEventGroups}
          onToggle={toggleEventGroup}
          labelOf={(group) => EVENT_CATEGORY_GROUP_LABELS[group]}
          colorOf={(group) => EVENT_CATEGORY_GROUP_COLORS[group]}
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
