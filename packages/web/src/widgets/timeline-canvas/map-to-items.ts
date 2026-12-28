import type { ScaleLinear } from 'd3-scale';
import {
  CONFLICT_COLOR,
  DOMAIN_COLORS,
  LABEL_TEXT_HEIGHT_PX,
  LANE_CAPTION_GUTTER_PX,
  LANE_PADDING_Y,
  MILESTONE_CATEGORY_GROUP_COLORS,
  MILESTONES_MARKER_LABEL_GAP,
  ROW_GAP,
} from '../../shared/config';
import {
  formatYearMonth,
  formatYearRange,
  today,
  yearMonthToFractionalYear,
} from '../../shared/lib/date';
import { m } from '../../shared/paraglide/messages.js';
import {
  APPROX_BAR_TAIL_PX,
  APPROX_POINT_LABEL_OFFSET_PX,
  APPROX_POINT_TAIL_PX,
  type Conflict,
  estimateLabelWidthPx,
  type Milestone,
  type MilestoneCategoryGroup,
  type OccupationDomain,
  type Period,
  type Person,
  POINT_LABEL_OFFSET_PX,
  POINT_RADIUS,
  wrapMarkLabelLines,
} from '../../shared/types';
import {
  personLabelYForRow,
  personLaneHeight,
  personLineCenterYForRow,
} from './options';

export interface PixelInterval {
  start: number;
  end: number;
}

// A zero- or negative-width range (e.g. a missing end) can't render as a bar,
// so it is widened to a minimum one-year span. Rendering only; not a claim the
// data spans a year.
function ensureMinimumRangeWidthYears(
  startYear: number,
  endYear: number,
): number {
  return endYear <= startYear ? startYear + 1 : endYear;
}

function formatSpanDateLabel(period: Period, fallbackOngoing: boolean): string {
  if (period.end) {
    return formatYearRange(
      period.start.year,
      period.end.year,
      period.start.approximate,
      period.end.approximate,
    );
  }
  const start = formatYearMonth({
    year: period.start.year,
    approximate: period.start.approximate,
  });
  return fallbackOngoing ? `${start} – ${m.profileOngoing()}` : `${start}–`;
}

export interface PersonItem {
  id: string;
  name: string;
  ariaLabel: string;
  startYear: number;
  endYear: number;
  startApproximate?: true;
  endApproximate?: true;
  occupationDomain: OccupationDomain;
  fameScore: number;
}

export function mapPeople(people: Person[]): PersonItem[] {
  const currentYear = today();
  return people.map((person) => {
    const personStartYear = yearMonthToFractionalYear(person.lifespan.start);
    // Missing lifespan.end means still alive — draw through to today, not
    // a collapsed zero-width bar at their birth year.
    const personEndYear = person.lifespan.end
      ? yearMonthToFractionalYear(person.lifespan.end)
      : currentYear;

    return {
      id: person.id,
      name: person.name,
      ariaLabel: `${person.name} (${formatSpanDateLabel(person.lifespan, false)})`,
      startYear: personStartYear,
      endYear: ensureMinimumRangeWidthYears(personStartYear, personEndYear),
      ...(person.lifespan.start.approximate && {
        startApproximate: true as const,
      }),
      ...(person.lifespan.end?.approximate && {
        endApproximate: true as const,
      }),
      occupationDomain: person.occupationDomain,
      fameScore: person.fameScore,
    };
  });
}

// Row-stacking works in screen pixels, not years: a person's label is
// left-aligned above their line start, so for a short-lived person with a long
// name it can extend well past the line, especially at low zoom. Shared by
// PeopleLane (live scale) and the Minimap (Reference Scale, web/docs/adr/0004)
// so both pack rows the same way.
export function personPixelInterval(
  item: PersonItem,
  xScale: ScaleLinear<number, number>,
): PixelInterval {
  const x1 = xScale(item.startYear);
  const x2 = xScale(item.endYear);
  const labelWidth = estimateLabelWidthPx(item.name);
  const startTail = item.startApproximate ? APPROX_BAR_TAIL_PX : 0;
  const endTail = item.endApproximate ? APPROX_BAR_TAIL_PX : 0;
  return {
    start: x1 - startTail,
    end: Math.max(x2 + endTail, x1 + labelWidth),
  };
}

// Width of the left-edge dissolve zone immediately right of the lane caption
// gutter (shared with TimelineCanvas.module.css via --lane-left-fade).
export const LANE_LEFT_FADE_PX = 16;

