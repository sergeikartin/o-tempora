import { Fragment, useMemo, useRef } from 'react';
import {
  CONFLICT_COLOR,
  createLinearScale,
  DOMAIN_COLORS,
  MILESTONE_CATEGORY_GROUP_COLORS,
  PERIOD_LINE_HEIGHT,
  TIMELINE_HREF,
} from '../../shared/config';
import { useMeasuredWidthPx } from '../../shared/lib/viewport';
import { m } from '../../shared/paraglide/messages.js';
import { POINT_RADIUS } from '../../shared/types';
import { YearAxis, ZebraLayer } from '../../shared/ui';
import { CURIOSITIES } from './curiosities';
import styles from './LandingPage.module.css';

// Matches the desktop broadsheet inner measure during SSR before ResizeObserver runs.
const FALLBACK_BAND_WIDTH_PX = 980;
const PANORAMA_START_YEAR = -800;
const PANORAMA_END_YEAR = 2025;
const PEOPLE_LANE_HEIGHT = 50;
const EVENTS_LANE_HEIGHT = 44;
const MIN_BAR_WIDTH_PX = 14;
const AXIS_EDGE_INSETS = { left: 8, right: 8 } as const;

interface PanoramaMark {
  slug: string;
  kind: 'person' | 'conflict' | 'milestone';
  startYear: number;
  endYear?: number;
  color: string;
}

// Sparse landmark specimen marks anchoring antiquity through the 20th century
// across all three lanes, combined with the 5 featured profiles below.
const LANDMARK_PANORAMA_MARKS: readonly PanoramaMark[] = [
  {
    slug: 'cleopatra',
    kind: 'person',
    startYear: -68,
    endYear: -29,
    color: DOMAIN_COLORS.institutions,
  },
  {
    slug: 'charlemagne',
    kind: 'person',
    startYear: 748,
    endYear: 814,
    color: DOMAIN_COLORS.institutions,
  },
  {
    slug: 'founding-of-baghdad',
    kind: 'milestone',
    startYear: 762,
    color: MILESTONE_CATEGORY_GROUP_COLORS['social-culture'],
  },
  {
    slug: 'leonardo-da-vinci',
    kind: 'person',
    startYear: 1452,
    endYear: 1519,
    color: DOMAIN_COLORS['science-technology'],
  },
  {
    slug: 'michelangelo',
    kind: 'person',
    startYear: 1475,
    endYear: 1564,
    color: DOMAIN_COLORS.arts,
  },
  {
    slug: 'french-revolution',
    kind: 'conflict',
    startYear: 1789,
    endYear: 1799,
    color: CONFLICT_COLOR,
  },
  {
    slug: 'periodic-table',
    kind: 'milestone',
    startYear: 1869,
    color: MILESTONE_CATEGORY_GROUP_COLORS['science-innovation'],
  },
  {
    slug: 'marie-curie',
    kind: 'person',
    startYear: 1867,
    endYear: 1934,
    color: DOMAIN_COLORS['science-technology'],
  },
  {
    slug: 'discovery-of-x-rays',
    kind: 'milestone',
    startYear: 1895,
    color: MILESTONE_CATEGORY_GROUP_COLORS['science-innovation'],
  },
  {
    slug: 'world-war-i',
    kind: 'conflict',
    startYear: 1914,
    endYear: 1918,
    color: CONFLICT_COLOR,
  },
  {
    slug: 'world-war-ii',
    kind: 'conflict',
    startYear: 1939,
    endYear: 1945,
    color: CONFLICT_COLOR,
  },
];

const PANORAMA_MARKS: readonly PanoramaMark[] = (() => {
  const bySlug = new Map<string, PanoramaMark>();
  for (const item of LANDMARK_PANORAMA_MARKS) {
    bySlug.set(item.slug, item);
  }
  for (const curiosity of CURIOSITIES) {
    for (const mark of curiosity.marks) {
      if (bySlug.has(mark.slug)) continue;
      bySlug.set(mark.slug, {
        slug: mark.slug,
        kind: mark.kind,
        startYear: mark.start.year,
        endYear: mark.end?.year,
        color: mark.color,
      });
    }
  }
  return [...bySlug.values()];
})();

function ArrowRight() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M4 10h11m-4.5-4.5L15 10l-4.5 4.5" />
    </svg>
  );
}

export interface PanoramicAxisBandProps {
  highlightedSlugs?: ReadonlySet<string>;
}

