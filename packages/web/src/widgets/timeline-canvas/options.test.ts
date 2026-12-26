import { expect, test } from 'vitest';
import {
  CENTURY_STEP_YEARS,
  CONFLICT_COLOR,
  DECADE_STEP_YEARS,
  DOMAIN_COLORS,
  MILESTONE_CATEGORY_GROUP_COLORS,
  PAN_MIN_YEAR,
  phaseOffsetYears,
} from '../../shared/config';
import { today } from '../../shared/lib/date';
import {
  MILESTONE_CATEGORY_GROUPS,
  OCCUPATION_DOMAINS,
  REFERENCE_SCALE_PIXELS_PER_YEAR,
} from '../../shared/types';
import {
  buildXScale,
  inertiaStep,
  keyPanStepPx,
  REFERENCE_PIXELS_PER_YEAR,
  releaseVelocityPxPerMs,
  wheelDeltaPx,
} from './options';

test('buildXScale domains from PAN_MIN_YEAR to a live today() read', () => {
  const { scale } = buildXScale(5);
  const [minYear, maxYear] = scale.domain();
  expect(minYear).toBe(PAN_MIN_YEAR);
  expect(maxYear).toBe(today());
});

test('buildXScale sizes totalWidth as totalYears * pixelsPerYear', () => {
  const pixelsPerYear = 5;
  const { scale, totalWidth } = buildXScale(pixelsPerYear);
  const totalYears = today() - PAN_MIN_YEAR;
  expect(totalWidth).toBe(totalYears * pixelsPerYear);
  expect(scale.range()).toEqual([0, totalWidth]);
});

test('REFERENCE_PIXELS_PER_YEAR matches shared-types REFERENCE_SCALE_PIXELS_PER_YEAR', () => {
  expect(REFERENCE_PIXELS_PER_YEAR).toBe(REFERENCE_SCALE_PIXELS_PER_YEAR);
});

function trueMod(n: number, m: number): number {
  return ((n % m) + m) % m;
}

test("phaseOffsetYears aligns the CE ruler's own local origin (year 0) + offset to a plain multiple of the step", () => {
  expect(
    trueMod(0 + phaseOffsetYears(DECADE_STEP_YEARS, 0, 0), DECADE_STEP_YEARS),
  ).toBe(0);
  expect(
    trueMod(0 + phaseOffsetYears(CENTURY_STEP_YEARS, 0, 0), CENTURY_STEP_YEARS),
  ).toBe(0);
});

test('phaseOffsetYears aligns MIN_YEAR + offset to the round-historical BCE phase (year ≡ 1 mod step)', () => {
  expect(
    trueMod(
      PAN_MIN_YEAR + phaseOffsetYears(DECADE_STEP_YEARS, 1, PAN_MIN_YEAR),
      DECADE_STEP_YEARS,
    ),
  ).toBe(1);
  expect(
    trueMod(
      PAN_MIN_YEAR + phaseOffsetYears(CENTURY_STEP_YEARS, 1, PAN_MIN_YEAR),
      CENTURY_STEP_YEARS,
    ),
  ).toBe(1);
});

test('DOMAIN_COLORS has one entry per OccupationDomain, no duplicate hex values', () => {
  const values = OCCUPATION_DOMAINS.map((domain) => DOMAIN_COLORS[domain]);
  expect(values).toHaveLength(OCCUPATION_DOMAINS.length);
  expect(values.every(Boolean)).toBe(true);
  expect(new Set(values).size).toBe(values.length);
});

test('CONFLICT_COLOR is a single flat color, distinct from both MILESTONE_CATEGORY_GROUP_COLORS hues', () => {
  const milestoneValues = MILESTONE_CATEGORY_GROUPS.map(
    (group) => MILESTONE_CATEGORY_GROUP_COLORS[group],
  );
  expect(CONFLICT_COLOR).toBeTruthy();
  expect(milestoneValues).toHaveLength(2);
  expect(new Set(milestoneValues).size).toBe(2);
  expect(milestoneValues).not.toContain(CONFLICT_COLOR);
});

test('wheelDeltaPx normalises line and page deltas to pixels', () => {
  expect(wheelDeltaPx(3, 0, 800)).toBe(3);
  expect(wheelDeltaPx(3, 1, 800)).toBe(48);
  expect(wheelDeltaPx(1, 2, 800)).toBe(800);
});

test('keyPanStepPx is a tenth of the viewport, or half with Shift', () => {
  expect(keyPanStepPx(1000, false)).toBe(100);
  expect(keyPanStepPx(1000, true)).toBe(500);
});

test('releaseVelocityPxPerMs reads only the last 100ms of movement', () => {
  const samples = [
    { timeMs: 0, x: 0 },
    { timeMs: 450, x: 100 },
    { timeMs: 500, x: 150 },
  ];
  expect(releaseVelocityPxPerMs(samples, 510)).toBeCloseTo(1);
});

test('releaseVelocityPxPerMs is zero after a pause before release, and for a single sample', () => {
  expect(
    releaseVelocityPxPerMs(
      [
        { timeMs: 0, x: 0 },
        { timeMs: 50, x: 100 },
      ],
      400,
    ),
  ).toBe(0);
  expect(releaseVelocityPxPerMs([{ timeMs: 0, x: 0 }], 10)).toBe(0);
});

test('inertiaStep decays the velocity and travels the same total distance however the time is split', () => {
  const whole = inertiaStep(2, 200);
  const first = inertiaStep(2, 80);
  const second = inertiaStep(first.velocityPxPerMs, 120);
  expect(whole.velocityPxPerMs).toBeLessThan(2);
  expect(second.velocityPxPerMs).toBeCloseTo(whole.velocityPxPerMs);
  expect(first.distancePx + second.distancePx).toBeCloseTo(whole.distancePx);
});