// Inset strictly past the lane caption gutter + left dissolve zone so pinned
// labels render at full ink opacity instead of ghosting their opening letters.
export const PINNED_LABEL_INSET_PX =
  LANE_CAPTION_GUTTER_PX + LANE_LEFT_FADE_PX + 4;

export interface PersonLayout {
  id: string;
  name: string;
  ariaLabel?: string;
  x1: number;
  x2: number;
  startApproximate?: true;
  endApproximate?: true;
  hitX2: number;
  labelWidthPx: number;
  // Where the next bar in this row starts (Infinity for the last): the room a
  // pinned label may extend into once its own bar has ended.
  labelRoomX2: number;
  labelY: number;
  lineY: number;
  fill: string;
}

export function buildPersonLaneLayout(
  people: Person[],
  xScale: ScaleLinear<number, number>,
  personRowFor: (ids: string[]) => Map<string, number>,
): { layout: PersonLayout[]; totalHeight: number } {
  const items = mapPeople(people);
  const rowOfPerson = personRowFor(items.map((item) => item.id));
  const rowCount =
    rowOfPerson.size > 0 ? Math.max(...rowOfPerson.values()) + 1 : 0;
  const layout = items.map((item) => {
    const row = rowOfPerson.get(item.id) ?? 0;
    const x1 = xScale(item.startYear);
    const x2 = Math.max(xScale(item.endYear), x1 + 2);
    const labelWidthPx = estimateLabelWidthPx(item.name);
    const endTail = item.endApproximate ? APPROX_BAR_TAIL_PX : 0;
    return {
      id: item.id,
      name: item.name,
      ariaLabel: item.ariaLabel,
      x1,
      x2,
      ...(item.startApproximate && { startApproximate: true as const }),
      ...(item.endApproximate && { endApproximate: true as const }),
      hitX2: Math.max(x2 + endTail, x1 + labelWidthPx),
      labelWidthPx,
      labelRoomX2: Number.POSITIVE_INFINITY,
      labelY: personLabelYForRow(row, rowCount),
      lineY: personLineCenterYForRow(row, rowCount),
      fill: DOMAIN_COLORS[item.occupationDomain],
    };
  });
  const rowMembers = new Map<number, PersonLayout[]>();
  for (const entry of layout) {
    const members = rowMembers.get(entry.labelY) ?? [];
    members.push(entry);
    rowMembers.set(entry.labelY, members);
  }
  for (const members of rowMembers.values()) {
    members.sort((a, b) => a.x1 - b.x1);
    members.forEach((entry, i) => {
      const next = members[i + 1];
      if (next) entry.labelRoomX2 = next.x1;
    });
  }
  return { layout, totalHeight: personLaneHeight(rowCount) };
}

export function buildPersonLayout(
  people: Person[],
  xScale: ScaleLinear<number, number>,
  personRowFor: (ids: string[]) => Map<string, number>,
): PersonLayout[] {
  return buildPersonLaneLayout(people, xScale, personRowFor).layout;
}

/**
 * Where a period's label sits at `scrollLeft`. A label whose bar began left of
 * the viewport slides right to stay readable. It leaves with the bar's end
 * (`x2`) and stops short of the next bar in its row (`labelRoomX2`), so it can
 * never float free of its bar or run into the next label.
 */
export function pinnedLabelX(
  item: Pick<PersonLayout, 'labelWidthPx' | 'x1' | 'x2' | 'labelRoomX2'>,
  scrollLeft: number,
): number {
  const lastX = Math.min(item.x2, item.labelRoomX2 - item.labelWidthPx);
  return Math.max(item.x1, Math.min(scrollLeft + PINNED_LABEL_INSET_PX, lastX));
}

export interface ConflictItem {
  id: string;
  name: string;
  ariaLabel: string;
  startYear: number;
  endYear: number;
  startApproximate?: true;
  endApproximate?: true;
  isPoint: boolean;
  fameScore: number;
}

export function mapConflicts(conflicts: Conflict[]): ConflictItem[] {
  return conflicts.map((entry) => {
    const isConflict = 'period' in entry;
    const period: Period = isConflict
      ? entry.period
      : { start: entry.at, end: undefined };
    const isPoint = !isConflict;
    const startYear = yearMonthToFractionalYear(period.start);
    const dateLabel = isPoint
      ? formatYearMonth({
          year: period.start.year,
          approximate: period.start.approximate,
        })
      : formatSpanDateLabel(period, true);
    return {
      id: entry.id,
      name: entry.name,
      ariaLabel: `${entry.name} (${dateLabel})`,
      startYear,
      endYear: isPoint
        ? startYear
        : ensureMinimumRangeWidthYears(
            startYear,
            period.end ? yearMonthToFractionalYear(period.end) : startYear,
          ),
      ...(period.start.approximate && { startApproximate: true as const }),
      ...(!isPoint &&
        period.end?.approximate && { endApproximate: true as const }),
      isPoint,
      fameScore: entry.fameScore,
    };
  });
}

