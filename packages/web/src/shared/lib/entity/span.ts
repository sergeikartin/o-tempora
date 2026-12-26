import type {
  Conflict,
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

export type SpannedEntity = Person | Conflict | Milestone;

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
  return { start: entity.at, end: entity.at, isPoint: true, isOngoing: false };
}

// Structured astronomical span for a Key Moment (`at` or `period`), or null
// for century-only / undated moments that have no timeline mark.
export function keyMomentSpan(
  moment: Pick<ProfileKeyMoment, 'at' | 'period'>,
): EntitySpan | null {
  if (moment.period) {
    return {
      start: moment.period.start,
      end: moment.period.end,
      isPoint: false,
      isOngoing: false,
    };
  }
  if (moment.at) {
    return {
      start: moment.at,
      end: moment.at,
      isPoint: true,
      isOngoing: false,
    };
  }
  return null;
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
