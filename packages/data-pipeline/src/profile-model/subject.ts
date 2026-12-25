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
// writer is briefed in BC/AD, so the "no year 0" conversion happens here.
function bcOrAd(year: number): { value: number; bc: boolean } {
  return year <= 0 ? { value: 1 - year, bc: true } : { value: year, bc: false };
}

export function subjectBrief({
  qid,
  lane,
  slug,
  name,
  tagline,
  dateSpan,
  wikipediaUrl,
}: ProfileSubject) {
  return {
    qid,
    lane,
    slug,
    name,
    ...(tagline ? { tagline } : {}),
    dates: formatDates(dateSpan),
    wikipediaUrl,
  };
}

// "1969", "1789–1799", "551–479 BC", "44 BC–AD 14", "1950–present"; "c. "
// leads an approximate date. A CE year below 1000 is written "AD 476" so it
// is not read as a bare number.
export function formatDates(span: DateSpan): string {
  const start = bcOrAd(span.startYear);
  const end = span.endYear === undefined ? undefined : bcOrAd(span.endYear);
  const lead = span.approximate ? 'c. ' : '';
  const endLead = span.endApproximate ? 'c. ' : '';
  const ce = (year: number) => (year < 1000 ? `AD ${year}` : `${year}`);

  if (
    !end ||
    (span.endYear === span.startYear &&
      !!span.approximate === !!span.endApproximate)
  ) {
    const label = start.bc ? `${start.value} BC` : ce(start.value);
    return `${lead}${label}${span.ongoing && !end ? '–present' : ''}`;
  }
  if (start.bc && end.bc)
    return `${lead}${start.value}–${endLead}${end.value} BC`;
  if (start.bc) return `${lead}${start.value} BC–${endLead}AD ${end.value}`;
  return `${lead}${ce(start.value)}–${endLead}${end.value}`;
}
