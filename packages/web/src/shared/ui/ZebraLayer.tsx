import type * as d3 from 'd3';
import { forwardRef } from 'react';
import { computeZebraStyles } from '../config';
import styles from './ZebraLayer.module.css';

interface ZebraLayerProps {
  xScale: d3.ScaleLinear<number, number>;
}

/**
 * Full-height 25-year zebra striping and 1px century-boundary seam layer,
 * split into independently-phased BCE and CE bands at astronomical year 0.
 */
export const ZebraLayer = forwardRef<HTMLDivElement, ZebraLayerProps>(
  function ZebraLayer({ xScale }, ref) {
    const { totalWidth, bceStyle, ceStyle } = computeZebraStyles(xScale);
    return (
      <div
        ref={ref}
        className={styles.zebraLayer}
        style={{ width: totalWidth }}
        aria-hidden="true"
      >
        <div className={styles.zebraBand} style={bceStyle} />
        <div className={styles.zebraBand} style={ceStyle} />
      </div>
    );
  },
);
