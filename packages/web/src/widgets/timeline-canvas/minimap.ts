import {
  type CenturyBoundary,
  centuryBoundariesInRange,
  formatYear,
} from '../../shared/lib/date';
import type { Conflict, Milestone, Person } from '../../shared/types';
import {
  conflictPixelInterval,
  mapConflicts,
  mapMilestones,
  mapPeople,
  milestonePixelInterval,
  personPixelInterval,
} from './map-to-items';
import { buildXScale, MIN_YEAR, REFERENCE_PIXELS_PER_YEAR } from './options';

// Resolution of the bucketed Row Depth series: enough buckets to trace shape
// across ~4,800 years without a per-year sample.
export const MINIMAP_BUCKET_COUNT = 300;

export interface DensityProfile {
  years: number[];
  peopleDepth: number[];
  eventsDepth: number[];
}

interface DepthInterval {
  id: string;
  startYear: number;
  endYear: number;
}

// Row Depth at a bucket is 1 + the highest row index of any item overlapping
// it, the number of stacked rows needed to render that span without collision,
// not a count of items. `rowOf` must be the live lanes' per-item row
// assignment (see computeDensityProfile) so the depth matches the canvas.
function bucketDepths(
  intervals: DepthInterval[],
  rowOf: Map<string, number>,
  refTotalWidth: number,
  bucketCount: number,
): number[] {
  const depths = new Array<number>(bucketCount).fill(0);
  if (refTotalWidth <= 0) return depths;
  const bucketWidthPx = refTotalWidth / bucketCount;
  for (const interval of intervals) {
    if (interval.endYear < 0 || interval.startYear > refTotalWidth) continue;
    const row = rowOf.get(interval.id) ?? 0;
    const startBucket = Math.min(
      bucketCount - 1,
      Math.max(0, Math.floor(interval.startYear / bucketWidthPx)),
    );
    const endBucket = Math.min(
      bucketCount - 1,
      Math.max(0, Math.floor(interval.endYear / bucketWidthPx)),
    );
    for (let bucket = startBucket; bucket <= endBucket; bucket += 1) {
      depths[bucket] = Math.max(depths[bucket] ?? 0, row + 1);
    }
  }
  return depths;
}

/**
 * Row Depth across the full pannable domain (People, and the merged
 * Conflicts+Milestones lane), computed once at a fixed Reference Scale
 * rather than the caller's live zoom (web/docs/adr/0004). `personRowFor`/
 * `eventsRowFor` must be the live lanes' resolvers (map-to-items.ts's
 * computeRowAssignment), fed this profile's own ids; a fresh assignRows pass
 * on the filtered subset would disagree with the canvas whenever a filter
 * narrows the dataset (web/docs/adr/0007's addendum).
 */
export function computeDensityProfile(
  people: Person[],
  conflicts: Conflict[],
  milestones: Milestone[],
  referencePixelsPerYear: number,
  personRowFor: (ids: string[]) => Map<string, number>,
  eventsRowFor: (ids: string[]) => Map<string, number>,
  bucketCount: number = MINIMAP_BUCKET_COUNT,
): DensityProfile {
  const { scale: refScale, totalWidth: refTotalWidth } = buildXScale(
    referencePixelsPerYear,
  );

  const peopleItems = mapPeople(people);
  const peopleIntervals: DepthInterval[] = peopleItems.map((item) => {
    const { start, end } = personPixelInterval(item, refScale);
    return { id: item.id, startYear: start, endYear: end };
  });
  const peopleRowOf = personRowFor(peopleItems.map((item) => item.id));

  const conflictItems = mapConflicts(conflicts);
  const milestoneItems = mapMilestones(milestones);
  const eventIntervals: DepthInterval[] = [
    ...conflictItems.map((item) => {
      const { start, end } = conflictPixelInterval(item, refScale);
      return { id: item.id, startYear: start, endYear: end };
    }),
    ...milestoneItems.map((item) => {
      const { start, end } = milestonePixelInterval(item, refScale);
      return { id: item.id, startYear: start, endYear: end };
    }),
  ];
  const eventsRowOf = eventsRowFor([
    ...conflictItems.map((item) => item.id),
    ...milestoneItems.map((item) => item.id),
  ]);

  const years = Array.from({ length: bucketCount }, (_, bucket) =>
    refScale.invert(((bucket + 0.5) / bucketCount) * refTotalWidth),
  );

  return {
    years,
    peopleDepth: bucketDepths(
      peopleIntervals,
      peopleRowOf,
      refTotalWidth,
      bucketCount,
    ),
    eventsDepth: bucketDepths(
      eventIntervals,
      eventsRowOf,
      refTotalWidth,
      bucketCount,
    ),
  };
}

/**
 * Century boundaries whose start falls within [minYear, maxYear]. Unlike
 * centuryBoundariesInRange, which includes the century containing minYear
 * even when its start precedes minYear (a tick off the left edge, at
 * negative x). Powers the Minimap's century-tick strip.
 */
export function centuryTicksInRange(
  minYear: number,
  maxYear: number,
): CenturyBoundary[] {
  return centuryBoundariesInRange(minYear, maxYear).filter(
    (boundary) => boundary.startYear >= minYear,
  );
}

// Depth is log1p-scaled so low-density eras stay visible: linear would render
// depth 2 next to depth 30 at ~7% height; log1p gives ~20% vs. 100%.
export function logScaleHeightPx(
  depth: number,
  maxDepth: number,
  maxHeightPx: number,
): number {
  if (maxDepth <= 0 || depth <= 0) return 0;
  return (Math.log1p(depth) / Math.log1p(maxDepth)) * maxHeightPx;
}

