import { type CSSProperties, useMemo, useRef } from 'react';
import {
  createLinearScale,
  LABEL_TEXT_HEIGHT_PX,
  LANE_CAPTION_GUTTER_PX,
  LANE_PADDING_Y,
  MILESTONES_MARKER_LABEL_GAP,
  PERIOD_LINE_HEIGHT,
  PERSON_LABEL_GAP,
  ROW_GAP,
} from '../../shared/config';
import {
  formatYearMonth,
  formatYearRange,
  yearMonthToFractionalYear,
} from '../../shared/lib/date';
import {
  LEFT_EDGE_PADDING_PX,
  placeHorizontalMark,
  RIGHT_EDGE_PADDING_PX,
} from '../../shared/lib/timeline';
import { useMeasuredWidthPx } from '../../shared/lib/viewport';
import { m } from '../../shared/paraglide/messages.js';
import {
  estimateLabelWidthPx,
  POINT_LABEL_OFFSET_PX,
  POINT_RADIUS,
} from '../../shared/types';
import { LaneCaption, YearAxis, ZebraLayer } from '../../shared/ui';
import type { Curiosity, CuriosityMark } from './curiosities';
import styles from './LandingPage.module.css';

// Matches the desktop right-column figure width during SSR before ResizeObserver runs.
const FALLBACK_CHART_WIDTH_PX = 560;
// Keeps rotated 11px "People" / "Events" / "Люди" / "События" captions legible even on 1-row lanes.
const MIN_LANE_HEIGHT_PX = 68;
const AXIS_EDGE_INSETS = {
  left: LANE_CAPTION_GUTTER_PX + 4,
  right: 4,
} as const;

interface LabelLine {
  namePart?: string;
  datePart?: string;
}

interface PlacedCuriosityMark {
  mark: CuriosityMark;
  isPoint: boolean;
  x1: number;
  x2: number;
  labelX: number;
  labelAnchor: 'start' | 'end';
  lines: readonly LabelLine[];
  markerY: number;
  labelY: number;
}

function splitNameBalanced(
  name: string,
  trailingChars = 0,
): [string, string] | null {
  const words = name.trim().split(/\s+/);
  if (words.length < 2) return null;
  let bestIndex = 1;
  let bestMax = Number.POSITIVE_INFINITY;
  for (let i = 1; i < words.length; i++) {
    const firstLen = words.slice(0, i).join(' ').length;
    const secondLen = words.slice(i).join(' ').length + trailingChars;
    const maxLen = Math.max(firstLen, secondLen);
    if (maxLen < bestMax) {
      bestMax = maxLen;
      bestIndex = i;
    }
  }
  return [
    words.slice(0, bestIndex).join(' '),
    words.slice(bestIndex).join(' '),
  ];
}

function layoutCuriosityLabel(
  name: string,
  dateText: string,
  availableWidth: number,
): { lines: readonly LabelLine[]; widthPx: number } {
  const singleLineWidth = estimateLabelWidthPx(`${name} ${dateText}`) + 8;
  if (singleLineWidth <= availableWidth) {
    return {
      lines: [{ namePart: name, datePart: dateText }],
      widthPx: singleLineWidth,
    };
  }
  const nameWidth = estimateLabelWidthPx(name) + 8;
  const dateWidth = estimateLabelWidthPx(dateText) + 8;
  if (nameWidth <= availableWidth) {
    return {
      lines: [{ namePart: name }, { datePart: dateText }],
      widthPx: Math.max(nameWidth, dateWidth),
    };
  }
  // Prefer a 2-line split balancing line 1 against line 2 + inline date.
  const splitWithDate = splitNameBalanced(name, dateText.length + 1);
  if (splitWithDate) {
    const [first, second] = splitWithDate;
    const line1Width = estimateLabelWidthPx(first) + 8;
    const line2Width = estimateLabelWidthPx(`${second} ${dateText}`) + 8;
    const twoLineWidth = Math.max(line1Width, line2Width);
    if (twoLineWidth <= availableWidth) {
      return {
        lines: [{ namePart: first }, { namePart: second, datePart: dateText }],
        widthPx: twoLineWidth,
      };
    }
  }
  // If 2 lines with date still exceed availableWidth (narrow phone beside a
  // centered point dot), wrap the name across 2 balanced lines and put the date
  // on a 3rd line so the label stays anchored beside its dot without colliding.
  const splitNameOnly = splitNameBalanced(name, 0);
  if (splitNameOnly) {
    const [first, second] = splitNameOnly;
    const line1Width = estimateLabelWidthPx(first) + 8;
    const line2Width = estimateLabelWidthPx(second) + 8;
    return {
      lines: [
        { namePart: first },
        { namePart: second },
        { datePart: dateText },
      ],
      widthPx: Math.max(line1Width, line2Width, dateWidth),
    };
  }
  return {
    lines: [{ namePart: name }, { datePart: dateText }],
    widthPx: Math.max(nameWidth, dateWidth),
  };
}

