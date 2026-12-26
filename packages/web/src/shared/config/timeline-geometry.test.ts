import { expect, test } from 'vitest';
import {
  computeZebraStyles,
  createLinearScale,
  MIN_ZEBRA_BAND_PX,
  selectTimelineGridCadence,
  selectYearAxisLabelStep,
} from './timeline-geometry';

test('selectTimelineGridCadence preserves 10/25/100 at Reference Scale and lifespan scales', () => {
  expect(selectTimelineGridCadence(1000 / 120)).toEqual({
    minorTickYears: 10,
    zebraBandYears: 25,
    majorSeamYears: 100,
  });
  expect(selectTimelineGridCadence(2.0)).toEqual({
    minorTickYears: 10,
    zebraBandYears: 25,
    majorSeamYears: 100,
  });
});

test('selectTimelineGridCadence drops quarter-century striping on multi-century and multi-millennium scales', () => {
  // ~1000-year span on desktop (~1 px/yr): century zebra bands, 500y seams
  expect(selectTimelineGridCadence(1.0)).toEqual({
    minorTickYears: 50,
    zebraBandYears: 100,
    majorSeamYears: 500,
  });

  // Mahabharata-scale (~3000y on 1100px desktop, ~0.37 px/yr): 250y bands, 1000y seams
  expect(selectTimelineGridCadence(0.37)).toEqual({
    minorTickYears: 100,
    zebraBandYears: 250,
    majorSeamYears: 1000,
  });

  // Mahabharata-scale on mobile (~0.12 px/yr) & Smallpox on desktop (~0.07 px/yr): 1000y bands, 5000y seams
  expect(selectTimelineGridCadence(0.12)).toEqual({
    minorTickYears: 500,
    zebraBandYears: 1000,
    majorSeamYears: 5000,
  });
  expect(selectTimelineGridCadence(0.07)).toEqual({
    minorTickYears: 500,
    zebraBandYears: 1000,
    majorSeamYears: 5000,
  });

  // Smallpox-scale on mobile (~0.024 px/yr): coarsest tier (2500y bands, 10000y seams)
  expect(selectTimelineGridCadence(0.024)).toEqual({
    minorTickYears: 1000,
    zebraBandYears: 2500,
    majorSeamYears: 10000,
  });
});

test('grid cadence and label step stay aligned across scales (labels sit on minor ticks, seams sit on band edges)', () => {
  const sampleScales = [
    15, 8.333, 4.0, 2.5, 2.0, 1.99, 1.2, 0.8, 0.5, 0.49, 0.37, 0.2, 0.19, 0.12,
    0.07, 0.05, 0.049, 0.024, 0.01,
  ];
  for (const pxPerYear of sampleScales) {
    const cadence = selectTimelineGridCadence(pxPerYear);
    const labelStep = selectYearAxisLabelStep(pxPerYear);
    expect(cadence.majorSeamYears % cadence.zebraBandYears).toBe(0);
    expect(cadence.majorSeamYears % cadence.minorTickYears).toBe(0);
    expect(labelStep % cadence.minorTickYears).toBe(0);
    expect(cadence.majorSeamYears % labelStep).toBe(0);
    if (pxPerYear >= 0.02) {
      expect(pxPerYear * cadence.zebraBandYears).toBeGreaterThanOrEqual(
        MIN_ZEBRA_BAND_PX,
      );
    }
  }
});

test('computeZebraStyles adapts band and seam pixel widths on multi-millennium Profile scales', () => {
  // Mahabharata-like domain [-730, 2250] over 1100px (~0.369 px/yr)
  const scale = createLinearScale([-730, 2250], [0, 1100]);
  const pxPerYear = scale(1) - scale(0);
  const { bceStyle, ceStyle } = computeZebraStyles(scale);

  const bceVars = bceStyle as Record<string, string>;
  const ceVars = ceStyle as Record<string, string>;
  expect(parseFloat(bceVars['--zebra-band-px'] ?? '0')).toBeCloseTo(
    250 * pxPerYear,
    4,
  );
  expect(parseFloat(ceVars['--century-seam-px'] ?? '0')).toBeCloseTo(
    1000 * pxPerYear,
    4,
  );
  expect(bceVars['--zebra-offset-px']).not.toBe(ceVars['--zebra-offset-px']);
});