// Character-aware width estimation for the century strip's 10px labels so
// localized BCE strings ("800 до н. э.") aren't over-inflated by narrow spaces
// and periods while staying conservative enough to prevent overlap.
const CENTURY_LABEL_CHAR_WIDTH_PX = 6.5;
const CENTURY_LABEL_GAP_PX = 8;
const CENTURY_LABEL_EDGE_INSET_PX = 2;

const CENTURY_LABEL_STEPS_YEARS = [100, 200, 300, 400, 500, 600, 1000] as const;

function estimateCenturyLabelTextWidthPx(label: string): number {
  let width = 0;
  for (const ch of label) {
    width +=
      ch === ' ' || ch === '.'
        ? CENTURY_LABEL_CHAR_WIDTH_PX * 0.5
        : CENTURY_LABEL_CHAR_WIDTH_PX;
  }
  return width;
}

export type CenturyStripLabelAlign = 'start' | 'center' | 'end';

export interface CenturyStripTick {
  startYear: number;
  label: string;
  leftPercent: number;
  showLabel: boolean;
  labelAlign: CenturyStripLabelAlign;
}

function matchesCenturyStep(startYear: number, stepYears: number): boolean {
  if (startYear === 1) return true;
  if (startYear <= 0) return (1 - startYear) % stepYears === 0;
  return startYear % stepYears === 0;
}

function labelSpanForTick(
  xPx: number,
  widthPx: number,
  trackWidthPx: number,
): { align: CenturyStripLabelAlign; left: number; right: number } {
  const halfW = widthPx / 2;
  if (xPx - halfW < CENTURY_LABEL_EDGE_INSET_PX) {
    const left = xPx + CENTURY_LABEL_EDGE_INSET_PX;
    return { align: 'start', left, right: left + widthPx };
  }
  if (xPx + halfW > trackWidthPx - CENTURY_LABEL_EDGE_INSET_PX) {
    return { align: 'end', left: xPx - widthPx, right: xPx };
  }
  return { align: 'center', left: xPx - halfW, right: xPx + halfW };
}

// Ticks at every century boundary across the pannable range, on the same
// REFERENCE_PIXELS_PER_YEAR scale as the Minimap's ridge so they line up with
// it. Labels pick a single uniform step interval from CENTURY_LABEL_STEPS_YEARS
// that fits `trackWidthPx` without overlap, and edge-align near [0, trackWidthPx]
// so edge labels ("800 BCE", "2000") never clip past the strip bounds.
export function centuryStripTicks(trackWidthPx: number): CenturyStripTick[] {
  const { scale: refScale, totalWidth: refTotalWidthPx } = buildXScale(
    REFERENCE_PIXELS_PER_YEAR,
  );
  if (refTotalWidthPx <= 0) return [];
  const [, domainMaxYear] = refScale.domain();
  const rawTicks = centuryTicksInRange(MIN_YEAR, domainMaxYear ?? MIN_YEAR).map(
    (boundary) => {
      const label = formatYear(boundary.startYear);
      const leftPercent =
        (refScale(boundary.startYear) / refTotalWidthPx) * 100;
      const xPx = (leftPercent / 100) * trackWidthPx;
      const widthPx = estimateCenturyLabelTextWidthPx(label);
      return {
        startYear: boundary.startYear,
        label,
        leftPercent,
        xPx,
        widthPx,
      };
    },
  );

  if (trackWidthPx <= 0) {
    return rawTicks.map(({ startYear, label, leftPercent }) => ({
      startYear,
      label,
      leftPercent,
      showLabel: matchesCenturyStep(startYear, 1000),
      labelAlign: 'center' as const,
    }));
  }

  for (const step of CENTURY_LABEL_STEPS_YEARS) {
    let fits = true;
    let lastRight = -Infinity;
    const aligns = new Map<number, CenturyStripLabelAlign>();
    for (const tick of rawTicks) {
      if (!matchesCenturyStep(tick.startYear, step)) continue;
      const span = labelSpanForTick(tick.xPx, tick.widthPx, trackWidthPx);
      if (
        span.left < 0 ||
        span.right > trackWidthPx ||
        span.left < lastRight + CENTURY_LABEL_GAP_PX
      ) {
        fits = false;
        break;
      }
      lastRight = span.right;
      aligns.set(tick.startYear, span.align);
    }
    if (fits) {
      return rawTicks.map(({ startYear, label, leftPercent }) => {
        const align = aligns.get(startYear);
        return {
          startYear,
          label,
          leftPercent,
          showLabel: align !== undefined,
          labelAlign: align ?? 'center',
        };
      });
    }
  }

  // Fallback for ultra-narrow tracks: keep non-overlapping coarsest-step labels.
  let lastRight = -Infinity;
  return rawTicks.map(({ startYear, label, leftPercent, xPx, widthPx }) => {
    if (!matchesCenturyStep(startYear, 1000)) {
      return {
        startYear,
        label,
        leftPercent,
        showLabel: false,
        labelAlign: 'center' as const,
      };
    }
    const span = labelSpanForTick(xPx, widthPx, trackWidthPx);
    const showLabel =
      span.left >= 0 &&
      span.right <= trackWidthPx &&
      span.left >= lastRight + CENTURY_LABEL_GAP_PX;
    if (showLabel) lastRight = span.right;
    return {
      startYear,
      label,
      leftPercent,
      showLabel,
      labelAlign: span.align,
    };
  });
}
