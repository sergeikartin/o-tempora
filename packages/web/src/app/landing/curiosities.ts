import {
  DOMAIN_COLORS,
  MILESTONE_CATEGORY_GROUP_COLORS,
} from '../../shared/config';
import type { ProfileAnchor } from '../../shared/lib/entity';
import { m } from '../../shared/paraglide/messages.js';
import type { MilestoneCategoryGroup, YearMonth } from '../../shared/types';

// Each Curiosity is a documented historical overlap verified against the
// published dataset (curiosities.test.ts checks every mark, lead passage, and
// companion connection in both EN and RU).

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
  year: string;
  name: () => string;
  lede: () => string;
  marks: readonly CuriosityMark[];
  lead: string;
  anchor: ProfileAnchor;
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

// Five chronological hooks spanning 802 to 1930, chosen for breadth across eras
// and instant "wait, really?" surprise in both English and Russian.
export const CURIOSITIES: readonly [Curiosity, ...Curiosity[]] = [
  {
    id: 'charlemagne-elephant',
    year: '802',
    name: m['landingCase.charlemagne-elephant.name'],
    lede: m['landingCase.charlemagne-elephant.lede'],
    lead: 'charlemagne',
    anchor: { kind: 'fact', index: 1 },
    marks: [
      person(
        'charlemagne',
        'institutions',
        { year: 748, month: 4 },
        { year: 814, month: 1 },
      ),
      person(
        'harun-al-rashid',
        'institutions',
        { year: 766, month: 3 },
        { year: 809, month: 3 },
      ),
    ],
  },
  {
    id: 'vermeer-leeuwenhoek',
    year: '1676',
    name: m['landingCase.vermeer-leeuwenhoek.name'],
    lede: m['landingCase.vermeer-leeuwenhoek.lede'],
    lead: 'johannes-vermeer',
    anchor: { kind: 'fact', index: 1 },
    marks: [
      person(
        'johannes-vermeer',
        'arts',
        { year: 1632, month: 10 },
        { year: 1675, month: 12 },
      ),
      person(
        'antonie-van-leeuwenhoek',
        'science-technology',
        { year: 1632, month: 10 },
        { year: 1723, month: 8 },
      ),
    ],
  },
  {
    id: 'shelley-summer',
    year: '1816',
    name: m['landingCase.shelley-summer.name'],
    lede: m['landingCase.shelley-summer.lede'],
    lead: 'mary-shelley',
    anchor: { kind: 'moment', index: 2 },
    marks: [
      person(
        'mary-shelley',
        'humanities',
        { year: 1797, month: 8 },
        { year: 1851, month: 2 },
      ),
      milestone('year-without-a-summer', 'social-culture', { year: 1816 }),
    ],
  },
  {
    id: 'tolstoy-gandhi',
    year: '1909',
    name: m['landingCase.tolstoy-gandhi.name'],
    lede: m['landingCase.tolstoy-gandhi.lede'],
    lead: 'leo-tolstoy',
    anchor: { kind: 'moment', index: 4 },
    marks: [
      person(
        'leo-tolstoy',
        'humanities',
        { year: 1828, month: 9 },
        { year: 1910, month: 11 },
      ),
      person(
        'mahatma-gandhi',
        'public-figure',
        { year: 1869, month: 10 },
        { year: 1948, month: 1 },
      ),
    ],
  },
  {
    id: 'einstein-szilard',
    year: '1930',
    name: m['landingCase.einstein-szilard.name'],
    lede: m['landingCase.einstein-szilard.lede'],
    lead: 'albert-einstein',
    anchor: { kind: 'fact', index: 1 },
    marks: [
      person(
        'albert-einstein',
        'science-technology',
        { year: 1879, month: 3 },
        { year: 1955, month: 4 },
      ),
      person(
        'leo-szilard',
        'science-technology',
        { year: 1898, month: 2 },
        { year: 1964, month: 5 },
      ),
      milestone('first-household-refrigerator', 'science-innovation', {
        year: 1913,
      }),
    ],
  },
];
