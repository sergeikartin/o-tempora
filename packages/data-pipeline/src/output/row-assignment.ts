import {
  APPROX_BAR_TAIL_PX,
  APPROX_POINT_LABEL_OFFSET_PX,
  APPROX_POINT_TAIL_PX,
  type Conflict,
  DETAIL_LEVEL_FAME_SCORE_FLOORS,
  estimateLabelWidthPx,
  type Milestone,
  meetsFameScoreFloor,
  type Period,
  type Person,
  POINT_LABEL_OFFSET_PX,
  POINT_RADIUS,
  REFERENCE_SCALE_PIXELS_PER_YEAR as REFERENCE_PIXELS_PER_YEAR,
  wrapMarkLabelLines,
  yearMonthToFractionalYear,
} from '@o-tempora/shared-types';

const MIN_ROW_GAP_PX = 8;

// A zero- or negative-width range (e.g. a missing end) can't pack as a bar, so
// it is widened to a minimum one-year span, as in packages/web's
// map-to-items.ts.
function ensureMinimumRangeWidthYears(
  startYear: number,
  endYear: number,
): number {
  return endYear <= startYear ? startYear + 1 : endYear;
}

interface RowInterval {
  id: string;
  startYear: number;
  endYear: number;
  fameScore: number;
  detailLevel?: number;
}

function detailLevelIndex(
  entry: { fameScore: number; hasProfile?: true },
  lane: keyof typeof DETAIL_LEVEL_FAME_SCORE_FLOORS,
): number {
  const floors = DETAIL_LEVEL_FAME_SCORE_FLOORS[lane];
  for (let i = 0; i < floors.length; i++) {
    const floor = floors[i];
    if (floor !== undefined && meetsFameScoreFloor(entry, lane, floor)) {
      return i;
    }
  }
  return floors.length;
}

// Despite the field names, callers pass pixel positions at the Reference Scale
// so label widths and the gap use the same units.
export function assignRows(
  items: RowInterval[],
  gap: number,
): Map<string, number> {
  const rowIntervals: RowInterval[][] = [];
  const rowOfId = new Map<string, number>();

  // Sort by Detail Level first (so lower-Detail-Level entries can never push
  // Mainstream/Legendary entries—including low-fame profiled entries—onto
  // distant rows), then by rounded Fame Score within each level.
  const sorted = [...items].sort(
    (a, b) =>
      (a.detailLevel ?? 0) - (b.detailLevel ?? 0) ||
      Math.round(b.fameScore) - Math.round(a.fameScore) ||
      a.startYear - b.startYear ||
      a.id.localeCompare(b.id),
  );
  for (const item of sorted) {
    const row = rowIntervals.findIndex((placed) =>
      placed.every(
        (existing) =>
          item.startYear >= existing.endYear + gap ||
          item.endYear + gap <= existing.startYear,
      ),
    );
    if (row === -1) {
      rowOfId.set(item.id, rowIntervals.length);
      rowIntervals.push([item]);
    } else {
      rowOfId.set(item.id, row);
      rowIntervals[row]?.push(item);
    }
  }

  return rowOfId;
}

// Reserve the widest label and shared profile priority across languages so both
// locales can share rows.
type AltEntries = ReadonlyMap<string, { name: string; hasProfile?: true }>;

function widestNamePx(name: string, altName: string | undefined): number {
  return Math.max(
    estimateLabelWidthPx(name),
    altName === undefined ? 0 : estimateLabelWidthPx(altName),
  );
}

function altEntriesById(
  entries: readonly { id: string; name: string; hasProfile?: true }[],
): AltEntries {
  return new Map(
    entries.map((entry) => [
      entry.id,
      { name: entry.name, hasProfile: entry.hasProfile },
    ]),
  );
}

function effectiveHasProfile(
  entry: { id: string; hasProfile?: true },
  altEntries: AltEntries,
): true | undefined {
  return entry.hasProfile || altEntries.get(entry.id)?.hasProfile
    ? true
    : undefined;
}

function personInterval(person: Person, altEntries: AltEntries): RowInterval {
  const startYear = yearMonthToFractionalYear(person.lifespan.start);
  // Missing lifespan.end means still alive: draw through to today, not a
  // zero-width bar at birth. The build-time "today" is fine since Row Depth only
  // needs rough consistency with the browser's, and rebuilds refresh it.
  const rawEndYear = person.lifespan.end
    ? yearMonthToFractionalYear(person.lifespan.end)
    : new Date().getUTCFullYear();
  const endYear = ensureMinimumRangeWidthYears(startYear, rawEndYear);
  const x1 = startYear * REFERENCE_PIXELS_PER_YEAR;
  const x2 = endYear * REFERENCE_PIXELS_PER_YEAR;
  const labelWidth = widestNamePx(person.name, altEntries.get(person.id)?.name);
  const startTail = person.lifespan.start.approximate ? APPROX_BAR_TAIL_PX : 0;
  const endTail = person.lifespan.end?.approximate ? APPROX_BAR_TAIL_PX : 0;
  return {
    id: person.id,
    startYear: x1 - startTail,
    endYear: Math.max(x2 + endTail, x1 + labelWidth),
    fameScore: person.fameScore,
    detailLevel: detailLevelIndex(
      {
        fameScore: person.fameScore,
        hasProfile: effectiveHasProfile(person, altEntries),
      },
      'people',
    ),
  };
}

