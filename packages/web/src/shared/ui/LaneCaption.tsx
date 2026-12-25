import styles from './LaneCaption.module.css';

interface LaneCaptionProps {
  label: string;
  /**
   * `sticky` pins against both horizontal scroll and vertical lane overflow
   * inside a `container-type: size` lane (TimelineCanvas); `absolute` fills
   * a fixed-width cutout lane's left edge (ProfileTimeline, CuriosityFigure).
   */
  positioning?: 'sticky' | 'absolute';
}

export function LaneCaption({
  label,
  positioning = 'absolute',
}: LaneCaptionProps) {
  return (
    <div
      className={`${styles.laneCaption} ${positioning === 'sticky' ? styles.sticky : styles.absolute}`}
      aria-hidden="true"
    >
      <span className={styles.text}>{label}</span>
    </div>
  );
}
