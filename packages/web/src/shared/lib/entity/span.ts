import type {
  ConflictEntry,
  Milestone,
  Person,
  ProfileKeyMoment,
  YearMonth,
} from '../../types';
import { today, yearMonthToFractionalYear } from '../date';

// What the entity occupies on the time axis, to the precision the data has. A
// PointInTime has equal ends; any Period without an end (a living person or an
// ongoing conflict/milestone) runs through to the present.
export interface EntitySpan {
  start: YearMonth;
  end: YearMonth;
  isPoint: boolean;
  // A Period with no end that runs through to the present.
  isOngoing: boolean;
}

export type SpannedEntity = Person | ConflictEntry | Milestone;

export function entitySpan(
  entity: SpannedEntity,
  currentYear = today(),
): EntitySpan {
  if ('lifespan' in entity || 'period' in entity) {
    const { start, end } =
      'lifespan' in entity ? entity.lifespan : entity.period;
    return {
      start,
      end: end ?? { year: currentYear },
      isPoint: false,
      isOngoing: end === undefined,
    };
  }
  const at =
    'approximateDate' in entity &&
    entity.approximateDate &&
    !entity.at.approximate
      ? { ...entity.at, approximate: true as const }
      : entity.at;
  return { start: at, end: at, isPoint: true, isOngoing: false };
}

// A Key Moment spanning multiple astronomical years (parsed at build time) is
// drawn as a capsule; a single-year or undated moment as a dot.
export function isKeyMomentSpan(
  moment: Pick<ProfileKeyMoment, 'startYear' | 'endYear'>,
): boolean {
  return (
    moment.startYear !== undefined &&
    moment.endYear !== undefined &&
    moment.endYear > moment.startYear
  );
}

export interface YearSpan {
  startApproximate?: true;
  endApproximate?: true;
  startYear: number;
  endYear: number;
}

export function spanYears(span: Pick<EntitySpan, 'start' | 'end'>): YearSpan {
  return {
    ...(span.start.approximate && { startApproximate: true as const }),
    ...(span.end.approximate && { endApproximate: true as const }),
    startYear: yearMonthToFractionalYear(span.start),
    endYear: yearMonthToFractionalYear(span.end),
  };
}
