import type { Profile } from '@o-tempora/shared-types';

export { type BoldRun, parseBoldRuns } from '../../../shared/ui';

// What the panel renders of a Profile; its Connections are resolved against the
// loaded datasets into ResolvedConnection rows instead.
export type ProfileBody = Omit<Profile, 'connections'>;

export interface ResolvedConnection {
  slug: string;
  name: string;
  color: string;
  reason: string;
}

// A Key Moment dated as a span is drawn as a capsule, one dated to a moment
// as a dot: the timeline's own duration encoding.
export function isSpanDate(date: string): boolean {
  return /\d\s*[–-]\s*\d/.test(date);
}