export function assignPersonRows(
  people: Person[],
  localizedPeople: Person[] = [],
): Map<string, number> {
  const altEntries = altEntriesById(localizedPeople);
  return assignRows(
    people.map((person) => personInterval(person, altEntries)),
    MIN_ROW_GAP_PX,
  );
}

function labelWidthPx(name: string, altName: string | undefined): number {
  const widest = (n: string) =>
    Math.max(...wrapMarkLabelLines(n).map(estimateLabelWidthPx));
  return Math.max(widest(name), altName === undefined ? 0 : widest(altName));
}

function rangeInterval(
  name: string,
  altName: string | undefined,
  startYear: number,
  endYear: number,
  startApproximate?: true,
  endApproximate?: true,
): { start: number; end: number } {
  const x1 = startYear * REFERENCE_PIXELS_PER_YEAR;
  const x2 = endYear * REFERENCE_PIXELS_PER_YEAR;
  const startTail = startApproximate ? APPROX_BAR_TAIL_PX : 0;
  const endTail = endApproximate ? APPROX_BAR_TAIL_PX : 0;
  return {
    start: x1 - startTail,
    end: Math.max(x2 + endTail, x1 + labelWidthPx(name, altName)),
  };
}

function pointInterval(
  name: string,
  altName: string | undefined,
  startYear: number,
  approximate?: true,
): { start: number; end: number } {
  const x = startYear * REFERENCE_PIXELS_PER_YEAR;
  const leftExtent = approximate ? APPROX_POINT_TAIL_PX : POINT_RADIUS;
  const labelOffset = approximate
    ? APPROX_POINT_LABEL_OFFSET_PX
    : POINT_LABEL_OFFSET_PX;
  return {
    start: x - leftExtent,
    end: x + labelOffset + labelWidthPx(name, altName),
  };
}

function eventInterval(
  entry: Conflict | Milestone,
  lane: 'conflicts' | 'milestones',
  altEntries: AltEntries,
): RowInterval {
  const isPeriod = 'period' in entry;
  const period: Period = isPeriod
    ? entry.period
    : { start: entry.at, end: undefined };
  const startYear = yearMonthToFractionalYear(period.start);
  const altName = altEntries.get(entry.id)?.name;
  const detailLevel = detailLevelIndex(
    {
      fameScore: entry.fameScore,
      hasProfile: effectiveHasProfile(entry, altEntries),
    },
    lane,
  );

  if (!isPeriod) {
    const { start, end } = pointInterval(
      entry.name,
      altName,
      startYear,
      entry.at.approximate,
    );
    return {
      id: entry.id,
      startYear: start,
      endYear: end,
      fameScore: entry.fameScore,
      detailLevel,
    };
  }

  const rawEndYear = period.end
    ? yearMonthToFractionalYear(period.end)
    : startYear;
  const endYear = ensureMinimumRangeWidthYears(startYear, rawEndYear);
  const { start, end } = rangeInterval(
    entry.name,
    altName,
    startYear,
    endYear,
    period.start.approximate,
    period.end?.approximate,
  );
  return {
    id: entry.id,
    startYear: start,
    endYear: end,
    fameScore: entry.fameScore,
    detailLevel,
  };
}

// Conflicts and Milestones share one row-packing pass: packages/web's merged
// ConflictsMilestonesLane renders both in one row space, so their permanent
// rows are assigned together, not per lane.
export function assignConflictsMilestonesRows(
  conflicts: Conflict[],
  milestones: Milestone[],
  localizedConflicts: Conflict[] = [],
  localizedMilestones: Milestone[] = [],
): Map<string, number> {
  const altEntries = altEntriesById([
    ...localizedConflicts,
    ...localizedMilestones,
  ]);
  return assignRows(
    [
      ...conflicts.map((entry) =>
        eventInterval(entry, 'conflicts', altEntries),
      ),
      ...milestones.map((entry) =>
        eventInterval(entry, 'milestones', altEntries),
      ),
    ],
    MIN_ROW_GAP_PX,
  );
}
