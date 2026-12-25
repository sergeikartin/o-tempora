import {
  formatYearMonth,
  formatYearMonthRange,
} from '../../../shared/lib/date';
import type { TimelineEntity } from '../../../shared/lib/entity';
import type { ConflictEntry, Milestone, Person } from '../../../shared/types';

export interface DrawerContent {
  name: string;
  // Point milestones always show a date. Estimated conflict and period dates
  // also need a structured label because taglines can omit the qualifier.
  dateLine?: string;
  tagline: string;
}

function personContent(person: Person): DrawerContent {
  return {
    name: person.name,
    tagline: person.tagline,
  };
}

function approximateDateLine(
  entry: ConflictEntry | Milestone,
): string | undefined {
  if ('at' in entry)
    return entry.at.approximate ? formatYearMonth(entry.at) : undefined;
  const { start, end } = entry.period;
  if (!start.approximate && !end?.approximate) return undefined;
  return end ? formatYearMonthRange(start, end) : formatYearMonth(start);
}

function conflictEntryContent(entry: ConflictEntry): DrawerContent {
  return {
    name: entry.name,
    dateLine: approximateDateLine(entry),
    tagline: entry.tagline,
  };
}

function milestoneContent(milestone: Milestone): DrawerContent {
  return {
    name: milestone.name,
    dateLine:
      'period' in milestone
        ? approximateDateLine(milestone)
        : formatYearMonth({
            ...milestone.at,
            approximate: milestone.at.approximate ?? milestone.approximateDate,
          }),
    tagline: milestone.tagline,
  };
}

export function buildDrawerContent(selected: TimelineEntity): DrawerContent {
  switch (selected.entityType) {
    case 'person':
      return personContent(selected.entity);
    case 'conflict':
      return conflictEntryContent(selected.entity);
    case 'milestone':
      return milestoneContent(selected.entity);
  }
}
