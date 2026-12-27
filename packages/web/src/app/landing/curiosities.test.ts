/// <reference types="node" />
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { BUILT_DATA_DIR } from '@o-tempora/data-pipeline/data-dir';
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

function readJson<T>(filePath: string): T {
  return JSON.parse(readFileSync(filePath, 'utf8')) as T;
}

const enTiers = (['core', 'extended'] as const).map((tier) =>
  readJson<MarkDataset>(resolve(BUILT_DATA_DIR, `marks.${tier}.json`)),
);
const dataset = new Map<string, DatasetEntry>(
  enTiers
    .flatMap((tier) => [...tier.people, ...tier.conflicts, ...tier.milestones])
    .map((entry) => [entry.slug, entry]),
);

interface ShippedProfile {
  keyMoments: { text: string }[];
  connections: { slug: string }[];
  interestingFacts: { text: string }[];
}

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
  (suffix) => {
    const core = readJson<MarkDataset>(
      resolve(BUILT_DATA_DIR, `marks.core${suffix}.json`),
    );
    const extended = readJson<MarkDataset>(
      resolve(BUILT_DATA_DIR, `marks.extended${suffix}.json`),
    );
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
  (locale) => {
    for (const curiosity of CURIOSITIES) {
      const { kind, index } = curiosity.anchor;
      for (const mark of curiosity.marks) {
        const profilePath = resolve(
          BUILT_DATA_DIR,
          'profiles',
          locale,
          `${mark.slug}.json`,
        );
        expect(existsSync(profilePath), profilePath).toBe(true);
        if (mark.slug !== curiosity.lead) continue;
        const profile = readJson<ShippedProfile>(profilePath);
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
