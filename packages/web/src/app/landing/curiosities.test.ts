import {
  DETAIL_LEVEL_FAME_SCORE_FLOORS,
  type MarkDataset,
  meetsFameScoreFloor,
} from '@o-tempora/shared-types';
import { expect, test } from 'vitest';
import {
  COMPANION_CURIOSITIES,
  CURIOSITIES,
  type CuriosityMark,
  LEAD_CURIOSITY,
} from './curiosities';

interface DatasetEntry {
  slug: string;
  fameScore: number;
  lifespan?: { start: Month; end?: Month };
  period?: { start: Month; end?: Month };
  at?: Month;
}
type Month = { year: number; month?: number };

const enModules = import.meta.glob<MarkDataset>(
  '../../../../data-pipeline/dist/data/marks.{core,extended}.json',
  { eager: true, import: 'default' },
);
const dataset = new Map<string, DatasetEntry>(
  Object.values(enModules)
    .flatMap((tier) => [...tier.people, ...tier.conflicts, ...tier.milestones])
    .map((entry) => [entry.slug, entry]),
);

const markModules = import.meta.glob<MarkDataset>(
  '../../../../data-pipeline/dist/data/marks.*.json',
  { import: 'default' },
);

interface ShippedProfile {
  keyMoments: { text: string }[];
  connections: { slug: string }[];
  interestingFacts: { text: string }[];
}

const profiles = import.meta.glob<ShippedProfile>(
  '../../../../data-pipeline/dist/data/profiles/{en,ru}/*.json',
  { import: 'default' },
);

// Pin a distinctive phrase in both editions so a reordered passage fails here.
const EXPECTED_ANCHOR_TARGETS: Record<string, Record<'en' | 'ru', string>> = {
  'michelangelo-leonardo': { en: 'Battle of Cascina', ru: 'битвы при Кашине' },
  'caesar-calendar': { en: '445 days', ru: '445 дней' },
  'hagia-sophia-runes': { en: 'Halfdan', ru: 'Хальвдан' },
  'prague-defenestration': {
    en: 'Baron von Hohenfall',
    ru: 'барона Высокого Падения',
  },
  'hawking-time-travelers': {
    en: 'time travelers',
    ru: 'путешественников во времени',
  },
};

function publishedDates(mark: CuriosityMark): { start: Month; end?: Month } {
  const entry = dataset.get(mark.slug);
  if (!entry) throw new Error(`${mark.slug} is not in the published dataset`);
  const span = entry.lifespan ?? entry.period;
  if (span) return span;
  if (entry.at) return { start: entry.at };
  throw new Error(`${mark.slug} has no dates`);
}

test('ships five featured profiles (one lead overlap + four chronological companions) with unique ids', () => {
  expect(CURIOSITIES).toHaveLength(5);
  expect(LEAD_CURIOSITY.marks.length).toBeGreaterThanOrEqual(2);
  expect(COMPANION_CURIOSITIES).toHaveLength(4);
  const ids = CURIOSITIES.map((curiosity) => curiosity.id);
  expect(new Set(ids).size).toBe(ids.length);
  const companionYears = COMPANION_CURIOSITIES.map(
    (curiosity) => curiosity.marks[0].start.year,
  );
  expect(companionYears).toEqual([...companionYears].sort((a, b) => a - b));
});

test('every curiosity mark matches the published dataset to the month', () => {
  for (const curiosity of CURIOSITIES) {
    for (const mark of curiosity.marks) {
      const published = publishedDates(mark);
      expect(mark.start, `${mark.slug} start`).toEqual(published.start);
      expect(mark.end, `${mark.slug} end`).toEqual(published.end);
    }
  }
});

test('each lead is one of its curiosity’s marks', () => {
  for (const curiosity of CURIOSITIES) {
    expect(
      curiosity.marks.map((mark) => mark.slug),
      curiosity.id,
    ).toContain(curiosity.lead);
  }
});

test.each(['', '.ru'] as const)(
  'each lead is eligible at Deep Cut and listed in marks%s datasets',
  async (suffix) => {
    const loadCore =
      markModules[
        `../../../../data-pipeline/dist/data/marks.core${suffix}.json`
      ];
    const loadExtended =
      markModules[
        `../../../../data-pipeline/dist/data/marks.extended${suffix}.json`
      ];
    if (!loadCore || !loadExtended) {
      throw new Error(`Missing marks${suffix} datasets`);
    }
    const [core, extended] = await Promise.all([loadCore(), loadExtended()]);
    const combined = {
      people: [...core.people, ...extended.people],
      conflicts: [...core.conflicts, ...extended.conflicts],
      milestones: [...core.milestones, ...extended.milestones],
    };
    const lanes = ['people', 'conflicts', 'milestones'] as const;
    for (const { lead } of CURIOSITIES) {
      expect(
        lanes.some((lane) =>
          combined[lane].some(
            (entry) =>
              entry.slug === lead &&
              meetsFameScoreFloor(
                entry,
                lane,
                DETAIL_LEVEL_FAME_SCORE_FLOORS[lane][3],
              ),
          ),
        ),
        lead,
      ).toBe(true);
    }
  },
);

test.each(['en', 'ru'] as const)(
  '%s ships every mark and verifies each anchored passage (and companion connection when paired)',
  async (locale) => {
    for (const curiosity of CURIOSITIES) {
      const { kind, index } = curiosity.anchor;
      for (const mark of curiosity.marks) {
        const path = `../../../../data-pipeline/dist/data/profiles/${locale}/${mark.slug}.json`;
        const load = profiles[path];
        expect(load, path).toBeDefined();
        if (mark.slug !== curiosity.lead || !load) continue;
        const profile = await load();
        const passages =
          kind === 'moment' ? profile.keyMoments : profile.interestingFacts;
        expect(passages[index - 1]?.text, curiosity.id).toContain(
          EXPECTED_ANCHOR_TARGETS[curiosity.id]?.[locale],
        );
        if (curiosity.marks.length > 1) {
          expect(
            profile.connections.some((link) =>
              curiosity.marks.some(
                (m) => m.slug !== curiosity.lead && m.slug === link.slug,
              ),
            ),
            curiosity.id,
          ).toBe(true);
        }
      }
    }
  },
);
