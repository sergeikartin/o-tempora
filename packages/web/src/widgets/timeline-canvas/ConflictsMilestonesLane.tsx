import * as d3 from 'd3';
import {
  forwardRef,
  memo,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { m } from '../../shared/paraglide/messages.js';
import type { ConflictEntry, Milestone } from '../../shared/types';
import styles from './ConflictsMilestonesLane.module.css';
import {
  buildRangeAndPointLayout,
  pinnedLabelX,
  type RangeLayout,
} from './map-to-items';
import {
  POINT_MARK,
  RANGE_MARK,
  renderMarksHtml,
  syncMarkJoin,
  syncSelectionHighlight,
  zoomCounterScaleSelector,
} from './mark-renderer';
import {
  type LabelPinningHandle,
  zoomAnimationCounterScaleAttr,
  zoomAnimationGroupTransformAttr,
} from './options';
import { usePinnedLabels } from './use-pinned-labels';

interface ConflictsMilestonesLaneProps {
  conflicts: ConflictEntry[];
  milestones: Milestone[];
  xScale: d3.ScaleLinear<number, number>;
  // Resolves visible ids to their permanent row, computed once against the full
  // unfiltered datasets (map-to-items.ts's computeRowAssignment), so rows are
  // stable across filter/zoom changes.
  eventsRowFor: (ids: string[]) => Map<string, number>;
  selectedIds?: readonly string[];
}

const NO_IDS: readonly string[] = [];
const EVENT_MARKS = [RANGE_MARK, POINT_MARK] as const;
const EVENT_ZOOM_TARGETS = zoomCounterScaleSelector(EVENT_MARKS);

const rangeLabelSelector = (id: string) =>
  `.d3-range-name[data-entity-id="${id}"]`;
const writeRangeLabelX = (label: SVGTextElement, x: number) => {
  label.setAttribute('x', `${x}`);
  for (const line of label.querySelectorAll('tspan'))
    line.setAttribute('x', `${x}`);
};

// Conflicts and Milestones share one below-marker row-stacking pass, so a
// Conflict and a Milestone of similar fame and time can share a row. That is
// meaningful because both use one 0-100 fame scale (the blended
// sitelinks+pageviews score, packages/data-pipeline/docs/adr/0010), unlike
// People's raw HPI. Row 0, the most famous row, is already at this lane's top,
// next to the Year Axis, so unlike PeopleLane no row inversion is needed.
//
// A range renders as a rounded-cap line and a point as a dot, the shape rule
// every lane uses, including for period-shaped Milestones (e.g. the Black
// Death), which get the same line treatment as a Conflict period. Conflicts
// use one flat color (CONFLICT_COLOR); Milestones keep their category palette,
// so color, not shape, tells a Conflict from a Milestone.
// memo: see PeopleLane; none of this component's props change on scroll ticks.
const ConflictsMilestonesLaneImpl = forwardRef<
  LabelPinningHandle,
  ConflictsMilestonesLaneProps
>(function ConflictsMilestonesLane(
  { conflicts, milestones, xScale, eventsRowFor, selectedIds = NO_IDS },
  ref,
) {
  const svgRef = useRef<SVGSVGElement>(null);
  // Caches the zoom tick loop's selectAll across a gesture's frames; the join
  // effect invalidates it (null).
  const zoomTargetsSelectionRef = useRef<d3.Selection<
    Element,
    unknown,
    SVGSVGElement,
    unknown
  > | null>(null);

  const { rangeLayout, pointLayout, totalHeight } = useMemo(
    () => buildRangeAndPointLayout(conflicts, milestones, xScale, eventsRowFor),
    [conflicts, milestones, xScale, eventsRowFor],
  );
  const totalWidth = xScale.range()[1] ?? 0;

  const { pinLabels, setItems: setPinnedLabelItems } =
    usePinnedLabels<RangeLayout>({
      svgRef,
      labelSelector: rangeLabelSelector,
      pinnedX: pinnedLabelX,
      writeX: writeRangeLabelX,
    });

  // Frozen at mount, whole `{ __html }` object included; see PeopleLane's
  // initialPeopleHtmlProp.
  const [initialRangesHtmlProp] = useState(() => ({
    __html: renderMarksHtml(RANGE_MARK, rangeLayout, styles),
  }));
  const [initialPointsHtmlProp] = useState(() => ({
    __html: renderMarksHtml(POINT_MARK, pointLayout, styles),
  }));

  // useLayoutEffect so an xScale change lands before paint (see PeopleLane).
  useLayoutEffect(() => {
    if (!svgRef.current) return;
    const svg = d3.select(svgRef.current);

    // The zoom animation's rAF loop writes transforms straight to g.zoomGroup and
    // every label/dot, bypassing React; reset them in the same effect that lands
    // the real geometry, so the commit is atomic (see PeopleLane).
    svg
      .select('g.zoomGroup')
      .attr('transform', null)
      .style('will-change', null);
    svg.selectAll(EVENT_ZOOM_TARGETS).attr('transform', null);
    zoomTargetsSelectionRef.current = null;

    // g.ranges and g.points children already exist on first run (rendered by
    // initialRangesHtmlProp / initialPointsHtmlProp) without bound data;
    // syncMarkJoin adopts them as `update` and drives both range and point joins
    // through the same interrupt + group-transform lifecycle.
    syncMarkJoin(svgRef.current, RANGE_MARK, rangeLayout, styles);
    syncMarkJoin(svgRef.current, POINT_MARK, pointLayout, styles);

    setPinnedLabelItems(rangeLayout);
  }, [rangeLayout, pointLayout, setPinnedLabelItems]);

  // A DOM class toggle independent of the joins (see PeopleLane). Lazily
  // creates halos for prerendered marks and toggles highlight classes across
  // both range and point marks.
  useLayoutEffect(() => {
    if (!svgRef.current) return;
    syncSelectionHighlight(svgRef.current, EVENT_MARKS, styles, selectedIds);
  }, [selectedIds]);

  // Called every frame by TimelineCanvas's single rAF driver (see options.ts's
  // ZoomAnimationTransform). The selectAll is queried once and cached in
  // zoomTargetsSelectionRef until the join effect invalidates it.
  useImperativeHandle(
    ref,
    () => ({
      pinLabelsToViewport: pinLabels,
      beginZoomAnimation() {
        if (!svgRef.current) return;
        d3.select(svgRef.current)
          .select('g.zoomGroup')
          .style('will-change', 'transform');
      },
      applyZoomTransform(transform) {
        if (!svgRef.current) return;
        const svg = d3.select(svgRef.current);
        svg
          .select('g.zoomGroup')
          .attr('transform', zoomAnimationGroupTransformAttr(transform));
        zoomTargetsSelectionRef.current ??= svg.selectAll<Element, unknown>(
          EVENT_ZOOM_TARGETS,
        );
        zoomTargetsSelectionRef.current.attr(
          'transform',
          zoomAnimationCounterScaleAttr(transform.sx),
        );
      },
    }),
    [pinLabels],
  );

  return (
    <svg
      ref={svgRef}
      width={totalWidth}
      height={totalHeight}
      className={styles.svg}
      role="img"
      aria-label={m.conflictsMilestonesHeading()}
    >
      <g className="zoomGroup">
        <g
          className="ranges"
          // biome-ignore lint/security/noDangerouslySetInnerHtml: initialRangesHtmlProp is our own pure templater's output (mark-renderer.ts), not user input — see PeopleLane's identical initialPeopleHtmlProp comment for why this exists at all.
          dangerouslySetInnerHTML={initialRangesHtmlProp}
        />
        <g
          className="points"
          // biome-ignore lint/security/noDangerouslySetInnerHtml: same as g.ranges above.
          dangerouslySetInnerHTML={initialPointsHtmlProp}
        />
      </g>
    </svg>
  );
});
export const ConflictsMilestonesLane = memo(ConflictsMilestonesLaneImpl);
