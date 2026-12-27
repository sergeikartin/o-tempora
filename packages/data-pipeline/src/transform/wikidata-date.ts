// Wikidata’s signed ISO dateTime years already use astronomical numbering.

export function parseIsoYear(iso: string): number | undefined {
  const match = /^(-?\d+)-\d{2}-\d{2}/.exec(iso);
  if (!match || match[1] === undefined) return undefined;
  return Number(match[1]);
}

export function parseIsoMonth(iso: string): number | undefined {
  const match = /^-?\d+-(\d{2})-\d{2}/.exec(iso);
  if (!match || match[1] === undefined) return undefined;
  return Number(match[1]);
}

// Wikidata's own precision codes (https://www.wikidata.org/wiki/Help:Dates):
// 11 = day, 10 = month, 9 = year, 8 = decade, 7 = century, 6 = millennium.
// A "01" month/day in the ISO value below MONTH_OR_FINER_PRECISION is
// Wikidata's placeholder for "unknown", not a real date component.
export const MONTH_OR_FINER_PRECISION = 10;
export const YEAR_OR_FINER_PRECISION = 9;

export function isApproximatePrecision(
  precisionValue: string | undefined,
): boolean {
  if (precisionValue === undefined) return false;
  const precision = Number(precisionValue);
  return Number.isFinite(precision) && precision < YEAR_OR_FINER_PRECISION;
}

export function parseMonthIfKnown(
  iso: string,
  precisionValue: string | undefined,
): number | undefined {
  if (precisionValue === undefined) return undefined;
  if (Number(precisionValue) < MONTH_OR_FINER_PRECISION) return undefined;
  return parseIsoMonth(iso);
}