function rangePixelInterval(
  item: {
    name: string;
    startYear: number;
    endYear: number;
    startApproximate?: true;
    endApproximate?: true;
  },
  xScale: ScaleLinear<number, number>,
): PixelInterval {
  const x1 = xScale(item.startYear);
  const x2 = xScale(item.endYear);
  const labelWidth = Math.max(
    ...wrapMarkLabelLines(item.name).map(estimateLabelWidthPx),
  );
  const startTail = item.startApproximate ? APPROX_BAR_TAIL_PX : 0;
  const endTail = item.endApproximate ? APPROX_BAR_TAIL_PX : 0;
  return {
    start: x1 - startTail,
    end: Math.max(x2 + endTail, x1 + labelWidth),
  };
}

function pointPixelInterval(
  name: string,
  x: number,
  approximate?: true,
): PixelInterval {
  const labelWidth = Math.max(
    ...wrapMarkLabelLines(name).map(estimateLabelWidthPx),
  );
  const leftExtent = approximate ? APPROX_POINT_TAIL_PX : POINT_RADIUS;
  const labelOffset = approximate
    ? APPROX_POINT_LABEL_OFFSET_PX
    : POINT_LABEL_OFFSET_PX;
  return {
    start: x - leftExtent,
    end: x + labelOffset + labelWidth,
  };
}

// Shared by ConflictsMilestonesLane (live scale) and the Minimap (Reference
// Scale, web/docs/adr/0004) so both pack rows the same way.
export function conflictPixelInterval(
  item: ConflictItem,
  xScale: ScaleLinear<number, number>,
): PixelInterval {
  if (item.isPoint) {
    return pointPixelInterval(
      item.name,
      xScale(item.startYear),
      item.startApproximate,
    );
  }
  return rangePixelInterval(item, xScale);
}

export interface MilestoneItem {
  id: string;
  name: string;
  ariaLabel: string;
  startYear: number;
  endYear: number;
  startApproximate?: true;
  endApproximate?: true;
  isPoint: boolean;
  categoryGroup: MilestoneCategoryGroup;
  fameScore: number;
}

export function mapMilestones(milestones: Milestone[]): MilestoneItem[] {
  return milestones.map((milestone) => {
    const isPeriodShaped = 'period' in milestone;
    const period: Period = isPeriodShaped
      ? milestone.period
      : { start: milestone.at, end: undefined };
    const isPoint = !isPeriodShaped;
    const startYear = yearMonthToFractionalYear(period.start);
    const dateLabel = isPoint
      ? formatYearMonth({
          year: period.start.year,
          approximate: period.start.approximate,
        })
      : formatSpanDateLabel(period, true);
    return {
      id: milestone.id,
      name: milestone.name,
      ariaLabel: `${milestone.name} (${dateLabel})`,
      startYear,
      endYear: isPoint
        ? startYear
        : ensureMinimumRangeWidthYears(
            startYear,
            period.end ? yearMonthToFractionalYear(period.end) : startYear,
          ),
      ...(period.start.approximate && { startApproximate: true as const }),
      ...(!isPoint &&
        period.end?.approximate && { endApproximate: true as const }),
      isPoint,
      categoryGroup: milestone.categoryGroup,
      fameScore: milestone.fameScore,
    };
  });
}

// Shared by ConflictsMilestonesLane (live scale) and the Minimap (Reference
// Scale, web/docs/adr/0004) so both pack rows the same way.
export function milestonePixelInterval(
  item: MilestoneItem,
  xScale: ScaleLinear<number, number>,
): PixelInterval {
  if (!item.isPoint) return rangePixelInterval(item, xScale);
  return pointPixelInterval(
    item.name,
    xScale(item.startYear),
    item.startApproximate,
  );
}

export interface RangeLayout {
  id: string;
  name: string;
  ariaLabel?: string;
  lines: string[];
  x1: number;
  x2: number;
  startApproximate?: true;
  endApproximate?: true;
  hitX1: number;
  hitX2: number;
  labelWidthPx: number;
  // Where the next mark in this row starts (Infinity for the last); see
  // PersonLayout.
  labelRoomX2: number;
  row: number;
  markerY: number;
  labelY: number;
  fill: string;
  kind: 'conflict' | 'milestone';
}

