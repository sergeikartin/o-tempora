import { useId, useState } from 'react';
import {
  MACRO_REGION_LABELS,
  MACRO_REGION_SUBREGIONS,
  MACRO_REGIONS,
  type MacroRegion,
  REGION_LABELS,
} from '../../../shared/config';
import { m } from '../../../shared/paraglide/messages.js';
import type { Region } from '../../../shared/types';
import { FilterPillList } from './FilterPillList';
import styles from './RegionFilterGroups.module.css';

interface RegionFilterGroupsProps {
  selected: Region[];
  onToggleRegion: (region: Region) => void;
  onToggleMacroRegion: (macroRegion: MacroRegion) => void;
}

export function RegionFilterGroups({
  selected,
  onToggleRegion,
  onToggleMacroRegion,
}: RegionFilterGroupsProps) {
  const idPrefix = useId();
  const [expanded, setExpanded] = useState<ReadonlySet<MacroRegion>>(
    () => new Set(),
  );

  function toggleExpanded(macroRegion: MacroRegion) {
    setExpanded((current) => {
      const next = new Set(current);
      if (next.has(macroRegion)) next.delete(macroRegion);
      else next.add(macroRegion);
      return next;
    });
  }

  return (
    <ul className={styles.list}>
      {MACRO_REGIONS.map((macroRegion) => {
        const subregions = MACRO_REGION_SUBREGIONS[macroRegion];
        const label = MACRO_REGION_LABELS[macroRegion];
        const selectedCount = subregions.filter((region) =>
          selected.includes(region),
        ).length;
        const totalCount = subregions.length;
        const isAllSelected = selectedCount === totalCount;
        const isPartial = selectedCount > 0 && !isAllSelected;
        const isExpanded = expanded.has(macroRegion);
        const subregionsId = `${idPrefix}-${macroRegion}`;

        return (
          <li key={macroRegion} className={styles.group}>
            <div className={styles.row}>
              <button
                type="button"
                className={[
                  styles.macroPill,
                  isAllSelected && styles.macroPillActive,
                  isPartial && styles.macroPillPartial,
                ]
                  .filter(Boolean)
                  .join(' ')}
                aria-pressed={
                  isAllSelected ? true : isPartial ? 'mixed' : false
                }
                aria-label={
                  selectedCount > 0
                    ? m.filterByMacroRegionCount({
                        label,
                        selected: selectedCount,
                        total: totalCount,
                      })
                    : m.filterByLabel({ label })
                }
                onClick={() => onToggleMacroRegion(macroRegion)}
              >
                <span className={styles.macroLabel}>{label}</span>
                {selectedCount > 0 && (
                  <>
                    {' '}
                    <span className={styles.count} aria-hidden="true">
                      {selectedCount}/{totalCount}
                    </span>
                  </>
                )}
              </button>
              <button
                type="button"
                className={[
                  styles.expandButton,
                  isExpanded && styles.expandButtonOpen,
                ]
                  .filter(Boolean)
                  .join(' ')}
                aria-expanded={isExpanded}
                aria-controls={isExpanded ? subregionsId : undefined}
                aria-label={
                  isExpanded
                    ? m.collapseMacroRegionAriaLabel({ region: label })
                    : m.expandMacroRegionAriaLabel({ region: label })
                }
                onClick={() => toggleExpanded(macroRegion)}
              >
                <span className={styles.chevron} aria-hidden="true">
                  <svg
                    width="12"
                    height="12"
                    viewBox="0 0 12 12"
                    fill="none"
                    aria-hidden="true"
                    focusable="false"
                  >
                    <path
                      d="M4.5 2.5L8 6L4.5 9.5"
                      stroke="currentColor"
                      strokeWidth="1.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </span>
              </button>
            </div>
            {isExpanded && (
              <div id={subregionsId} className={styles.subregions}>
                <FilterPillList
                  values={subregions}
                  selected={selected}
                  onToggle={onToggleRegion}
                  labelOf={(region) => REGION_LABELS[region]}
                  layout="wrap"
                />
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
