import {
  CONFLICT_COLOR,
  DOMAIN_COLORS,
  MILESTONE_CATEGORY_GROUP_COLORS,
} from '../../shared/config';
import { formatYear, formatYearRange } from '../../shared/lib/date';
import type { ProfileAnchor } from '../../shared/lib/entity';
import { m } from '../../shared/paraglide/messages.js';
import type { MilestoneCategoryGroup, YearMonth } from '../../shared/types';

// Each featured profile links to a documented historical passage verified
// against the published dataset (curiosities.test.ts checks every mark,
// dataset eligibility, and anchored passage in both EN and RU).

export type MarkKind = 'person' | 'conflict' | 'milestone';

export interface CuriosityMark {
  slug: string;
  kind: MarkKind;
  color: string;
  start: YearMonth;
  end?: YearMonth;
}

export interface Curiosity {
  id: string;
  name: () => string;
  companionName?: () => string;
  lede: () => string;
  momentYear?: number;
  marks: readonly [CuriosityMark, ...CuriosityMark[]];
  lead: string;
  anchor: ProfileAnchor;
}

export function formatCuriositySpan(curiosity: Curiosity): string {
  const leadMark =
    curiosity.marks.find((mark) => mark.slug === curiosity.lead) ??
    curiosity.marks[0];
  if (leadMark.end) {
    return formatYearRange(leadMark.start.year, leadMark.end.year);
  }
  return formatYear(leadMark.start.year);
}

const person = (
  slug: string,
  domain: keyof typeof DOMAIN_COLORS,
  start: YearMonth,
  end: YearMonth,
): CuriosityMark => ({
  slug,
  kind: 'person',
  color: DOMAIN_COLORS[domain],
  start,
  end,
});

const conflict = (
  slug: string,
  start: YearMonth,
  end: YearMonth,
): CuriosityMark => ({
  slug,
  kind: 'conflict',
  color: CONFLICT_COLOR,
  start,
  end,
});

const milestone = (
  slug: string,
  categoryGroup: MilestoneCategoryGroup,
  start: YearMonth,
): CuriosityMark => ({
  slug,
  kind: 'milestone',
  start,
  color: MILESTONE_CATEGORY_GROUP_COLORS[categoryGroup],
});

// Five curated featured profiles spanning antiquity to the 21st century across
// all three lanes (People, Milestones, Conflicts): one lead two-life overlap
// paired with four chronological profile hooks.
export const LEAD_CURIOSITY: Curiosity = {
  id: 'michelangelo-leonardo',
  name: m['landingCase.michelangelo-leonardo.name'],
  companionName: m['landingCase.michelangelo-leonardo.companion'],
  lede: m['landingCase.michelangelo-leonardo.lede'],
  momentYear: 1504,
  lead: 'michelangelo',
  anchor: { kind: 'fact', index: 3 },
  marks: [
    person(
      'leonardo-da-vinci',
      'science-technology',
      { year: 1452, month: 4 },
      { year: 1519, month: 5 },
    ),
    person(
      'michelangelo',
      'arts',
      { year: 1475, month: 3 },
      { year: 1564, month: 2 },
    ),
  ],
};

export const COMPANION_CURIOSITIES: readonly Curiosity[] = [
  {
    id: 'caesar-calendar',
    name: m['landingCase.caesar-calendar.name'],
    lede: m['landingCase.caesar-calendar.lede'],
    lead: 'julius-caesar',
    anchor: { kind: 'fact', index: 2 },
    marks: [
      person(
        'julius-caesar',
        'institutions',
        { year: -99, month: 7 },
        { year: -43, month: 3 },
      ),
    ],
  },
  {
    id: 'hagia-sophia-runes',
    name: m['landingCase.hagia-sophia-runes.name'],
    lede: m['landingCase.hagia-sophia-runes.lede'],
    lead: 'hagia-sophia',
    anchor: { kind: 'fact', index: 2 },
    marks: [
      milestone('hagia-sophia', 'social-culture', { year: 532, month: 2 }),
    ],
  },
  {
    id: 'prague-defenestration',
    name: m['landingCase.prague-defenestration.name'],
    lede: m['landingCase.prague-defenestration.lede'],
    lead: 'thirty-years-war',
    anchor: { kind: 'fact', index: 1 },
    marks: [conflict('thirty-years-war', { year: 1618 }, { year: 1648 })],
  },
  {
    id: 'hawking-time-travelers',
    name: m['landingCase.hawking-time-travelers.name'],
    lede: m['landingCase.hawking-time-travelers.lede'],
    lead: 'stephen-hawking',
    anchor: { kind: 'fact', index: 3 },
    marks: [
      person(
        'stephen-hawking',
        'science-technology',
        { year: 1942, month: 1 },
        { year: 2018, month: 3 },
      ),
    ],
  },
];

export const CURIOSITIES: readonly [Curiosity, ...Curiosity[]] = [
  LEAD_CURIOSITY,
  ...COMPANION_CURIOSITIES,
];
