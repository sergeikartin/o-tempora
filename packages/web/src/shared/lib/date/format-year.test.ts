import { afterEach, expect, test } from 'vitest';
import { overwriteGetLocale } from '../../paraglide/runtime.js';
import {
  centuryBoundariesInRange,
  formatCenturyRange,
  formatKeyMomentDate,
  formatYear,
  formatYearMonth,
  formatYearMonthRange,
  formatYearMonthShort,
  formatYearRange,
  isBceYear,
  isRoundTickYear,
  roundTickYearsInRange,
} from './format-year';

test('isBceYear treats year 0 (1 BCE, astronomical numbering) as BCE', () => {
  expect(isBceYear(0)).toBe(true);
});

test('isBceYear treats year 1 (1 CE) as not BCE', () => {
  expect(isBceYear(1)).toBe(false);
});

test('isBceYear is true for negative years', () => {
  expect(isBceYear(-489)).toBe(true);
});

test('isBceYear is true for positive years', () => {
  expect(isBceYear(1950)).toBe(false);
});

test('formatYear renders year 0 as "1 BCE"', () => {
  expect(formatYear(0)).toBe('1 BCE');
});

test('formatYear renders year 1 as plain "1"', () => {
  expect(formatYear(1)).toBe('1');
});

test('formatYear renders a negative year as N BCE, offset by one from the astronomical year', () => {
  // Battle of Marathon: astronomical year -489 is the historical 490 BCE.
  expect(formatYear(-489)).toBe('490 BCE');
});

test('formatYear renders a positive year as plain N', () => {
  expect(formatYear(1950)).toBe('1950');
});

test('centuryBoundariesInRange labels a CE range with decade-style "N00s" names', () => {
  const boundaries = centuryBoundariesInRange(1850, 1920);
  expect(boundaries.map((b) => b.label)).toEqual(['1800s', '1900s']);
});

test('centuryBoundariesInRange labels a BCE range with ordinal century names', () => {
  const boundaries = centuryBoundariesInRange(-250, -50);
  expect(boundaries.map((b) => b.label)).toEqual([
    '3rd century BCE',
    '2nd century BCE',
    '1st century BCE',
  ]);
});

test('centuryBoundariesInRange spans the BCE/CE boundary correctly', () => {
  const boundaries = centuryBoundariesInRange(-50, 50);
  expect(boundaries.map((b) => b.label)).toEqual([
    '1st century BCE',
    '1st century CE',
  ]);
});

test('centuryBoundariesInRange gives each boundary a contiguous, non-overlapping year span', () => {
  const boundaries = centuryBoundariesInRange(-250, 250);
  for (let i = 1; i < boundaries.length; i++) {
    expect(boundaries[i]?.startYear).toBe(
      (boundaries[i - 1]?.endYear ?? 0) + 1,
    );
  }
});

test('centuryBoundariesInRange uses ordinal suffixes correctly past the teens (11th-13th stay "th")', () => {
  const boundaries = centuryBoundariesInRange(-1290, -1210);
  expect(boundaries.map((b) => b.label)).toEqual(['13th century BCE']);
});

test('formatYearMonth falls back to formatYear alone when month is absent', () => {
  expect(formatYearMonth({ year: 1950 })).toBe('1950');
  expect(formatYearMonth({ year: -489 })).toBe('490 BCE');
});

test('formatYearMonth prefixes the month name for a CE year', () => {
  expect(formatYearMonth({ year: 1815, month: 6 })).toBe('June 1815');
});

test('formatYearMonth prefixes the month name for a BCE year, using the same BCE-styled year as formatYear', () => {
  expect(formatYearMonth({ year: -489, month: 9 })).toBe('September 490 BCE');
});

test('formatYearMonth handles both January (month 1) and December (month 12) correctly', () => {
  expect(formatYearMonth({ year: 2000, month: 1 })).toBe('January 2000');
  expect(formatYearMonth({ year: 2000, month: 12 })).toBe('December 2000');
});

test('isRoundTickYear treats year 0 (1 BCE, the era boundary) as always round', () => {
  expect(isRoundTickYear(0, 10)).toBe(true);
  expect(isRoundTickYear(0, 100)).toBe(true);
});

test('isRoundTickYear is true for a CE year that is a plain multiple of the step', () => {
  expect(isRoundTickYear(100, 100)).toBe(true);
  expect(isRoundTickYear(110, 10)).toBe(true);
});

test('isRoundTickYear is false for an astronomical-round BCE year that renders as a non-round BCE label', () => {
  // Astronomical year -100 renders "101 BCE" (formatYear), not round.
  expect(isRoundTickYear(-100, 100)).toBe(false);
});

test('isRoundTickYear is true for the astronomical year that renders as a round BCE label', () => {
  // Astronomical year -99 renders "100 BCE".
  expect(isRoundTickYear(-99, 100)).toBe(true);
  expect(formatYear(-99)).toBe('100 BCE');
});

test('roundTickYearsInRange produces round-historical century ticks, boundary tick at "1 BCE"', () => {
  const years = roundTickYearsInRange(-350, 250, 100);
  expect(years.map(formatYear)).toEqual([
    '300 BCE',
    '200 BCE',
    '100 BCE',
    '1 BCE',
    '100',
    '200',
  ]);
});

test('roundTickYearsInRange produces round-historical decade ticks, boundary tick at "1 BCE"', () => {
  const years = roundTickYearsInRange(-25, 25, 10);
  expect(years.map(formatYear)).toEqual([
    '20 BCE',
    '10 BCE',
    '1 BCE',
    '10',
    '20',
  ]);
});

