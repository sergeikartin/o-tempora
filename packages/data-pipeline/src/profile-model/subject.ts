import type { ProfileLane } from '@o-tempora/shared-types';

export interface ProfileSubjectRu {
  name?: string;
  tagline?: string;
  description?: string;
}

export interface DateSpan {
  startYear: number;
  endYear?: number;
  ongoing?: boolean;
  approximate?: boolean;
  endApproximate?: boolean;
}

export interface ProfileSubject {
  // Wikidata QID; a Person's dataset `id` is Pantheon's, so it is not this.
  qid: string;
  lane: ProfileLane;
  slug: string;
  name: string;
  tagline?: string;
  dateSpan: DateSpan;
  wikipediaUrl: string;
  fameScore: number;
  detailLevel: 1 | 2 | 3 | 4;
  ru?: ProfileSubjectRu;
}

export const SUBJECT_TYPE: Record<ProfileLane, string> = {
  people: 'person',
  conflicts: 'conflict',
  milestones: 'milestone',
};

// Years are astronomical (docs/adr/0001-astronomical-year-numbering.md); the
// writer is briefed in BCE/CE, so the "no year 0" conversion happens here.
function toHistoricalYear(year: number): { value: number; bce: boolean } {
  return year <= 0
    ? { value: 1 - year, bce: true }
    : { value: year, bce: false };
}

// "1969", "1789–1799", "551–479 BCE", "44 BCE–14 CE", "1950–present"; "c. "
// leads an approximate date. A CE year below 1000 carries "CE" ("476 CE",
// "600–900 CE") so it is not read as a bare number.
export function formatDates(span: DateSpan): string {
  const start = toHistoricalYear(span.startYear);
  const end =
    span.endYear === undefined ? undefined : toHistoricalYear(span.endYear);
  const lead = span.approximate ? 'c. ' : '';
  const endLead = span.endApproximate ? 'c. ' : '';
  const ce = (year: number) => (year < 1000 ? `${year} CE` : `${year}`);

  if (
    !end ||
    (span.endYear === span.startYear &&
      !!span.approximate === !!span.endApproximate)
  ) {
    const label = start.bce ? `${start.value} BCE` : ce(start.value);
    return `${lead}${label}${span.ongoing && !end ? '–present' : ''}`;
  }
  if (start.bce && end.bce)
    return `${lead}${start.value}–${endLead}${end.value} BCE`;
  if (start.bce) return `${lead}${start.value} BCE–${endLead}${end.value} CE`;
  const ceSuffix = start.value < 1000 ? ' CE' : '';
  return `${lead}${start.value}–${endLead}${end.value}${ceSuffix}`;
}
