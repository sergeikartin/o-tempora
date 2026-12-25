import type { EntityDetails, Profile } from '@o-tempora/shared-types';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  defaultEntityContentStore,
  type EntityContentStore,
} from '../../../shared/api';
import {
  entityColor,
  LANE_FALLBACK_COLOR,
  type TimelineEntity,
} from '../../../shared/lib/entity';
import { getLocale } from '../../../shared/paraglide/runtime.js';

// What the panel renders of a Profile; its Connections are resolved against the
// loaded datasets into ResolvedConnection rows instead.
export type ProfileBody = Omit<Profile, 'connections'>;

export interface ResolvedConnection {
  slug: string;
  name: string;
  color: string;
  reason: string;
}

export type DetailPanelContentState =
  | { status: 'loading'; kind: 'profile' | 'details' }
  | { status: 'failed' }
  | {
      status: 'profile';
      profile: ProfileBody;
      color: string;
      connections: readonly ResolvedConnection[];
    }
  | { status: 'details'; details: EntityDetails | null };

type RawSettled =
  | { status: 'failed' }
  | { status: 'profile'; profile: Profile }
  | { status: 'details'; details: EntityDetails | null };

const EMPTY_SLUGS: readonly string[] = [];

export function useDetailPanelContent(
  selectedEntity: TimelineEntity | null,
  findBySlug: (slug: string) => TimelineEntity | null,
  store: EntityContentStore = defaultEntityContentStore,
): {
  content: DetailPanelContentState | undefined;
  retry: () => void;
  connectionSlugs: readonly string[];
} {
  const locale = getLocale();
  const slug = selectedEntity?.entity.slug ?? null;
  const kind = selectedEntity
    ? selectedEntity.entity.hasProfile
      ? 'profile'
      : 'details'
    : null;
  const key = kind && slug ? `${locale}/${kind}/${slug}` : null;

  const cachedProfile =
    kind === 'profile' && slug
      ? store.getCachedProfile(locale, slug)
      : undefined;
  const cachedDetails =
    kind === 'details' && slug
      ? store.getCachedDetails(locale, slug)
      : undefined;
  const hasCached =
    kind === 'profile'
      ? cachedProfile !== undefined
      : kind === 'details'
        ? cachedDetails !== undefined
        : false;

  const [attempt, setAttempt] = useState(0);
  const [settled, setSettled] = useState<{
    key: string;
    attempt: number;
    state: RawSettled;
  } | null>(null);

  const retry = useCallback(() => {
    setAttempt((n) => n + 1);
  }, []);

  useEffect(() => {
    if (!kind || !key || !slug || hasCached) return;
    let isCurrent = true;

    if (kind === 'profile') {
      store.loadProfile(locale, slug).then(
        (profile) => {
          if (isCurrent) {
            setSettled({ key, attempt, state: { status: 'profile', profile } });
          }
        },
        () => {
          if (isCurrent) {
            setSettled({ key, attempt, state: { status: 'failed' } });
          }
        },
      );
    } else {
      store.loadDetails(locale, slug).then(
        (details) => {
          if (isCurrent) {
            setSettled({ key, attempt, state: { status: 'details', details } });
          }
        },
        () => {
          if (isCurrent) {
            setSettled({ key, attempt, state: { status: 'failed' } });
          }
        },
      );
    }

    return () => {
      isCurrent = false;
    };
  }, [attempt, hasCached, key, kind, locale, slug, store]);

  const rawState:
    | RawSettled
    | { status: 'loading'; kind: 'profile' | 'details' }
    | undefined = useMemo(() => {
    if (!kind || !key || !slug) return undefined;
    if (kind === 'profile' && cachedProfile !== undefined) {
      return { status: 'profile', profile: cachedProfile };
    }
    if (kind === 'details' && cachedDetails !== undefined) {
      return { status: 'details', details: cachedDetails };
    }
    if (settled?.key === key && settled.attempt === attempt) {
      return settled.state;
    }
    return { status: 'loading', kind };
  }, [attempt, cachedDetails, cachedProfile, key, kind, settled, slug]);

  const content = useMemo<DetailPanelContentState | undefined>(() => {
    if (!rawState || !selectedEntity) return undefined;
    if (rawState.status !== 'profile') return rawState;
    const { connections: shipped, ...profile } = rawState.profile;
    const connections: ResolvedConnection[] = shipped.map((connection) => {
      const target = findBySlug(connection.slug);
      return {
        slug: connection.slug,
        name: connection.name,
        reason: connection.reason,
        color: target
          ? entityColor(target)
          : LANE_FALLBACK_COLOR[connection.lane],
      };
    });
    return {
      status: 'profile',
      profile,
      color: entityColor(selectedEntity),
      connections,
    };
  }, [rawState, selectedEntity, findBySlug]);

  const connectionSlugs = useMemo<readonly string[]>(() => {
    if (rawState?.status !== 'profile') return EMPTY_SLUGS;
    return rawState.profile.connections.map((c) => c.slug);
  }, [rawState]);

  return { content, retry, connectionSlugs };
}