test('roundTickYearsInRange leaves only the last BCE segment (touching the boundary) one tick narrower than every other segment', () => {
  const years = roundTickYearsInRange(-25, 25, 10);
  // 20 BCE -> 10 BCE -> 1 BCE -> 10 -> 20
  const gaps = years.slice(1).map((year, i) => year - (years[i] ?? 0));
  expect(gaps).toEqual([10, 9, 10, 10]); // the 10 BCE -> 1 BCE gap is the odd one out
});

test('formatYearRange joins two CE years with an en dash', () => {
  expect(formatYearRange(1750, 1850)).toBe('1750 – 1850');
});

test('formatYearRange states the era once when both ends are BCE', () => {
  expect(formatYearRange(-299, -199)).toBe('300 – 200 BCE');
});

test('formatYearRange keeps both labels when the range crosses the era boundary', () => {
  expect(formatYearRange(-49, 51)).toBe('50 BCE – 51');
});

test('formatYearMonthShort abbreviates the month and keeps the year-only fallback', () => {
  expect(formatYearMonthShort({ year: 1955, month: 2 })).toBe('Feb 1955');
  expect(formatYearMonthShort({ year: 1955 })).toBe('1955');
});

test('formatYearMonthRange states the year once when both ends share it', () => {
  expect(
    formatYearMonthRange({ year: 1955, month: 2 }, { year: 1955, month: 4 }),
  ).toBe('Feb – Apr 1955');
});

test('formatYearMonthRange spells out both years when they differ', () => {
  expect(
    formatYearMonthRange({ year: 1955, month: 2 }, { year: 1956, month: 4 }),
  ).toBe('Feb 1955 – Apr 1956');
  expect(formatYearMonthRange({ year: 1914, month: 7 }, { year: 1918 })).toBe(
    'Jul 1914 – 1918',
  );
});

test('formatYearMonthRange collapses equal ends to one date and year-only ends to a year range', () => {
  expect(
    formatYearMonthRange({ year: 1955, month: 3 }, { year: 1955, month: 3 }),
  ).toBe('Mar 1955');
  expect(formatYearMonthRange({ year: 1914 }, { year: 1918 })).toBe(
    '1914 – 1918',
  );
  expect(formatYearMonthRange({ year: -300 }, { year: -200 })).toBe(
    '301 – 201 BCE',
  );
});

test('formats circa independently on the two sides of a BCE range', () => {
  expect(formatYearRange(-99, -49, undefined, true)).toBe('100 – ~50 BCE');
  expect(formatYearMonth({ year: 0, approximate: true })).toBe('~1 BCE');
});

test('formatKeyMomentDate normalizes English and Russian circa prefixes to ~', () => {
  expect(formatKeyMomentDate('c. 1420–1450')).toBe('~1420–1450');
  expect(formatKeyMomentDate('c. 1530s')).toBe('~1530s');
  expect(formatKeyMomentDate('From c. AD 60')).toBe('From ~AD 60');
  expect(formatKeyMomentDate('1494–c. 1498')).toBe('1494–~1498');
  expect(formatKeyMomentDate('ca. 1450')).toBe('~1450');
  expect(formatKeyMomentDate('circa 3000 BC')).toBe('~3000 BC');
  expect(formatKeyMomentDate('ок. 400 г. до н. э.')).toBe('~400 г. до н. э.');
  expect(formatKeyMomentDate('Ок. 1320–1321')).toBe('~1320–1321');
  expect(formatKeyMomentDate('1494–ок. 1498')).toBe('1494–~1498');
  expect(formatKeyMomentDate('Около 1653 года')).toBe('~1653 г.');
  expect(formatKeyMomentDate('Около 700 года до н. э.')).toBe(
    '~700 г. до н. э.',
  );
  expect(formatKeyMomentDate('Dec. 1945')).toBe('Dec. 1945');
  expect(formatKeyMomentDate('~1450')).toBe('~1450');
});

afterEach(() => {
  overwriteGetLocale(() => 'en');
});

test('formatCenturyRange formats single centuries, same-era spans, and cross-era spans in EN & RU', () => {
  expect(formatCenturyRange(1710, 1790)).toBe('18th century');
  expect(formatCenturyRange(1740, 1860)).toBe('18th – 19th century');
  expect(formatCenturyRange(-490, -410)).toBe('5th century BCE');
  expect(formatCenturyRange(-490, -350)).toBe('5th – 4th century BCE');
  expect(formatCenturyRange(-60, 60)).toBe('1st century BCE – 1st century CE');
  // Focuses on the central band rather than the whole range
  expect(formatCenturyRange(1798, 1902)).toBe('19th century');
  expect(formatCenturyRange(1480, 1630)).toBe('16th century');
  expect(formatCenturyRange(1495, 1645)).toBe('16th century');
  expect(formatCenturyRange(1510, 1660)).toBe('16th – 17th century');
  expect(formatCenturyRange(1525, 1675)).toBe('16th – 17th century');
  // Wide viewports still resolve to the central century rather than 3+ centuries
  expect(formatCenturyRange(1400, 1700)).toBe('16th century');
  // Narrow mobile viewports still switch when a boundary sits near center
  expect(formatCenturyRange(1576, 1623)).toBe('16th – 17th century');
  expect(formatCenturyRange(1560, 1607)).toBe('16th century');

  overwriteGetLocale(() => 'ru');
  expect(formatCenturyRange(1710, 1790)).toBe('XVIII век');
  expect(formatCenturyRange(1740, 1860)).toBe('XVIII – XIX века');
  expect(formatCenturyRange(1480, 1630)).toBe('XVI век');
  expect(formatCenturyRange(-490, -410)).toBe('V век до н. э.');
  expect(formatCenturyRange(-490, -350)).toBe('V – IV века до н. э.');
  expect(formatCenturyRange(-60, 60)).toBe('I век до н. э. – I век н. э.');
});