export interface PointLayout {
  id: string;
  ariaLabel?: string;
  lines: string[];
  x: number;
  approximate?: true;
  hitX1: number;
  hitX2: number;
  row: number;
  markerY: number;
  fill: string;
  kind: 'conflict' | 'milestone';
}

export interface RangeAndPointLayout {
  rangeLayout: RangeLayout[];
  pointLayout: PointLayout[];
  totalHeight: number;
}

export function buildRangeAndPointLayout(
  conflicts: Conflict[],
  milestones: Milestone[],
  xScale: ScaleLinear<number, number>,
  eventsRowFor: (ids: string[]) => Map<string, number>,
): RangeAndPointLayout {
  const conflictItems = mapConflicts(conflicts);
  const milestoneItems = mapMilestones(milestones);

  const rowOfId = eventsRowFor([
    ...conflictItems.map((item) => item.id),
    ...milestoneItems.map((item) => item.id),
  ]);

  // Row height is dynamic: the tallest label in a row (a period's label wraps to
  // up to two lines; point labels sit beside their dot) sets its pitch, so a
  // two-line label never bleeds into the next row.
  const maxLinesByRow: number[] = [];
  for (const item of [...conflictItems, ...milestoneItems]) {
    const row = rowOfId.get(item.id) ?? 0;
    const lineCount = item.isPoint ? 1 : wrapMarkLabelLines(item.name).length;
    maxLinesByRow[row] = Math.max(maxLinesByRow[row] ?? 0, lineCount);
  }
  const markerYs: number[] = [];
  const labelStarts: number[] = [];
  let y = LANE_PADDING_Y + POINT_RADIUS; // marker center for row 0
  for (let row = 0; row < maxLinesByRow.length; row += 1) {
    markerYs[row] = y;
    const labelY = y + POINT_RADIUS + MILESTONES_MARKER_LABEL_GAP;
    labelStarts[row] = labelY;
    y =
      labelY +
      (maxLinesByRow[row] ?? 1) * LABEL_TEXT_HEIGHT_PX +
      ROW_GAP +
      POINT_RADIUS;
  }
  const totalHeight = y - POINT_RADIUS;

  const fallbackMarkerY = LANE_PADDING_Y + POINT_RADIUS;
  const fallbackLabelY =
    fallbackMarkerY + POINT_RADIUS + MILESTONES_MARKER_LABEL_GAP;

  const conflictRanges: RangeLayout[] = conflictItems
    .filter((item) => !item.isPoint)
    .map((item) => {
      const row = rowOfId.get(item.id) ?? 0;
      const { start: hitX1, end: hitX2 } = conflictPixelInterval(item, xScale);
      return {
        id: item.id,
        name: item.name,
        ariaLabel: item.ariaLabel,
        lines: wrapMarkLabelLines(item.name),
        x1: xScale(item.startYear),
        x2: xScale(item.endYear),
        ...(item.startApproximate && { startApproximate: true as const }),
        ...(item.endApproximate && { endApproximate: true as const }),
        hitX1,
        hitX2,
        labelWidthPx: rangeLabelWidthPx(item.name),
        labelRoomX2: Number.POSITIVE_INFINITY,
        row,
        markerY: markerYs[row] ?? fallbackMarkerY,
        labelY: labelStarts[row] ?? fallbackLabelY,
        fill: CONFLICT_COLOR,
        kind: 'conflict' as const,
      };
    });
  const milestoneRanges: RangeLayout[] = milestoneItems
    .filter((item) => !item.isPoint)
    .map((item) => {
      const row = rowOfId.get(item.id) ?? 0;
      const { start: hitX1, end: hitX2 } = milestonePixelInterval(item, xScale);
      return {
        id: item.id,
        name: item.name,
        ariaLabel: item.ariaLabel,
        lines: wrapMarkLabelLines(item.name),
        x1: xScale(item.startYear),
        x2: xScale(item.endYear),
        ...(item.startApproximate && { startApproximate: true as const }),
        ...(item.endApproximate && { endApproximate: true as const }),
        hitX1,
        hitX2,
        labelWidthPx: rangeLabelWidthPx(item.name),
        labelRoomX2: Number.POSITIVE_INFINITY,
        row,
        markerY: markerYs[row] ?? fallbackMarkerY,
        labelY: labelStarts[row] ?? fallbackLabelY,
        fill: MILESTONE_CATEGORY_GROUP_COLORS[item.categoryGroup],
        kind: 'milestone' as const,
      };
    });
  const rangeLayout = [...conflictRanges, ...milestoneRanges];

  const conflictPoints: PointLayout[] = conflictItems
    .filter((item) => item.isPoint)
    .map((item) => {
      const row = rowOfId.get(item.id) ?? 0;
      const { start: hitX1, end: hitX2 } = conflictPixelInterval(item, xScale);
      return {
        id: item.id,
        ariaLabel: item.ariaLabel,
        lines: wrapMarkLabelLines(item.name),
        x: xScale(item.startYear),
        ...(item.startApproximate && { approximate: true as const }),
        hitX1,
        hitX2,
        row,
        markerY: markerYs[row] ?? fallbackMarkerY,
        fill: CONFLICT_COLOR,
        kind: 'conflict' as const,
      };
    });
  const milestonePoints: PointLayout[] = milestoneItems
    .filter((item) => item.isPoint)
    .map((item) => {
      const row = rowOfId.get(item.id) ?? 0;
      const { start: hitX1, end: hitX2 } = milestonePixelInterval(item, xScale);
      return {
        id: item.id,
        ariaLabel: item.ariaLabel,
        lines: wrapMarkLabelLines(item.name),
        x: xScale(item.startYear),
        ...(item.startApproximate && { approximate: true as const }),
        hitX1,
        hitX2,
        row,
        markerY: markerYs[row] ?? fallbackMarkerY,
        fill: MILESTONE_CATEGORY_GROUP_COLORS[item.categoryGroup],
        kind: 'milestone' as const,
      };
    });
  const pointLayout = [...conflictPoints, ...milestonePoints];

  // A range label may extend up to the next mark of either kind in its row.
  const rowMarkStarts = new Map<number, number[]>();
  for (const { row, hitX1 } of [...rangeLayout, ...pointLayout]) {
    const starts = rowMarkStarts.get(row) ?? [];
    starts.push(hitX1);
    rowMarkStarts.set(row, starts);
  }
  for (const starts of rowMarkStarts.values()) starts.sort((a, b) => a - b);
  for (const range of rangeLayout) {
    range.labelRoomX2 =
      rowMarkStarts.get(range.row)?.find((start) => start > range.hitX1) ??
      Number.POSITIVE_INFINITY;
  }

  return { rangeLayout, pointLayout, totalHeight };
}

