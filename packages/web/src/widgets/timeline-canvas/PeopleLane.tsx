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
import { motionDurationMs } from '../../shared/lib/motion';
import { m } from '../../shared/paraglide/messages.js';
import type { Person } from '../../shared/types';
import {
  buildPersonLayout,
  mapPeople,
  type PersonLayout,
  pinnedLabelX,
} from './map-to-items';
import {
  PERSON_MARK,
  renderMarksHtml,
  syncMarkJoin,
  syncSelectionHighlight,
} from './mark-renderer';
import { type LabelPinningHandle, personLaneHeight } from './options';
import styles from './PeopleLane.module.css';
import { usePinnedLabels } from './use-pinned-labels';

interface PeopleLaneProps {
  people: Person[];
  xScale: d3.ScaleLinear<number, number>;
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

    const items = useMemo(() => mapPeople(people), [people]);
    const rowOfPerson = useMemo(
      () => personRowFor(items.map((item) => item.id)),
      [items, personRowFor],
    );
    const rowCount =
      rowOfPerson.size > 0 ? Math.max(...rowOfPerson.values()) + 1 : 0;
    const totalHeight = personLaneHeight(rowCount);
    const totalWidth = xScale.range()[1] ?? 0;

    const layout: PersonLayout[] = useMemo(
      () => buildPersonLayout(people, xScale, personRowFor),
      [people, xScale, personRowFor],
    );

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
      const svg = d3.select(svgRef.current);
      const durationMs = motionDurationMs('--motion-duration-base');

      if (hasMountedRef.current) {
        svg.transition().duration(durationMs).attr('height', totalHeight);
      } else {
        svg.attr('height', totalHeight);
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
          role="img"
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
