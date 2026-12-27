import type { CSSProperties } from 'react';

/**
 * Minimal linear scale contract shared by YearAxis, ZebraLayer, and fixed-width
 * timeline cutouts. Satisfied by both `d3.ScaleLinear<number, number>` and
 * `createLinearScale` so Landing Page stays D3-free and SSR-safe.
 */
export interface TimelineLinearScale {
  (year: number): number;
  domain(): readonly number[];
  range(): readonly number[];
}

export function createLinearScale(
  domain: readonly [number, number],
  range: readonly [number, number],
): TimelineLinearScale {
  const [d0, d1] = domain;
  const [r0, r1] = range;
  const span = d1 - d0;
  const rangeSpan = r1 - r0;
  return Object.assign(
    (year: number) => (span === 0 ? r0 : r0 + ((year - d0) / span) * rangeSpan),
    {
      domain: () => [d0, d1] as readonly [number, number],
      range: () => [r0, r1] as readonly [number, number],
    },
  );
}

// Width of the margin strip at each lane's left edge that carries its caption;
// marks pass under it, and pinned labels keep clear of it.
export const LANE_CAPTION_GUTTER_PX = 18;

// Year Axis & ZebraLayer share one adaptive grid cadence so ticks, labels,
// alternating bands, and vertical seams stay legible from 30-year lifespans
// and the fixed Reference Scale all the way to multi-millennium Profiles.
export const DECADE_STEP_YEARS = 10;
export const QUARTER_CENTURY_STEP_YEARS = 25;
export const CENTURY_STEP_YEARS = 100;
export const YEAR_AXIS_LABEL_STEP_LADDER = [
  10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000,
] as const;
export const RULER_HEIGHT = 20;
export const RULER_LABEL_ROW_HEIGHT = 18;
export const AXIS_HEIGHT = RULER_HEIGHT + RULER_LABEL_ROW_HEIGHT;
export const DECADE_TICK_HEIGHT_PCT = 55;
export const CENTURY_TICK_HEIGHT_PCT = 100;
export const MIN_DECADE_LABEL_SPACING_PX = 40;
export const MIN_ZEBRA_BAND_PX = 50;

export interface TimelineGridCadence {
  readonly minorTickYears: number;
  readonly zebraBandYears: number;
  readonly majorSeamYears: number;
}

const COARSEST_GRID_TIER: TimelineGridCadence = {
  minorTickYears: 1000,
  zebraBandYears: 2500,
  majorSeamYears: 10000,
};

// Each tier keeps majorSeamYears an exact multiple of both zebraBandYears and
// minorTickYears, and its boundary (MIN_ZEBRA_BAND_PX / zebraBandYears) aligns
// with MIN_DECADE_LABEL_SPACING_PX so every axis label sits on a ruler tick.
const TIMELINE_GRID_TIERS: readonly TimelineGridCadence[] = [
  {
    minorTickYears: DECADE_STEP_YEARS,
    zebraBandYears: QUARTER_CENTURY_STEP_YEARS,
    majorSeamYears: CENTURY_STEP_YEARS,
  },
  { minorTickYears: 50, zebraBandYears: 100, majorSeamYears: 500 },
  { minorTickYears: 100, zebraBandYears: 250, majorSeamYears: 1000 },
  { minorTickYears: 500, zebraBandYears: 1000, majorSeamYears: 5000 },
  COARSEST_GRID_TIER,
];

export function selectTimelineGridCadence(
  pixelsPerYear: number,
): TimelineGridCadence {
  for (const tier of TIMELINE_GRID_TIERS) {
    if (pixelsPerYear * tier.zebraBandYears >= MIN_ZEBRA_BAND_PX) return tier;
  }
  return COARSEST_GRID_TIER;
}

export function selectYearAxisLabelStep(pixelsPerYear: number): number {
  for (const step of YEAR_AXIS_LABEL_STEP_LADDER) {
    if (pixelsPerYear * step >= MIN_DECADE_LABEL_SPACING_PX) return step;
  }
  return COARSEST_GRID_TIER.majorSeamYears;
}