function renderMarkText(
  item: PlacedCuriosityMark,
  dominantBaseline: 'hanging' | 'central',
) {
  return (
    <text
      className={styles.markLabel}
      x={item.labelX}
      y={item.labelY}
      textAnchor={item.labelAnchor}
      dominantBaseline={dominantBaseline}
    >
      {item.lines.map((line, index) => (
        <tspan
          key={`${line.namePart ?? ''}|${line.datePart ?? ''}`}
          x={item.labelX}
          dy={index === 0 ? 0 : LABEL_TEXT_HEIGHT_PX}
        >
          {line.namePart}
          {line.namePart && line.datePart ? ' ' : null}
          {line.datePart ? (
            <tspan className={styles.markDate}>{line.datePart}</tspan>
          ) : null}
        </tspan>
      ))}
    </text>
  );
}

export function CuriosityFigure({ curiosity }: { curiosity: Curiosity }) {
  const chartRef = useRef<HTMLDivElement>(null);
  const measuredWidth = useMeasuredWidthPx(chartRef);
  const totalWidth = measuredWidth || FALLBACK_CHART_WIDTH_PX;

  const {
    xScale,
    peopleMarks,
    peopleLaneHeight,
    peopleOverflowLeft,
    peopleOverflowRight,
    eventMarks,
    eventsLaneHeight,
    eventsOverflowLeft,
    eventsOverflowRight,
  } = useMemo(() => {
    const [domainStart, domainEnd] = curiosity.window;
    const scale = createLinearScale([domainStart, domainEnd], [0, totalWidth]);
    const leftEdge = LANE_CAPTION_GUTTER_PX + LEFT_EDGE_PADDING_PX;
    const rightEdge = totalWidth - RIGHT_EDGE_PADDING_PX;
    const laneSpanWidth = Math.max(80, rightEdge - leftEdge);

    const people = curiosity.marks.filter((mark) => mark.kind === 'person');
    const events = curiosity.marks.filter((mark) => mark.kind !== 'person');

    let pOverflowLeft = false;
    let pOverflowRight = false;
    const peopleDrafts = people.map((mark) => {
      const startYear = yearMonthToFractionalYear(mark.start);
      const endYear = mark.end
        ? yearMonthToFractionalYear(mark.end)
        : startYear;
      const isPoint = !mark.end || endYear === startYear;
      const dateText =
        mark.end && !isPoint
          ? formatYearRange(mark.start.year, mark.end.year)
          : formatYearMonth(mark.start);
      const rawX1 = scale(startYear);
      const rawX2 = scale(endYear);
      const anchorX = Math.max(leftEdge, Math.min(rightEdge, rawX1));
      const sideSpace = isPoint
        ? Math.max(
            rightEdge - (anchorX + POINT_LABEL_OFFSET_PX),
            anchorX - POINT_LABEL_OFFSET_PX - leftEdge,
          )
        : Math.max(rightEdge - anchorX, laneSpanWidth);
      const { lines, widthPx } = layoutCuriosityLabel(
        mark.label(),
        dateText,
        Math.max(100, sideSpace),
      );
      const placed = placeHorizontalMark({
        rawX1,
        rawX2,
        allowPeriod: !isPoint,
        labelWidth: widthPx,
        pointRadius: POINT_RADIUS,
        leftEdge,
        rightEdge,
        totalWidth,
        allowOverflowBleed: true,
      });
      if (placed.clipsLeft) pOverflowLeft = true;
      if (placed.clipsRight) pOverflowRight = true;
      const rowHeight = placed.isPeriod
        ? lines.length * LABEL_TEXT_HEIGHT_PX +
          PERSON_LABEL_GAP +
          PERIOD_LINE_HEIGHT
        : Math.max(POINT_RADIUS * 2, lines.length * LABEL_TEXT_HEIGHT_PX);
      return { mark, placed, lines, rowHeight };
    });

    const peopleContentHeight =
      LANE_PADDING_Y * 2 +
      peopleDrafts.reduce((sum, d) => sum + d.rowHeight, 0) +
      Math.max(0, peopleDrafts.length - 1) * ROW_GAP;
    const pLaneHeight = Math.max(MIN_LANE_HEIGHT_PX, peopleContentHeight);

    // Row 0 sits closest to YearAxis (bottom-aligned inside the People lane),
    // matching PeopleLane and ProfileTimeline.
    let bottomCursor = pLaneHeight - LANE_PADDING_Y;
    const pMarks: PlacedCuriosityMark[] = peopleDrafts.map(
      ({ mark, placed, lines, rowHeight }) => {
        const blockTop = bottomCursor - rowHeight;
        bottomCursor = blockTop - ROW_GAP;
        if (placed.isPeriod) {
          const markerY =
            blockTop +
            lines.length * LABEL_TEXT_HEIGHT_PX +
            PERSON_LABEL_GAP +
            PERIOD_LINE_HEIGHT / 2;
          return {
            mark,
            isPoint: false,
            x1: placed.x1,
            x2: placed.x2,
            labelX: placed.labelX,
            labelAnchor: placed.labelAnchor,
            lines,
            markerY,
            labelY: blockTop,
          };
        }
        const markerY = blockTop + rowHeight / 2;
        const labelY =
          markerY - ((lines.length - 1) * LABEL_TEXT_HEIGHT_PX) / 2;
        return {
          mark,
          isPoint: true,
          x1: placed.x1,
          x2: placed.x2,
          labelX: placed.labelX,
          labelAnchor: placed.labelAnchor,
          lines,
          markerY,
          labelY,
        };
      },
    );

    let eOverflowLeft = false;
    let eOverflowRight = false;
    let topCursor = LANE_PADDING_Y;
    const eMarks: PlacedCuriosityMark[] = events.map((mark) => {
      const startYear = yearMonthToFractionalYear(mark.start);
      const endYear = mark.end
        ? yearMonthToFractionalYear(mark.end)
        : startYear;
      const isPoint = !mark.end || endYear === startYear;
      const dateText =
        mark.end && !isPoint
          ? formatYearRange(mark.start.year, mark.end.year)
          : formatYearMonth(mark.start);
      const rawX1 = scale(startYear);
      const rawX2 = scale(endYear);
      const anchorX = Math.max(leftEdge, Math.min(rightEdge, rawX1));
      const sideSpace = isPoint
        ? Math.max(
            rightEdge - (anchorX + POINT_LABEL_OFFSET_PX),
            anchorX - POINT_LABEL_OFFSET_PX - leftEdge,
          )
        : Math.max(rightEdge - anchorX, laneSpanWidth);
      const { lines, widthPx } = layoutCuriosityLabel(
        mark.label(),
        dateText,
        Math.max(100, sideSpace),
      );
      const placed = placeHorizontalMark({
        rawX1,
        rawX2,
        allowPeriod: !isPoint,
        labelWidth: widthPx,
        pointRadius: POINT_RADIUS,
        leftEdge,
        rightEdge,
        totalWidth,
        allowOverflowBleed: true,
      });
      if (placed.clipsLeft) eOverflowLeft = true;
      if (placed.clipsRight) eOverflowRight = true;

      if (placed.isPeriod) {
        const markerY = topCursor + PERIOD_LINE_HEIGHT / 2;
        const labelY =
          markerY + PERIOD_LINE_HEIGHT / 2 + MILESTONES_MARKER_LABEL_GAP;
        topCursor = labelY + lines.length * LABEL_TEXT_HEIGHT_PX + ROW_GAP;
        return {
          mark,
          isPoint: false,
          x1: placed.x1,
          x2: placed.x2,
          labelX: placed.labelX,
          labelAnchor: placed.labelAnchor,
          lines,
          markerY,
          labelY,
        };
      }
      const blockHeight = Math.max(
        POINT_RADIUS * 2,
        lines.length * LABEL_TEXT_HEIGHT_PX,
      );
      const markerY = topCursor + blockHeight / 2;
      const labelY = markerY - ((lines.length - 1) * LABEL_TEXT_HEIGHT_PX) / 2;
      topCursor += blockHeight + ROW_GAP;
      return {
        mark,
        isPoint: true,
        x1: placed.x1,
        x2: placed.x2,
        labelX: placed.labelX,
        labelAnchor: placed.labelAnchor,
        lines,
        markerY,
        labelY,
      };
    });

    const eLaneHeight =
      eMarks.length > 0
        ? Math.max(MIN_LANE_HEIGHT_PX, topCursor - ROW_GAP + LANE_PADDING_Y)
        : 0;

    return {
      xScale: scale,
      peopleMarks: pMarks,
      peopleLaneHeight: pLaneHeight,
      peopleOverflowLeft: pOverflowLeft,
      peopleOverflowRight: pOverflowRight,
      eventMarks: eMarks,
      eventsLaneHeight: eLaneHeight,
      eventsOverflowLeft: eOverflowLeft,
      eventsOverflowRight: eOverflowRight,
    };
  }, [curiosity, totalWidth]);

  const [domainStart, domainEnd] = curiosity.window;

  return (
    <figure className={styles.figure}>
      <div
        ref={chartRef}
        className={styles.chart}
        style={
          {
            '--lane-caption-gutter': `${LANE_CAPTION_GUTTER_PX}px`,
          } as CSSProperties
        }
      >
        <div className={styles.zebraClip} aria-hidden="true">
          <ZebraLayer xScale={xScale} />
        </div>

        <div className={styles.lanesFade} key={curiosity.id}>
          <div
            className={styles.topLane}
            data-has-more-left={peopleOverflowLeft ? 'true' : undefined}
            data-has-more-right={peopleOverflowRight ? 'true' : undefined}
          >
            <LaneCaption label={m.peopleHeading()} />
            <svg
              width={totalWidth}
              height={peopleLaneHeight}
              className={styles.svg}
              aria-label={m.peopleHeading()}
            >
              {peopleMarks.map((item) => (
                <g key={item.mark.slug}>
                  {item.isPoint ? (
                    <>
                      <circle
                        className={styles.markDot}
                        cx={item.x1}
                        cy={item.markerY}
                        r={POINT_RADIUS}
                        fill={item.mark.color}
                      />
                      {renderMarkText(item, 'central')}
                    </>
                  ) : (
                    <>
                      <line
                        className={styles.markLine}
                        x1={item.x1}
                        x2={item.x2}
                        y1={item.markerY}
                        y2={item.markerY}
                        stroke={item.mark.color}
                        strokeWidth={PERIOD_LINE_HEIGHT}
                        strokeLinecap="round"
                      />
                      {renderMarkText(item, 'hanging')}
                    </>
                  )}
                </g>
              ))}
            </svg>
          </div>

          <div className={styles.axisWrap}>
            <YearAxis
              xScale={xScale}
              visibleStartYear={domainStart}
              visibleEndYear={domainEnd}
              edgeInsets={AXIS_EDGE_INSETS}
            />
          </div>

          {eventMarks.length > 0 ? (
            <div
              className={styles.bottomLane}
              data-has-more-left={eventsOverflowLeft ? 'true' : undefined}
              data-has-more-right={eventsOverflowRight ? 'true' : undefined}
            >
              <LaneCaption label={m.landingEventsLane()} />
              <svg
                width={totalWidth}
                height={eventsLaneHeight}
                className={styles.svg}
                aria-label={m.landingEventsLane()}
              >
                {eventMarks.map((item) => (
                  <g key={item.mark.slug}>
                    {item.isPoint ? (
                      <>
                        <circle
                          className={styles.markDot}
                          cx={item.x1}
                          cy={item.markerY}
                          r={POINT_RADIUS}
                          fill={item.mark.color}
                        />
                        {renderMarkText(item, 'central')}
                      </>
                    ) : (
                      <>
                        <line
                          className={styles.markLine}
                          x1={item.x1}
                          x2={item.x2}
                          y1={item.markerY}
                          y2={item.markerY}
                          stroke={item.mark.color}
                          strokeWidth={PERIOD_LINE_HEIGHT}
                          strokeLinecap="round"
                        />
                        {renderMarkText(item, 'hanging')}
                      </>
                    )}
                  </g>
                ))}
              </svg>
            </div>
          ) : (
            <div className={styles.emptyLowerFloor} aria-hidden="true" />
          )}
        </div>
      </div>
      <figcaption className={styles.caption}>{curiosity.caption()}</figcaption>
    </figure>
  );
}
