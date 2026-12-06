import type {
  ConflictEntry,
  Milestone,
  Person,
  Profile,
  ProfileConnection,
} from '@o-tempora/shared-types';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useFameScoreFilters } from '../features/filter-by-fame-score';
import type { SearchResult } from '../features/search-timeline-entities';
import { useSelection } from '../features/select-timeline-entity';
import {
  DETAIL_LEVELS,
  type DetailLevel,
  switchLanguageHref,
} from '../shared/config';
import {
  entitySpan,
  type SelectedEntityRef,
  type SelectionMember,
  spanYears,
} from '../shared/lib/entity';
import { trackEvent } from '../shared/lib/track-event';
import { type DetailPanelEntity, loadProfile } from '../widgets/detail-panel';
import type { ArrivalFit } from '../widgets/timeline-canvas';
import type { LocaleDatasets } from './locale-datasets';
import { hasShippedProfile } from './profile-slugs';
import { useDetailLevelDatasets } from './use-detail-level-datasets';

const EMPTY_DATASETS: LocaleDatasets = {
  people: [],
  conflicts: [],
  milestones: [],
};

function appendUnique<T extends { slug: string }>(
  existing: T[],
  incoming: T[],
): T[] {
  if (incoming.length === 0) return existing;
  const seen = new Set(existing.map((item) => item.slug));
  const additions = incoming.filter((item) => {
    if (seen.has(item.slug)) return false;
    seen.add(item.slug);
    return true;
  });
  return additions.length === 0 ? existing : existing.concat(additions);
}

function extractSubjectEntry(profile: Profile): LocaleDatasets {
  if (!profile.subject) return EMPTY_DATASETS;
  const { lane, entry } = profile.subject;
  if (lane === 'people') return { ...EMPTY_DATASETS, people: [entry] };
  if (lane === 'conflicts') return { ...EMPTY_DATASETS, conflicts: [entry] };
  return { ...EMPTY_DATASETS, milestones: [entry] };
}

// Hydrates mark-only Connection records strictly for timeline rendering/filtering.
// These stubs never enter `datasets` (the full detail-panel store).
export function connectionMarksToDatasets(
  connections: readonly ProfileConnection[],
): LocaleDatasets {
  const people: Person[] = [];
  const conflicts: ConflictEntry[] = [];
  const milestones: Milestone[] = [];
  for (const { slug, name, lane, mark } of connections) {
    if (!mark) continue;
    const base = { ...mark, slug, name, tagline: '', wikipediaUrl: '' };
    if (lane === 'people') people.push(base as Person);
    else if (lane === 'conflicts') conflicts.push(base as ConflictEntry);
    else milestones.push(base as Milestone);
  }
  return { people, conflicts, milestones };
}

function findEntity(
  datasets: LocaleDatasets,
  query: { slug: string } | SelectedEntityRef,
): DetailPanelEntity | null {
  const entityType = 'slug' in query ? undefined : query.entityType;
  const matches = (entity: { id: string; slug: string }) =>
    'slug' in query ? entity.slug === query.slug : entity.id === query.id;
  if (!entityType || entityType === 'person') {
    const entity = datasets.people.find(matches);
    if (entity) return { entityType: 'person', entity };
  }
  if (!entityType || entityType === 'conflict') {
    const entity = datasets.conflicts.find(matches);
    if (entity) return { entityType: 'conflict', entity };
  }
  if (!entityType || entityType === 'milestone') {
    const entity = datasets.milestones.find(matches);
    if (entity) return { entityType: 'milestone', entity };
  }
  return null;
}

type ViewportMove =
  | { kind: 'pan'; target: SelectedEntityRef }
  | { kind: 'fit'; target: ArrivalFit };