// Shared SVG Mark geometry and row-layout constants across TimelineCanvas,
// ProfileTimeline, and CuriosityFigure.
export const PERIOD_LINE_HEIGHT = 6;
export const HIT_AREA_PADDING_PX = 4;
export const SELECTION_HALO_PX = 8;
export const SELECTED_LINE_HEIGHT_PX = 9;
export const SELECTED_POINT_RADIUS_PX = 7;
export const ROW_GAP = 8;
export const LANE_PADDING_Y = 12;
export const LABEL_TEXT_HEIGHT_PX = 13;
export const PERSON_LABEL_GAP = 2;
export const MILESTONES_MARKER_LABEL_GAP = 4;
export const PERSON_ROW_PITCH =
  LABEL_TEXT_HEIGHT_PX + PERSON_LABEL_GAP + PERIOD_LINE_HEIGHT + ROW_GAP;

interface ApproxDotSpec {
  readonly dx: number;
  readonly r: number;
  readonly opacity: number;
}

// "Clear 3-Dot" outward tapering calibration for approximate endpoints.
// Period dot dx is measured outward from the bar's cap edge (PERIOD_LINE_HEIGHT / 2).
export const APPROX_BAR_DOTS: readonly ApproxDotSpec[] = [
  { dx: 5.8, r: 2.6, opacity: 0.9 },
  { dx: 12.6, r: 2.1, opacity: 0.68 },
  { dx: 18.4, r: 1.6, opacity: 0.46 },
];

// Symmetrical horizontal tapering dots for approximate single-year point marks.
export const APPROX_POINT_DOTS: readonly ApproxDotSpec[] = [
  { dx: 9.0, r: 2.3, opacity: 0.9 },
  { dx: 14.8, r: 1.85, opacity: 0.68 },
  { dx: 19.8, r: 1.45, opacity: 0.46 },
];

// Round BCE tick years (format-year.ts: year ≡ 1 mod stepYears, e.g. -9/-19 for
// "10 BCE"/"20 BCE") sit on a different phase than CE ticks and the year-0
// boundary tick (≡ 0 mod stepYears); see docs/adr/0001-astronomical-year-numbering.md.
export function phaseOffsetYears(
  stepYears: number,
  anchorRemainder: number,
  originYear: number,
): number {
  const raw = (anchorRemainder - originYear) % stepYears;
  return ((raw % stepYears) + stepYears) % stepYears;
}

interface ZebraLayerMetrics {
  totalWidth: number;
  bceStyle: CSSProperties;
  ceStyle: CSSProperties;
}

/**
 * Computes BCE and CE band styles for the adaptive zebra striping and 1px
 * major-seam layer from any linear `xScale` domain (full history or
 * lifespan-fitted, BCE, CE, or crossing year 0).
 */
export function computeZebraStyles(
  xScale: TimelineLinearScale,
): ZebraLayerMetrics {
  const [domainStart = 0] = xScale.domain();
  const totalWidth = xScale.range()[1] ?? 0;
  const pixelsPerYear = xScale(1) - xScale(0);
  const { zebraBandYears, majorSeamYears } =
    selectTimelineGridCadence(pixelsPerYear);
  const boundaryX = Math.min(Math.max(xScale(0), 0), totalWidth);
  const bceOriginYear = domainStart;
  const ceOriginYear = Math.max(domainStart, 0);

  const zebraBandSizePx = `${pixelsPerYear * zebraBandYears}px`;
  const majorSeamSizePx = `${pixelsPerYear * majorSeamYears}px`;

  const bceStyle = {
    width: boundaryX,
    '--zebra-band-px': zebraBandSizePx,
    '--zebra-offset-px': `${pixelsPerYear * phaseOffsetYears(zebraBandYears, 1, bceOriginYear)}px`,
    '--century-seam-px': majorSeamSizePx,
    '--century-seam-offset-px': `${pixelsPerYear * phaseOffsetYears(majorSeamYears, 1, bceOriginYear)}px`,
  } as CSSProperties;

  const ceStyle = {
    width: totalWidth - boundaryX,
    '--zebra-band-px': zebraBandSizePx,
    '--zebra-offset-px': `${pixelsPerYear * phaseOffsetYears(zebraBandYears, 0, ceOriginYear)}px`,
    '--century-seam-px': majorSeamSizePx,
    '--century-seam-offset-px': `${pixelsPerYear * phaseOffsetYears(majorSeamYears, 0, ceOriginYear)}px`,
  } as CSSProperties;

  return { totalWidth, bceStyle, ceStyle };
}
