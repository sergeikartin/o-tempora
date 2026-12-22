export interface KeyMomentYears {
  startYear?: number;
  endYear?: number;
}

export interface SubjectSpan {
  startYear: number;
  endYear?: number;
}

const MONTHS =
  '(?:January|February|March|April|May|June|July|August|September|October|November|December)';

const CENTURY_RE = /\bcentur(?:y|ies)\b/i;

function toAstronomicalYear(year: number, isBce: boolean): number {
  return isBce ? 1 - year : year;
}

function defaultIsBce(span?: SubjectSpan): boolean {
  if (!span) return false;
  return span.startYear <= 0 && (span.endYear ?? span.startYear) <= 0;
}

function inferBce(
  year: number,
  fallbackBce: boolean,
  subjectSpan?: SubjectSpan,
): boolean {
  if (!fallbackBce) return false;
  // An unmarked year that would land well before a BCE subject's own start
  // (e.g. "1644" on Great Wall [-700] or "1922" on Tutankhamun [-1340])
  // is a CE date rather than a pre-subject BCE date.
  if (
    subjectSpan &&
    toAstronomicalYear(year, true) < subjectSpan.startYear - 50
  ) {
    return false;
  }
  return true;
}

function inferRangeBce(
  y1: number,
  y2: number,
  fallbackBce: boolean,
  subjectSpan?: SubjectSpan,
): boolean {
  if (!fallbackBce) return false;
  // BCE ranges count downward (e.g. 1330–1329 BC); strictly ascending unmarked
  // ranges (e.g. 1922–1923, 1488–1489) are CE.
  if (y1 < y2) return false;
  return inferBce(Math.max(y1, y2), fallbackBce, subjectSpan);
}

/**
 * Deterministically parses an English Key Moment `date` string into astronomical
 * years (ADR 0001: 1 BCE = 0, 44 BCE = -43, 1 CE = 1).
 *
 * Returns `{}` for century-only or non-dated strings so they are omitted cleanly.
 */
