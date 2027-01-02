import type { ScaleLinear } from 'd3-scale';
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
import type { HistoricalEvent } from '../../shared/types';
import styles from './EventsLane.module.css';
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
} from './mark-renderer';
import type { LabelPinningHandle } from './options';
import { usePinnedLabels } from './use-pinned-labels';

interface EventsLaneProps {
  events: HistoricalEvent[];
  xScale: ScaleLinear<number, number>;
  eventsRowFor: (ids: string[]) => Map<string, number>;
  selectedIds?: readonly string[];
}

const NO_IDS: readonly string[] = [];
const EVENT_MARKS = [RANGE_MARK, POINT_MARK] as const;

const rangeLabelSelector = (id: string) =>
  `.d3-range-name[data-entity-id="${id}"]`;
const writeRangeLabelX = (label: SVGTextElement, x: number) => {
  label.setAttribute('x', `${x}`);
  for (const line of label.querySelectorAll('tspan'))
    line.setAttribute('x', `${x}`);
};

const EventsLaneImpl = forwardRef<LabelPinningHandle, EventsLaneProps>(
  function EventsLane(
    { events, xScale, eventsRowFor, selectedIds = NO_IDS },
    ref,
  ) {
    const svgRef = useRef<SVGSVGElement>(null);

    const { rangeLayout, pointLayout, totalHeight } = useMemo(
      () => buildRangeAndPointLayout(events, xScale, eventsRowFor),
      [events, xScale, eventsRowFor],
    );
    const totalWidth = xScale.range()[1] ?? 0;

    const { pinLabels, setItems: setPinnedLabelItems } =
      usePinnedLabels<RangeLayout>({
        svgRef,
        labelSelector: rangeLabelSelector,
        pinnedX: pinnedLabelX,
        writeX: writeRangeLabelX,
      });

    const [initialRangesHtmlProp] = useState(() => ({
      __html: renderMarksHtml(RANGE_MARK, rangeLayout, styles),
    }));
    const [initialPointsHtmlProp] = useState(() => ({
      __html: renderMarksHtml(POINT_MARK, pointLayout, styles),
    }));

    useLayoutEffect(() => {
      if (!svgRef.current) return;
      syncMarkJoin(svgRef.current, RANGE_MARK, rangeLayout, styles);
      syncMarkJoin(svgRef.current, POINT_MARK, pointLayout, styles);
      setPinnedLabelItems(rangeLayout);
    }, [rangeLayout, pointLayout, setPinnedLabelItems]);

    useLayoutEffect(() => {
      if (!svgRef.current) return;
      syncSelectionHighlight(svgRef.current, EVENT_MARKS, styles, selectedIds);
    }, [selectedIds]);

    useImperativeHandle(
      ref,
      () => ({
        pinLabelsToViewport: pinLabels,
      }),
      [pinLabels],
    );

    return (
      <svg
        ref={svgRef}
        width={totalWidth}
        height={totalHeight}
        className={styles.svg}
        aria-label={m.eventsHeading()}
      >
        <g
          className="ranges"
          // biome-ignore lint/security/noDangerouslySetInnerHtml: initialRangesHtmlProp is our own pure templater's output (mark-renderer.ts), not user input.
          dangerouslySetInnerHTML={initialRangesHtmlProp}
        />
        <g
          className="points"
          // biome-ignore lint/security/noDangerouslySetInnerHtml: same as g.ranges above.
          dangerouslySetInnerHTML={initialPointsHtmlProp}
        />
      </svg>
    );
  },
);
export const EventsLane = memo(EventsLaneImpl);
