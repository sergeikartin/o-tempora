import { computeZebraStyles, type TimelineLinearScale } from '../config';
import styles from './ZebraLayer.module.css';

interface ZebraLayerProps {
  xScale: TimelineLinearScale;
}

/**
 * Full-height alternating zebra striping and 1px major-seam layer (25y/100y at
 * Reference Scale, stepping to coarser historical intervals on wide cutouts),
 * split into independently-phased BCE and CE bands at astronomical year 0.
 */
export function ZebraLayer({ xScale }: ZebraLayerProps) {
  const { totalWidth, bceStyle, ceStyle } = computeZebraStyles(xScale);
  return (
    <div
      className={styles.zebraLayer}
      style={{ width: totalWidth }}
      aria-hidden="true"
    >
      <div className={styles.zebraBand} style={bceStyle} />
      <div className={styles.zebraBand} style={ceStyle} />
    </div>
  );
}