export function PanoramicAxisBand({
  highlightedSlugs,
}: PanoramicAxisBandProps = {}) {
  const stripRef = useRef<HTMLDivElement>(null);
  const measuredWidth = useMeasuredWidthPx(stripRef);
  const totalWidth = measuredWidth || FALLBACK_BAND_WIDTH_PX;
  const hasHighlight = Boolean(highlightedSlugs && highlightedSlugs.size > 0);

  const { xScale, peopleBars, eventMarks } = useMemo(() => {
    const scale = createLinearScale(
      [PANORAMA_START_YEAR, PANORAMA_END_YEAR],
      [0, totalWidth],
    );

    const people = PANORAMA_MARKS.filter((item) => item.kind === 'person')
      .slice()
      .sort((a, b) => a.startYear - b.startYear)
      .map((item, index) => {
        const rawX1 = scale(item.startYear);
        const rawX2 = scale(item.endYear ?? item.startYear);
        const x1 = Math.max(
          8,
          Math.min(totalWidth - MIN_BAR_WIDTH_PX - 8, rawX1),
        );
        const x2 = Math.min(
          totalWidth - 8,
          Math.max(x1 + MIN_BAR_WIDTH_PX, rawX2),
        );
        // Three generously spaced tracks so dense modern figures breathe clearly.
        const tracks = [37, 24, 11];
        const y = tracks[index % tracks.length] ?? 24;
        return { slug: item.slug, x1, x2, y, color: item.color };
      });

    const events = PANORAMA_MARKS.filter((item) => item.kind !== 'person')
      .slice()
      .sort((a, b) => a.startYear - b.startYear)
      .map((item, index) => {
        const rawX1 = scale(item.startYear);
        const y = index % 2 === 0 ? 14 : 30;
        if (item.endYear === undefined) {
          const cx = Math.max(8, Math.min(totalWidth - 8, rawX1));
          return {
            slug: item.slug,
            isPoint: true as const,
            cx,
            y,
            color: item.color,
          };
        }
        const rawX2 = scale(item.endYear);
        const x1 = Math.max(
          8,
          Math.min(totalWidth - MIN_BAR_WIDTH_PX - 8, rawX1),
        );
        const x2 = Math.min(
          totalWidth - 8,
          Math.max(x1 + MIN_BAR_WIDTH_PX, rawX2),
        );
        return {
          slug: item.slug,
          isPoint: false as const,
          x1,
          x2,
          y,
          color: item.color,
        };
      });

    return { xScale: scale, peopleBars: people, eventMarks: events };
  }, [totalWidth]);

  const markOpacityClass = (slug: string, baseClass: string | undefined) => {
    const base = baseClass ?? '';
    if (!hasHighlight) return base;
    return highlightedSlugs?.has(slug)
      ? `${base} ${styles.panoramaMarkHighlighted ?? ''}`.trim()
      : `${base} ${styles.panoramaMarkDimmed ?? ''}`.trim();
  };

  return (
    <aside
      className={styles.timelineBand}
      aria-labelledby="landing-timeline-callout-heading"
    >
      <div ref={stripRef} className={styles.panoramaStrip} aria-hidden="true">
        <div className={styles.zebraClip}>
          <ZebraLayer xScale={xScale} />
        </div>
        <svg
          width={totalWidth}
          height={PEOPLE_LANE_HEIGHT}
          className={styles.panoramaSvg}
          aria-hidden="true"
        >
          {peopleBars.map((bar) => {
            const isHighlighted = highlightedSlugs?.has(bar.slug) ?? false;
            return (
              <Fragment key={bar.slug}>
                {isHighlighted && (
                  <line
                    className={styles.panoramaHalo}
                    x1={bar.x1}
                    x2={bar.x2}
                    y1={bar.y}
                    y2={bar.y}
                    stroke="var(--color-selection-halo)"
                    strokeWidth={PERIOD_LINE_HEIGHT + 12}
                    strokeLinecap="round"
                  />
                )}
                <line
                  className={markOpacityClass(bar.slug, styles.markLine)}
                  data-highlighted={isHighlighted || undefined}
                  x1={bar.x1}
                  x2={bar.x2}
                  y1={bar.y}
                  y2={bar.y}
                  stroke={bar.color}
                  strokeWidth={PERIOD_LINE_HEIGHT}
                  strokeLinecap="round"
                />
              </Fragment>
            );
          })}
        </svg>
        <div className={styles.axisWrap}>
          <YearAxis
            xScale={xScale}
            visibleStartYear={PANORAMA_START_YEAR}
            visibleEndYear={PANORAMA_END_YEAR}
            edgeInsets={AXIS_EDGE_INSETS}
          />
        </div>
        <svg
          width={totalWidth}
          height={EVENTS_LANE_HEIGHT}
          className={styles.panoramaSvg}
          aria-hidden="true"
        >
          {eventMarks.map((mark) => {
            const isHighlighted = highlightedSlugs?.has(mark.slug) ?? false;
            return mark.isPoint ? (
              <Fragment key={mark.slug}>
                {isHighlighted && (
                  <circle
                    className={styles.panoramaHalo}
                    cx={mark.cx}
                    cy={mark.y}
                    r={POINT_RADIUS + 6}
                    fill="var(--color-selection-halo)"
                  />
                )}
                <circle
                  className={markOpacityClass(mark.slug, styles.markDot)}
                  data-highlighted={isHighlighted || undefined}
                  cx={mark.cx}
                  cy={mark.y}
                  r={POINT_RADIUS}
                  fill={mark.color}
                />
              </Fragment>
            ) : (
              <Fragment key={mark.slug}>
                {isHighlighted && (
                  <line
                    className={styles.panoramaHalo}
                    x1={mark.x1}
                    x2={mark.x2}
                    y1={mark.y}
                    y2={mark.y}
                    stroke="var(--color-selection-halo)"
                    strokeWidth={PERIOD_LINE_HEIGHT + 12}
                    strokeLinecap="round"
                  />
                )}
                <line
                  className={markOpacityClass(mark.slug, styles.markLine)}
                  data-highlighted={isHighlighted || undefined}
                  x1={mark.x1}
                  x2={mark.x2}
                  y1={mark.y}
                  y2={mark.y}
                  stroke={mark.color}
                  strokeWidth={PERIOD_LINE_HEIGHT}
                  strokeLinecap="round"
                />
              </Fragment>
            );
          })}
        </svg>
      </div>

      <div className={styles.timelineBandBody}>
        <div className={styles.timelineBandCopy}>
          <h2
            className={styles.timelineBandHeading}
            id="landing-timeline-callout-heading"
          >
            {m.landingTimelineCalloutHeading()}
          </h2>
          <p className={styles.timelineBandText}>
            {m.landingTimelineCalloutBody()}
          </p>
        </div>
        <a className={styles.timelineBandBtn} href={TIMELINE_HREF}>
          {m.landingTimelineCalloutCta()}
          <ArrowRight />
        </a>
      </div>
    </aside>
  );
}