function rangeLabelWidthPx(name: string): number {
  return Math.max(...wrapMarkLabelLines(name).map(estimateLabelWidthPx));
}

// Narrows a static row map (each entry's permanent TimelineEntry.row, computed
// by the pipeline, docs/adr/0005-row-assignment-moves-to-the-pipeline.md) to
// the visible `ids`, closing gaps. Rows are re-indexed from 0 in the same
// relative order, so two visible items never swap; the set only shifts
// uniformly as gaps open and close.
export function compactRows(
  ids: string[],
  staticRowOf: Map<string, number>,
): Map<string, number> {
  const distinctStaticRows = [
    ...new Set(ids.map((id) => staticRowOf.get(id) ?? 0)),
  ].sort((a, b) => a - b);
  const compactedRowOfStaticRow = new Map(
    distinctStaticRows.map((staticRow, index) => [staticRow, index]),
  );
  return new Map(
    ids.map((id) => [
      id,
      compactedRowOfStaticRow.get(staticRowOf.get(id) ?? 0) ?? 0,
    ]),
  );
}

export interface RowAssignment {
  personRowFor: (ids: string[]) => Map<string, number>;
  eventsRowFor: (ids: string[]) => Map<string, number>;
}

// The one seam a lane or the Minimap needs for Row Depth: give it the ids
// being rendered, get each one's row. It hides the two steps (read each
// entry's pipeline-computed TimelineEntry.row, then compactRows) so no caller
// can narrow a filtered set another way (docs/adr/0005's addendum). A plain
// lookup, not a packing pass, so it is safe to recompute every render, even as
// the datasets grow when deeper Detail Levels load: an already-visible entry's
// row can't shift.
export function computeRowAssignment(
  people: Person[],
  conflicts: Conflict[],
  milestones: Milestone[],
): RowAssignment {
  const staticPersonRowOf = new Map(
    people.map((person) => [person.id, person.row ?? 0]),
  );
  const staticEventsRowOf = new Map<string, number>([
    ...conflicts.map((entry): [string, number] => [entry.id, entry.row ?? 0]),
    ...milestones.map((entry): [string, number] => [entry.id, entry.row ?? 0]),
  ]);
  return {
    personRowFor: (ids) => compactRows(ids, staticPersonRowOf),
    eventsRowFor: (ids) => compactRows(ids, staticEventsRowOf),
  };
}
