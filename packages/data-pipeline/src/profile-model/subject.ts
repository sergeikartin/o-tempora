import type { EventCategoryGroup, ProfileLane } from '@o-tempora/shared-types';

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
  categoryGroup?: EventCategoryGroup;
  dateSpan: DateSpan;
  wikipediaUrl: string;
  fameScore: number;
  detailLevel: 1 | 2 | 3 | 4;
  ru?: ProfileSubjectRu;
}

export const SUBJECT_TYPE: Record<ProfileLane, string> = {
  people: 'person',
  events: 'event',
};

// Years are astronomical (docs/adr/0001-astronomical-year-numbering.md); the
// writer is briefed in BCE/CE, so the "no year 0" conversion happens here.
function toHistoricalYear(year: number): { value: number; bce: boolean } {
  return year <= 0
    ? { value: 1 - year, bce: true }
    : { value: year, bce: false };
}

// "1969", "1789–1799", "551–479 BCE", "44 BCE–14 CE", "82 CE", "1950–present";
// "c. " leads an approximate date. Only CE years below 100 carry "CE" ("82 CE",
// "5–66 CE") so 1–2 digit years aren't read as bare numbers; years >= 100 omit
// "CE" to match the web UI.
export function formatDates(span: DateSpan): string {
  const start = toHistoricalYear(span.startYear);
  const end =
    span.endYear === undefined ? undefined : toHistoricalYear(span.endYear);
  const lead = span.approximate ? 'c. ' : '';
  const endLead = span.endApproximate ? 'c. ' : '';
  const ce = (year: number) => (year < 100 ? `${year} CE` : `${year}`);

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
  const ceSuffix = start.value < 100 ? ' CE' : '';
  return `${lead}${start.value}–${endLead}${end.value}${ceSuffix}`;
}
