import type { ScaleLinear } from 'd3-scale';
import { select } from 'd3-selection';
import 'd3-transition';
import {
  forwardRef,
  memo,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  motionDurationMs,
  prefersReducedMotion,
} from '../../shared/lib/motion';
import { m } from '../../shared/paraglide/messages.js';
import type { Person } from '../../shared/types';
import {
  buildPersonLaneLayout,
  type PersonLayout,
  pinnedLabelX,
} from './map-to-items';
import {
  PERSON_MARK,
  renderMarksHtml,
  syncMarkJoin,
  syncSelectionHighlight,
} from './mark-renderer';
import type { LabelPinningHandle } from './options';
import styles from './PeopleLane.module.css';
import { usePinnedLabels } from './use-pinned-labels';

interface PeopleLaneProps {
  people: Person[];
  xScale: ScaleLinear<number, number>;
  personRowFor: (ids: string[]) => Map<string, number>;
  selectedIds?: readonly string[];
}

const NO_IDS: readonly string[] = [];
const PERSON_MARKS = [PERSON_MARK] as const;

const personLabelSelector = (id: string) => `.d3-name[data-entity-id="${id}"]`;
const writeLabelX = (label: SVGTextElement, x: number) =>
  label.setAttribute('x', `${x}`);

const PeopleLaneImpl = forwardRef<LabelPinningHandle, PeopleLaneProps>(
  function PeopleLane(
    { people, xScale, personRowFor, selectedIds = NO_IDS },
    ref,
  ) {
    const svgRef = useRef<SVGSVGElement>(null);
    const hasMountedRef = useRef(false);

    const { layout, totalHeight } = useMemo(
      () => buildPersonLaneLayout(people, xScale, personRowFor),
      [people, xScale, personRowFor],
    );
    const totalWidth = xScale.range()[1] ?? 0;

    const [initialPeopleHtmlProp] = useState(() => ({
      __html: renderMarksHtml(PERSON_MARK, layout, styles),
    }));
    const [initialSvgHeightPx] = useState(() => totalHeight);

    const { pinLabels, setItems: setPinnedLabelItems } =
      usePinnedLabels<PersonLayout>({
        svgRef,
        labelSelector: personLabelSelector,
        pinnedX: pinnedLabelX,
        writeX: writeLabelX,
      });

    useLayoutEffect(() => {
      if (!svgRef.current) return;
      const svg = select(svgRef.current);
      const durationMs = motionDurationMs('--motion-duration-base');

      if (hasMountedRef.current && !prefersReducedMotion()) {
        svg.transition().duration(durationMs).attr('height', totalHeight);
      } else {
        svg.interrupt().attr('height', totalHeight);
        hasMountedRef.current = true;
      }

      syncMarkJoin(svgRef.current, PERSON_MARK, layout, styles);
      setPinnedLabelItems(layout);
    }, [layout, totalHeight, setPinnedLabelItems]);

    useLayoutEffect(() => {
      if (!svgRef.current) return;
      syncSelectionHighlight(svgRef.current, PERSON_MARKS, styles, selectedIds);
    }, [selectedIds]);

    useImperativeHandle(
      ref,
      () => ({
        pinLabelsToViewport: pinLabels,
      }),
      [pinLabels],
    );

    return (
      <div className={styles.bottomAlign}>
        <svg
          ref={svgRef}
          width={totalWidth}
          height={initialSvgHeightPx}
          className={styles.svg}
          aria-label={m.peopleHeading()}
        >
          <g
            className="people"
            // biome-ignore lint/security/noDangerouslySetInnerHtml: initialPeopleHtmlProp is our own pure templater's output (mark-renderer.ts), not user input.
            dangerouslySetInnerHTML={initialPeopleHtmlProp}
          />
        </svg>
      </div>
    );
  },
);
export const PeopleLane = memo(PeopleLaneImpl);
