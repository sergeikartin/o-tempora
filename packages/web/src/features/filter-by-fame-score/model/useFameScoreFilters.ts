import { useState } from 'react';
import {
  DEFAULT_DETAIL_LEVEL,
  type DetailLevel,
  type FameScoreLane,
} from '../../../shared/config';
import { trackEvent } from '../../../shared/lib/track-event';

export type { FameScoreLane };

export function useFameScoreFilters() {
  const [level, setLevelState] = useState<DetailLevel>(DEFAULT_DETAIL_LEVEL);

  function setLevel(nextLevel: DetailLevel) {
    setLevelState(nextLevel);
    trackEvent('data_depth_change', { level: nextLevel.id });
  }

  return { values: level.values, level, setLevel };
}