export function parseKeyMomentYears(
  rawDate: string,
  subjectSpan?: SubjectSpan,
): KeyMomentYears {
  const trimmed = rawDate.trim();
  if (!trimmed || CENTURY_RE.test(trimmed)) return {};

  const fallbackBce = defaultIsBce(subjectSpan);

  // Strip leading qualifiers ("c. ", "ca. ", "By ", "After ", "From ", "Late ", "Early ", "Mid-")
  const cleaned = trimmed
    .replace(/^(?:from\s+|by\s+|after\s+|before\s+|around\s+|circa\s+)/i, '')
    .replace(/^(?:c\.|ca\.)\s*/i, '')
    .replace(/^(?:early|mid|late)[\s-]+/i, '')
    .trim();

  // 1. Two month-dated endpoints spanning years: e.g. "September 1793–July 1794"
  const monthYearRangeRe = new RegExp(
    `^(?:\\d{1,2}\\s+)?${MONTHS}\\s+(?:(AD|CE)\\s+)?(\\d{1,4})\\s*(BCE?|CE|AD)?\\s*[–-]\\s*(?:\\d{1,2}\\s+)?${MONTHS}\\s+(?:(AD|CE)\\s+)?(\\d{1,4})\\s*(BCE?|CE|AD)?$`,
    'i',
  );
  const monthYearRange = monthYearRangeRe.exec(cleaned);
  if (monthYearRange) {
    const [, pre1, y1Str, post1, pre2, y2Str, post2] = monthYearRange;
    const hasExplicit1 = Boolean(pre1 || post1);
    const hasExplicit2 = Boolean(pre2 || post2);
    const isBce2 =
      post2 && /BC/i.test(post2)
        ? true
        : pre2 || (post2 && /(?:AD|CE)/i.test(post2))
          ? false
          : hasExplicit1 && !hasExplicit2
            ? Boolean(post1 && /BC/i.test(post1))
            : inferRangeBce(
                Number(y1Str),
                Number(y2Str),
                fallbackBce,
                subjectSpan,
              );
    const isBce1 =
      post1 && /BC/i.test(post1)
        ? true
        : pre1 || (post1 && /(?:AD|CE)/i.test(post1))
          ? false
          : isBce2;
    const y1 = toAstronomicalYear(Number(y1Str), isBce1);
    const y2 = toAstronomicalYear(Number(y2Str), isBce2);
    const startYear = Math.min(y1, y2);
    const endYear = Math.max(y1, y2);
    return startYear === endYear ? { startYear } : { startYear, endYear };
  }

  // 2. Single date with month (and optional day or day range):
  //    - "15 March 44 BC", "2 February AD 962", "14–15 April 1912"
  //    - "30 April–1 May 1945", "June–10 July 1553", "April–July 1483"
  //    - "April 3, 1973", "August 6–9, 1945", "April 1492", "December AD 656"
  const monthSingleRe = new RegExp(
    `^(?:(?:\\d{1,2}(?:\\s*[–-]\\s*\\d{1,2})?\\s+)?${MONTHS}(?:\\s*[–-]\\s*(?:\\d{1,2}\\s+)?${MONTHS})?(?:\\s+\\d{1,2}(?:\\s*[–-]\\s*\\d{1,2})?,?)?)\\s+(?:(AD|CE)\\s+)?(\\d{1,4})\\s*(BCE?|CE|AD)?$`,
    'i',
  );
  const monthSingle = monthSingleRe.exec(cleaned);
  if (monthSingle) {
    const [, pre, yStr, post] = monthSingle;
    const isBce =
      post && /BC/i.test(post)
        ? true
        : pre || (post && /(?:AD|CE)/i.test(post))
          ? false
          : inferBce(Number(yStr), fallbackBce, subjectSpan);
    return { startYear: toAstronomicalYear(Number(yStr), isBce) };
  }

  // 3. Decade range: e.g. "AD 30s–60s", "380s–370s BC"
  const decadeRangeRe =
    /^(?:(AD|CE)\s+)?(\d{2,4})s\s*(BCE?|CE|AD)?\s*[–-]\s*(?:(AD|CE)\s+)?(\d{2,4})s\s*(BCE?|CE|AD)?$/i;
  const decadeRange = decadeRangeRe.exec(cleaned);
  if (decadeRange) {
    const [, pre1, d1Str, post1, pre2, d2Str, post2] = decadeRange;
    const hasExplicit1 = Boolean(pre1 || post1);
    const hasExplicit2 = Boolean(pre2 || post2);
    const isBce2 =
      post2 && /BC/i.test(post2)
        ? true
        : pre2 || (post2 && /(?:AD|CE)/i.test(post2))
          ? false
          : hasExplicit1 && !hasExplicit2
            ? Boolean(post1 && /BC/i.test(post1))
            : inferRangeBce(
                Number(d1Str),
                Number(d2Str),
                fallbackBce,
                subjectSpan,
              );
    const isBce1 =
      post1 && /BC/i.test(post1)
        ? true
        : pre1 || (post1 && /(?:AD|CE)/i.test(post1))
          ? false
          : isBce2;
    const d1 = Number(d1Str);
    const d2 = Number(d2Str);
    const start1 = isBce1
      ? toAstronomicalYear(d1 + 9, true)
      : toAstronomicalYear(d1, false);
    const end1 = isBce1
      ? toAstronomicalYear(d1, true)
      : toAstronomicalYear(d1 + 9, false);
    const start2 = isBce2
      ? toAstronomicalYear(d2 + 9, true)
      : toAstronomicalYear(d2, false);
    const end2 = isBce2
      ? toAstronomicalYear(d2, true)
      : toAstronomicalYear(d2 + 9, false);
    return {
      startYear: Math.min(start1, start2),
      endYear: Math.max(end1, end2),
    };
  }

  // 4. Single decade: e.g. "1780s", "380s BC", "AD 60s"
  const decadeSingleRe = /^(?:(AD|CE)\s+)?(\d{2,4})s\s*(BCE?|CE|AD)?$/i;
  const decadeSingle = decadeSingleRe.exec(cleaned);
  if (decadeSingle) {
    const [, pre, dStr, post] = decadeSingle;
    const isBce =
      post && /BC/i.test(post)
        ? true
        : pre || (post && /(?:AD|CE)/i.test(post))
          ? false
          : inferBce(Number(dStr), fallbackBce, subjectSpan);
    const d = Number(dStr);
    if (isBce) {
      return {
        startYear: toAstronomicalYear(d + 9, true),
        endYear: toAstronomicalYear(d, true),
      };
    }
    return {
      startYear: toAstronomicalYear(d, false),
      endYear: toAstronomicalYear(d + 9, false),
    };
  }

  // 5. Year range or "or" pair: e.g. "1508–1512", "214–212 BC", "AD 182–190", "AD 30 or 33", "c. 1503–1506"
  const yearRangeRe =
    /^(?:(AD|CE)\s+)?(\d{1,4})\s*(BCE?|CE|AD)?\s*(?:[–-]|\bor\b)\s*(?:(?:c\.|ca\.)\s*)?(?:(AD|CE)\s+)?(\d{1,4})\s*(BCE?|CE|AD)?$/i;
  const yearRange = yearRangeRe.exec(cleaned);
  if (yearRange) {
    const [, pre1, y1Str, post1, pre2, y2Str, post2] = yearRange;
    const hasExplicit1 = Boolean(pre1 || post1);
    const hasExplicit2 = Boolean(pre2 || post2);
    const isBce2 =
      post2 && /BC/i.test(post2)
        ? true
        : pre2 || (post2 && /(?:AD|CE)/i.test(post2))
          ? false
          : hasExplicit1 && !hasExplicit2
            ? Boolean(post1 && /BC/i.test(post1))
            : inferRangeBce(
                Number(y1Str),
                Number(y2Str),
                fallbackBce,
                subjectSpan,
              );
    const isBce1 =
      post1 && /BC/i.test(post1)
        ? true
        : pre1 || (post1 && /(?:AD|CE)/i.test(post1))
          ? false
          : isBce2;
    const y1 = toAstronomicalYear(Number(y1Str), isBce1);
    const y2 = toAstronomicalYear(Number(y2Str), isBce2);
    const startYear = Math.min(y1, y2);
    const endYear = Math.max(y1, y2);
    return startYear === endYear ? { startYear } : { startYear, endYear };
  }

  // 6. Single year: e.g. "1687", "44 BC", "AD 177", "AD 4"
  const singleYearRe = /^(?:(AD|CE)\s+)?(\d{1,4})\s*(BCE?|CE|AD)?$/i;
  const singleYear = singleYearRe.exec(cleaned);
  if (singleYear) {
    const [, pre, yStr, post] = singleYear;
    const isBce =
      post && /BC/i.test(post)
        ? true
        : pre || (post && /(?:AD|CE)/i.test(post))
          ? false
          : inferBce(Number(yStr), fallbackBce, subjectSpan);
    return { startYear: toAstronomicalYear(Number(yStr), isBce) };
  }

  return {};
}