export function useSelectionNavigation(base: LocaleDatasets) {
  const {
    datasets: chunkDatasets,
    loadingLevelIds,
    failedLevelIds,
    requestLevel,
  } = useDetailLevelDatasets(base);
  const [profileDatasets, setProfileDatasets] =
    useState<LocaleDatasets>(EMPTY_DATASETS);
  const [failedProfileSlugs, setFailedProfileSlugs] = useState<
    ReadonlySet<string>
  >(() => new Set());
  const inflightProfileSlugs = useRef<Set<string>>(new Set());

  const { values: fameScoreValues, level, setLevel } = useFameScoreFilters();
  const {
    member,
    anchor,
    pending,
    replace,
    follow,
    openLink,
    clear,
    requestConnection,
    requestSearch,
    cancelPending,
  } = useSelection();
  const [move, setMove] = useState<ViewportMove | null>(null);
  const [searchOpenFailed, setSearchOpenFailed] = useState(false);

  const registerProfile = useCallback((profile: Profile) => {
    const extracted = extractSubjectEntry(profile);
    if (
      extracted.people.length === 0 &&
      extracted.conflicts.length === 0 &&
      extracted.milestones.length === 0
    ) {
      return;
    }
    setProfileDatasets((current) => {
      const people = appendUnique(current.people, extracted.people);
      const conflicts = appendUnique(current.conflicts, extracted.conflicts);
      const milestones = appendUnique(current.milestones, extracted.milestones);
      if (
        people === current.people &&
        conflicts === current.conflicts &&
        milestones === current.milestones
      ) {
        return current;
      }
      return { people, conflicts, milestones };
    });
  }, []);

  const datasets = useMemo<LocaleDatasets>(
    () => ({
      people: appendUnique(chunkDatasets.people, profileDatasets.people),
      conflicts: appendUnique(
        chunkDatasets.conflicts,
        profileDatasets.conflicts,
      ),
      milestones: appendUnique(
        chunkDatasets.milestones,
        profileDatasets.milestones,
      ),
    }),
    [chunkDatasets, profileDatasets],
  );

  const selectDetailLevel = useCallback(
    (nextLevel: DetailLevel) => {
      requestLevel(nextLevel.id);
      setLevel(nextLevel);
    },
    [requestLevel, setLevel],
  );
  const findBySlug = useCallback(
    (slug: string) => findEntity(datasets, { slug }),
    [datasets],
  );
  const selectedEntity = useMemo(
    () => (member ? findEntity(datasets, member.ref) : null),
    [datasets, member],
  );

  useEffect(() => {
    if (!pending) return;
    const target = findBySlug(pending.slug);
    if (!target) {
      if (
        hasShippedProfile(pending.slug) &&
        !failedProfileSlugs.has(pending.slug)
      ) {
        if (!inflightProfileSlugs.current.has(pending.slug)) {
          const slug = pending.slug;
          inflightProfileSlugs.current.add(slug);
          loadProfile(slug).then(
            (profile) => {
              inflightProfileSlugs.current.delete(slug);
              if (profile.subject) {
                registerProfile(profile);
              } else {
                setFailedProfileSlugs((prev) => new Set(prev).add(slug));
              }
            },
            () => {
              inflightProfileSlugs.current.delete(slug);
              setFailedProfileSlugs((prev) => new Set(prev).add(slug));
            },
          );
        }
        return;
      }
      if (pending.via === 'search') {
        const requiredIndex = DETAIL_LEVELS.findIndex(
          ({ id }) => id === pending.detailLevel,
        );
        const stillUnloaded = (ids: typeof loadingLevelIds) =>
          DETAIL_LEVELS.slice(0, requiredIndex + 1).some(({ id }) =>
            ids.includes(id),
          );
        if (stillUnloaded(failedLevelIds)) {
          cancelPending();
          setSearchOpenFailed(true);
          return;
        }
        if (stillUnloaded(loadingLevelIds)) {
          requestLevel(pending.detailLevel);
          return;
        }
        cancelPending();
        setSearchOpenFailed(true);
        return;
      }
      const nextLevel = loadingLevelIds[0];
      if (nextLevel) requestLevel(nextLevel);
      else if (pending.via === 'link') clear();
      else cancelPending();
      return;
    }

    const selection: SelectionMember = {
      ref: { id: target.entity.id, entityType: target.entityType },
      slug: target.entity.slug,
    };
    if (pending.via === 'link') {
      openLink(selection);
      setMove({
        kind: 'fit',
        target: {
          years: spanYears(entitySpan(target.entity)),
          entity: selection.ref,
        },
      });
    } else {
      if (pending.via === 'search') {
        replace(selection);
        trackEvent('search_jump', { entityType: target.entityType });
      } else {
        follow(selection);
      }
      setMove({ kind: 'pan', target: selection.ref });
    }
  }, [
    pending,
    findBySlug,
    loadingLevelIds,
    failedLevelIds,
    failedProfileSlugs,
    requestLevel,
    registerProfile,
    openLink,
    follow,
    replace,
    clear,
    cancelPending,
  ]);

  const openMark = useCallback(
    (ref: SelectedEntityRef, fallbackMarks?: LocaleDatasets) => {
      const target = findEntity(datasets, ref);
      if (target) {
        replace({ ref, slug: target.entity.slug });
        return;
      }
      const stub = fallbackMarks && findEntity(fallbackMarks, ref);
      if (stub) requestConnection(stub.entity.slug);
    },
    [datasets, replace, requestConnection],
  );

  const openSearchResult = useCallback(
    ({ slug, detailLevel }: SearchResult) => {
      setSearchOpenFailed(false);
      requestSearch(slug, detailLevel);
    },
    [requestSearch],
  );

  return {
    datasets,
    detailLevel: level,
    fameScoreValues,
    loadingLevelIds,
    selectDetailLevel: (nextLevel: DetailLevel) => {
      if (pending?.via === 'search') cancelPending();
      selectDetailLevel(nextLevel);
    },
    registerProfile,
    selectedEntity,
    selectedRef: member?.ref ?? null,
    anchor,
    findBySlug,
    siblingLocaleHref: switchLanguageHref(
      (pending?.via === 'link' ? pending.slug : member?.slug) ?? null,
    ),
    openMark,
    openSearchResult,
    isOpeningSearchResult: pending?.via === 'search',
    searchOpenFailed,
    clearSearchOpenError: () => setSearchOpenFailed(false),
    openConnection: requestConnection,
    close: clear,
    panTarget: move?.kind === 'pan' ? move.target : null,
    arrivalFit: move?.kind === 'fit' ? move.target : null,
  };
}
