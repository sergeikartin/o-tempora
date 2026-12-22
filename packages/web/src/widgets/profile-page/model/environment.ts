import {
  type ConflictEntry,
  type MarkDataset,
  MILESTONE_CATEGORY_TO_GROUP,
  type Milestone,
  type MilestoneCategoryGroup,
  type OccupationDomain,
  type Person,
  type Profile,
  type ProfileConnection,
  type Region,
} from '@o-tempora/shared-types';
import {
  CONFLICT_COLOR,
  DOMAIN_COLORS,
  DOMAIN_LABELS,
  MILESTONE_CATEGORY_GROUP_COLORS,
  MILESTONE_CATEGORY_GROUP_LABELS,
} from '../../../shared/config';
import { formatYear, formatYearRange, today } from '../../../shared/lib/date';
import { m } from '../../../shared/paraglide/messages.js';

export type ProfileSubjectEntity =
  | { entityType: 'person'; entity: Person }
  | { entityType: 'conflict'; entity: ConflictEntry }
  | { entityType: 'milestone'; entity: Milestone };

export type GenerationBucket = 'elders' | 'peers' | 'rising';
export type GeoScope = 'all' | 'nearby';
export type PeerScope = 'all' | 'profiled';
export type EventFilterMode = 'relevant' | 'connected' | 'nearby' | 'all';

const MIN_EVENT_WINDOW_YEARS = 30;
const MAX_PERSON_MOMENT_OVERFLOW_YEARS = 15;

export interface ParsedKeyMoment {
  index: number;
  date: string;
  title: string;
  text: string;
  sourceUrl?: string;
  startYear: number | null;
  endYear: number | null;
  ageLabel: string | null;
  isSpan: boolean;
}

export interface InlineConnectionMeta {
  direction: 'outgoing' | 'incoming' | 'both';
  reason: string;
  incomingReason?: string;
}

export interface ContemporaryPerson {
  person: Person;
  birthYear: number;
  deathYear: number;
  isLiving: boolean;
  overlapStart: number;
  overlapEnd: number;
  overlapYears: number;
  ageDiff: number;
  generation: GenerationBucket;
  isNearby: boolean;
  hasProfile: boolean;
  color: string;
  spanLabel: string;
  overlapAgeLabel: string | null;
  connection?: InlineConnectionMeta;
}

export interface LifetimeEvent {
  id: string;
  slug: string;
  name: string;
  tagline: string;
  kind: 'conflict' | 'milestone';
  parentId?: string;
  isSubConflict: boolean;
  milestoneGroup?: MilestoneCategoryGroup;
  fameScore: number;
  relevanceScore: number;
  regionTags: Region[];
  startYear: number;
  endYear: number;
  isPoint: boolean;
  ageLabel: string | null;
  dateLabel: string;
  isNearby: boolean;
  hasProfile: boolean;
  color: string;
  connection?: InlineConnectionMeta;
}

export interface ConnectedEntityItem {
  slug: string;
  name: string;
  tagline: string;
  lane: 'people' | 'conflicts' | 'milestones';
  direction: 'outgoing' | 'incoming' | 'both';
  reason: string;
  incomingReason?: string;
  color: string;
  hasProfile: boolean;
  occupationDomain?: OccupationDomain;
  relationToLife: 'before' | 'during' | 'after';
  spanLabel: string;
  startYear: number | null;
  endYear: number | null;
  isPoint: boolean;
  ageLabel: string | null;
}

export interface ProfileEnvironment {
  subjectType: ProfileSubjectEntity['entityType'];
  subject: Person | ConflictEntry | Milestone;
  categoryLabel: string;
  birthYear: number;
  deathYear: number;
  timelineStartYear: number;
  timelineEndYear: number;
  lifespanYears: number;
  isPoint: boolean;
  isLiving: boolean;
  spanLabel: string;
  color: string;
  keyMoments: ParsedKeyMoment[];
  contemporaries: ContemporaryPerson[];
  events: LifetimeEvent[];
  connections: {
    before: ConnectedEntityItem[];
    during: ConnectedEntityItem[];
    after: ConnectedEntityItem[];
    peopleBefore: ConnectedEntityItem[];
    peopleAfter: ConnectedEntityItem[];
    all: ConnectedEntityItem[];
  };
}

/** @deprecated Use ProfileEnvironment */
export type PersonEnvironment = ProfileEnvironment;

function entityYearBounds(entity: Person | ConflictEntry | Milestone): {
  start: number;
  end: number;
  isPoint: boolean;
  isOngoing: boolean;
} {
  const currentYear = today();
  if ('lifespan' in entity) {
    return {
      start: entity.lifespan.start.year,
      end: entity.lifespan.end ? entity.lifespan.end.year : currentYear,
      isPoint: false,
      isOngoing: !entity.lifespan.end,
    };
  }
  if ('period' in entity) {
    return {
      start: entity.period.start.year,
      end: entity.period.end ? entity.period.end.year : currentYear,
      isPoint: false,
      isOngoing: !entity.period.end,
    };
  }
  return {
    start: entity.at.year,
    end: entity.at.year,
    isPoint: true,
    isOngoing: false,
  };
}

function formatAgeSpan(startAge: number, endAge: number): string {
  const s = Math.max(0, Math.round(startAge));
  const e = Math.max(0, Math.round(endAge));
  return s === e
    ? m.profileAgeSingle({ age: s })
    : m.profileAgeRange({ start: s, end: e });
}

function formatEntitySpan(entity: Person | ConflictEntry | Milestone): string {
  if ('lifespan' in entity) {
    return entity.lifespan.end
      ? formatYearRange(entity.lifespan.start.year, entity.lifespan.end.year)
      : `${formatYear(entity.lifespan.start.year)}–`;
  }
  if ('period' in entity) {
    return entity.period.end
      ? formatYearRange(entity.period.start.year, entity.period.end.year)
      : `${formatYear(entity.period.start.year)}–`;
  }
  return formatYear(entity.at.year);
}

function sharesRegion(
  subjectRegions: ReadonlySet<Region>,
  otherRegions: readonly Region[],
): boolean {
  if (subjectRegions.size === 0 || otherRegions.length === 0) return false;
  return otherRegions.some((r) => subjectRegions.has(r));
}

function domainAffinityBonus(
  subjectDomain: OccupationDomain | undefined,
  eventKind: 'conflict' | 'milestone',
  milestoneGroup?: MilestoneCategoryGroup,
): number {
  if (!subjectDomain) return 0;
  if (eventKind === 'conflict') {
    return subjectDomain === 'institutions' || subjectDomain === 'public-figure'
      ? 6
      : 0;
  }
  if (
    milestoneGroup === 'science-innovation' &&
    (subjectDomain === 'science-technology' || subjectDomain === 'exploration')
  ) {
    return 6;
  }
  if (
    milestoneGroup === 'social-culture' &&
    (subjectDomain === 'arts' ||
      subjectDomain === 'humanities' ||
      subjectDomain === 'public-figure')
  ) {
    return 6;
  }
  return 0;
}

export function stripTrailingYears(tagline: string): string {
  return tagline.replace(/\s*\([^)]*\d{3,4}[^)]*\)\s*$/, '').trim();
}

export function buildProfileEnvironment(
  subjectRef: ProfileSubjectEntity,
  profile: Profile,
  dataset: MarkDataset,
): ProfileEnvironment {
  const currentYear = today();
  const { entityType: subjectType, entity: subject } = subjectRef;
  const isPerson = subjectType === 'person';
  const subjectBounds = entityYearBounds(subject);
  const startYear = subjectBounds.start;
  const endYear = subjectBounds.end;
  const isPoint = subjectBounds.isPoint;
  const isLiving = subjectBounds.isOngoing;
  const lifespanYears = Math.max(0, endYear - startYear);
  const subjectRegions = new Set<Region>(subject.regionTags);

  const subjectDomain =
    subjectType === 'person' ? subjectRef.entity.occupationDomain : undefined;
  const color =
    subjectType === 'person'
      ? DOMAIN_COLORS[subjectRef.entity.occupationDomain]
      : subjectType === 'conflict'
        ? CONFLICT_COLOR
        : MILESTONE_CATEGORY_GROUP_COLORS[
            MILESTONE_CATEGORY_TO_GROUP[subjectRef.entity.category]
          ];
  const categoryLabel =
    subjectType === 'person'
      ? DOMAIN_LABELS[subjectRef.entity.occupationDomain]
      : subjectType === 'conflict'
        ? m.profileEventConflict()
        : MILESTONE_CATEGORY_GROUP_LABELS[
            MILESTONE_CATEGORY_TO_GROUP[subjectRef.entity.category]
          ];

  // Index all entities by slug for connection/backlink lookup.
  const personBySlug = new Map<string, Person>();
  for (const p of dataset.people) personBySlug.set(p.slug, p);
  const conflictBySlug = new Map<string, ConflictEntry>();
  for (const c of dataset.conflicts) conflictBySlug.set(c.slug, c);
  const milestoneBySlug = new Map<string, Milestone>();
  for (const ms of dataset.milestones) milestoneBySlug.set(ms.slug, ms);

  // Merge outgoing connections and precomputed incoming backlinks.
  const connMap = new Map<string, InlineConnectionMeta>();
  const connOrder: string[] = [];
  const registerConnection = (
    entry: ProfileConnection,
    kind: 'outgoing' | 'incoming',
  ) => {
    if (entry.slug === subject.slug) return;
    const existing = connMap.get(entry.slug);
    if (!existing) {
      connOrder.push(entry.slug);
      connMap.set(entry.slug, {
        direction: kind,
        reason: entry.reason,
      });
    } else if (existing.direction !== kind && existing.direction !== 'both') {
      connMap.set(entry.slug, {
        direction: 'both',
        reason: kind === 'outgoing' ? entry.reason : existing.reason,
        incomingReason: kind === 'incoming' ? entry.reason : existing.reason,
      });
    }
  };
  for (const c of profile.connections) registerConnection(c, 'outgoing');
  for (const b of profile.backlinks ?? []) registerConnection(b, 'incoming');

  // Key Moments using build-time structured astronomical years.
  const keyMoments: ParsedKeyMoment[] = profile.keyMoments.map(
    (moment, index) => {
      const mStart = moment.startYear ?? null;
      const mEnd = moment.endYear ?? mStart;
      const isSpan = mStart !== null && mEnd !== null && mEnd > mStart;
      const isDuringLife =
        isPerson &&
        mStart !== null &&
        mEnd !== null &&
        mStart <= endYear &&
        mEnd >= startYear;
      const ageLabel =
        isDuringLife && mStart !== null && mEnd !== null
          ? formatAgeSpan(
              Math.max(startYear, mStart) - startYear,
              Math.min(endYear, mEnd) - startYear,
            )
          : null;

      return {
        index,
        date: moment.date,
        title: moment.title,
        text: moment.text,
        sourceUrl: moment.sourceUrl,
        startYear: mStart,
        endYear: mEnd,
        ageLabel,
        isSpan,
      };
    },
  );

  // Compute contextual timeline window.
  // For People: lifespan, expanded only for moments near the lifespan so
  // far-posthumous legacy moments (e.g. a rediscovery centuries later) don't
  // crush the person's actual life onto a tiny sliver of the axis.
  // For Conflicts & Milestones: span + dated moments, widened to at least
  // MIN_EVENT_WINDOW_YEARS centered on the event so point-in-time Milestones
  // and short Conflicts have a readable contextual timeline.
  let timelineStartYear = startYear;
  let timelineEndYear = endYear;
  for (const km of keyMoments) {
    if (
      km.startYear !== null &&
      (!isPerson ||
        km.startYear >= startYear - MAX_PERSON_MOMENT_OVERFLOW_YEARS)
    ) {
      timelineStartYear = Math.min(timelineStartYear, km.startYear);
    }
    if (
      km.endYear !== null &&
      (!isPerson || km.endYear <= endYear + MAX_PERSON_MOMENT_OVERFLOW_YEARS)
    ) {
      timelineEndYear = Math.max(timelineEndYear, km.endYear);
    }
  }
  if (
    !isPerson &&
    timelineEndYear - timelineStartYear < MIN_EVENT_WINDOW_YEARS
  ) {
    const mid = (timelineStartYear + timelineEndYear) / 2;
    const half = MIN_EVENT_WINDOW_YEARS / 2;
    timelineStartYear = Math.floor(mid - half);
    timelineEndYear = Math.min(currentYear, Math.ceil(mid + half));
    if (timelineEndYear - timelineStartYear < MIN_EVENT_WINDOW_YEARS) {
      timelineStartYear = timelineEndYear - MIN_EVENT_WINDOW_YEARS;
    }
  }

  // Contemporaries / People Alive Then (overlapping the subject's own span).
  const contemporaries: ContemporaryPerson[] = [];
  for (const person of dataset.people) {
    if (person.id === subject.id || person.slug === subject.slug) continue;
    const pBirth = person.lifespan.start.year;
    const pLiving = !person.lifespan.end;
    const pDeath = person.lifespan.end ? person.lifespan.end.year : currentYear;
    if (pDeath < startYear || pBirth > endYear) continue;

    const overlapStart = Math.max(startYear, pBirth);
    const overlapEnd = Math.min(endYear, pDeath);
    const overlapYears = Math.max(0, overlapEnd - overlapStart);
    const ageDiff = pBirth - startYear;
    const generation: GenerationBucket =
      ageDiff <= -15 ? 'elders' : ageDiff >= 15 ? 'rising' : 'peers';

    contemporaries.push({
      person,
      birthYear: pBirth,
      deathYear: pDeath,
      isLiving: pLiving,
      overlapStart,
      overlapEnd,
      overlapYears,
      ageDiff,
      generation,
      isNearby: sharesRegion(subjectRegions, person.regionTags),
      hasProfile: Boolean(person.hasProfile),
      color: DOMAIN_COLORS[person.occupationDomain],
      spanLabel: formatEntitySpan(person),
      overlapAgeLabel: isPerson
        ? formatAgeSpan(overlapStart - startYear, overlapEnd - startYear)
        : null,
      connection: connMap.get(person.slug),
    });
  }

  // World Events overlapping the contextual timeline window (excluding self).
  const eventsWindowStart = isPerson ? startYear : timelineStartYear;
  const eventsWindowEnd = isPerson ? endYear : timelineEndYear;

  const events: LifetimeEvent[] = [];
  for (const conflict of dataset.conflicts) {
    if (conflict.id === subject.id || conflict.slug === subject.slug) continue;
    const bounds = entityYearBounds(conflict);
    const isSubConflict =
      subjectType === 'conflict' && conflict.parentId === subject.id;
    if (
      !isSubConflict &&
      (bounds.end < eventsWindowStart || bounds.start > eventsWindowEnd)
    ) {
      continue;
    }
    const overlapStart = Math.max(startYear, bounds.start);
    const overlapEnd = Math.min(endYear, bounds.end);
    const isNearby = sharesRegion(subjectRegions, conflict.regionTags);
    const connection = connMap.get(conflict.slug);
    const relevanceScore =
      conflict.fameScore +
      (isNearby ? 10 : 0) +
      domainAffinityBonus(subjectDomain, 'conflict') +
      (isSubConflict ? 35 : 0) +
      (connection ? 50 : 0);

    events.push({
      id: conflict.id,
      slug: conflict.slug,
      name: conflict.name,
      tagline: conflict.tagline,
      kind: 'conflict',
      parentId: conflict.parentId,
      isSubConflict,
      fameScore: conflict.fameScore,
      relevanceScore,
      regionTags: conflict.regionTags,
      startYear: bounds.start,
      endYear: bounds.end,
      isPoint: bounds.isPoint,
      ageLabel: isPerson
        ? formatAgeSpan(overlapStart - startYear, overlapEnd - startYear)
        : null,
      dateLabel: formatEntitySpan(conflict),
      isNearby,
      hasProfile: Boolean(conflict.hasProfile),
      color: CONFLICT_COLOR,
      connection,
    });
  }

  for (const milestone of dataset.milestones) {
    if (milestone.id === subject.id || milestone.slug === subject.slug) {
      continue;
    }
    const bounds = entityYearBounds(milestone);
    if (bounds.end < eventsWindowStart || bounds.start > eventsWindowEnd) {
      continue;
    }
    const overlapStart = Math.max(startYear, bounds.start);
    const overlapEnd = Math.min(endYear, bounds.end);
    const isNearby = sharesRegion(subjectRegions, milestone.regionTags);
    const milestoneGroup = MILESTONE_CATEGORY_TO_GROUP[milestone.category];
    const connection = connMap.get(milestone.slug);
    const relevanceScore =
      milestone.fameScore +
      (isNearby ? 10 : 0) +
      domainAffinityBonus(subjectDomain, 'milestone', milestoneGroup) +
      (connection ? 50 : 0);

    events.push({
      id: milestone.id,
      slug: milestone.slug,
      name: milestone.name,
      tagline: milestone.tagline,
      kind: 'milestone',
      isSubConflict: false,
      milestoneGroup,
      fameScore: milestone.fameScore,
      relevanceScore,
      regionTags: milestone.regionTags,
      startYear: bounds.start,
      endYear: bounds.end,
      isPoint: bounds.isPoint,
      ageLabel: isPerson
        ? formatAgeSpan(overlapStart - startYear, overlapEnd - startYear)
        : null,
      dateLabel: formatEntitySpan(milestone),
      isNearby,
      hasProfile: Boolean(milestone.hasProfile),
      color: MILESTONE_CATEGORY_GROUP_COLORS[milestoneGroup],
      connection,
    });
  }

  events.sort((a, b) => a.startYear - b.startYear);

  // Build unified ConnectedEntityItem lists (including non-contemporary Before/After).
  const allConnections: ConnectedEntityItem[] = [];
  for (const slug of connOrder) {
    const meta = connMap.get(slug);
    if (!meta) continue;
    const person = personBySlug.get(slug);
    const conflict = conflictBySlug.get(slug);
    const milestone = milestoneBySlug.get(slug);
    const entity = person ?? conflict ?? milestone;
    if (!entity) continue;

    const bounds = entityYearBounds(entity);
    const relationToLife: 'before' | 'during' | 'after' =
      bounds.end < startYear
        ? 'before'
        : bounds.start > endYear
          ? 'after'
          : 'during';

    const lane: 'people' | 'conflicts' | 'milestones' = person
      ? 'people'
      : conflict
        ? 'conflicts'
        : 'milestones';

    const entityColor = person
      ? DOMAIN_COLORS[person.occupationDomain]
      : conflict
        ? CONFLICT_COLOR
        : MILESTONE_CATEGORY_GROUP_COLORS[
            MILESTONE_CATEGORY_TO_GROUP[(entity as Milestone).category]
          ];

    const ageLabel =
      isPerson && relationToLife === 'during'
        ? formatAgeSpan(
            Math.max(startYear, bounds.start) - startYear,
            Math.min(endYear, bounds.end) - startYear,
          )
        : null;

    allConnections.push({
      slug,
      name: entity.name,
      tagline: entity.tagline,
      lane,
      direction: meta.direction,
      reason: meta.reason,
      incomingReason: meta.incomingReason,
      color: entityColor,
      hasProfile: Boolean(entity.hasProfile),
      occupationDomain: person?.occupationDomain,
      relationToLife,
      spanLabel: formatEntitySpan(entity),
      startYear: bounds.start,
      endYear: bounds.end,
      isPoint: bounds.isPoint,
      ageLabel,
    });
  }

  const before = allConnections.filter((c) => c.relationToLife === 'before');
  const during = allConnections.filter((c) => c.relationToLife === 'during');
  const after = allConnections.filter((c) => c.relationToLife === 'after');

  return {
    subjectType,
    subject,
    categoryLabel,
    birthYear: startYear,
    deathYear: endYear,
    timelineStartYear,
    timelineEndYear,
    lifespanYears,
    isPoint,
    isLiving,
    spanLabel: formatEntitySpan(subject),
    color,
    keyMoments,
    contemporaries,
    events,
    connections: {
      before,
      during,
      after,
      peopleBefore: before.filter((c) => c.lane === 'people'),
      peopleAfter: after.filter((c) => c.lane === 'people'),
      all: allConnections,
    },
  };
}

export function buildPersonEnvironment(
  subject: Person,
  profile: Profile,
  dataset: MarkDataset,
): ProfileEnvironment {
  return buildProfileEnvironment(
    { entityType: 'person', entity: subject },
    profile,
    dataset,
  );
}

export function filterContemporaries(
  contemporaries: readonly ContemporaryPerson[],
  peerScope: PeerScope,
  geoScope: GeoScope,
): ContemporaryPerson[] {
  return contemporaries.filter((c) => {
    if (c.connection) return true;
    if (peerScope === 'profiled' && !c.hasProfile) return false;
    if (geoScope === 'nearby' && !c.isNearby) return false;
    return true;
  });
}

export function selectEventsByMode(
  events: readonly LifetimeEvent[],
  mode: EventFilterMode,
  curatedLimit = 10,
): LifetimeEvent[] {
  if (mode === 'all') {
    return [...events].sort((a, b) => a.startYear - b.startYear);
  }
  if (mode === 'connected') {
    return events
      .filter((e) => Boolean(e.connection))
      .sort((a, b) => a.startYear - b.startYear);
  }

  // Collapse sub-conflicts whose parent Container is also in the list,
  // unless directly connected or a direct child of the subject Container.
  const presentIds = new Set(events.map((e) => e.id));
  const topLevel = events.filter(
    (e) =>
      Boolean(e.connection) ||
      e.isSubConflict ||
      !e.parentId ||
      !presentIds.has(e.parentId),
  );

  if (mode === 'nearby') {
    return topLevel
      .filter((e) => Boolean(e.connection) || e.isSubConflict || e.isNearby)
      .sort((a, b) => a.startYear - b.startYear);
  }

  // 'relevant': always include all direct connections + top remaining by relevanceScore.
  const connected = topLevel.filter((e) => Boolean(e.connection));
  const others = topLevel
    .filter((e) => !e.connection)
    .sort((a, b) => b.relevanceScore - a.relevanceScore);
  const fillCount = Math.max(0, curatedLimit - connected.length);
  return [...connected, ...others.slice(0, fillCount)].sort(
    (a, b) => a.startYear - b.startYear,
  );
}

function pinConnectedFirst(
  a: ContemporaryPerson,
  b: ContemporaryPerson,
  tieBreak: () => number,
): number {
  const connDiff =
    Number(Boolean(b.connection)) - Number(Boolean(a.connection));
  if (connDiff !== 0) return connDiff;
  return tieBreak();
}

export function groupByGeneration(peers: readonly ContemporaryPerson[]): Array<{
  bucket: GenerationBucket;
  items: ContemporaryPerson[];
}> {
  const elders = peers
    .filter((p) => p.generation === 'elders')
    .sort((a, b) => pinConnectedFirst(a, b, () => a.birthYear - b.birthYear));
  const exactPeers = peers
    .filter((p) => p.generation === 'peers')
    .sort((a, b) =>
      pinConnectedFirst(a, b, () => b.person.fameScore - a.person.fameScore),
    );
  const rising = peers
    .filter((p) => p.generation === 'rising')
    .sort((a, b) => pinConnectedFirst(a, b, () => a.birthYear - b.birthYear));

  return [
    { bucket: 'elders', items: elders },
    { bucket: 'peers', items: exactPeers },
    { bucket: 'rising', items: rising },
  ];
}

export function groupByField(
  peers: readonly ContemporaryPerson[],
): Array<{ domain: OccupationDomain; items: ContemporaryPerson[] }> {
  const map = new Map<OccupationDomain, ContemporaryPerson[]>();
  for (const peer of peers) {
    const list = map.get(peer.person.occupationDomain) ?? [];
    list.push(peer);
    map.set(peer.person.occupationDomain, list);
  }
  return [...map.entries()]
    .map(([domain, items]) => ({
      domain,
      items: items.sort((a, b) =>
        pinConnectedFirst(a, b, () => b.person.fameScore - a.person.fameScore),
      ),
    }))
    .sort((a, b) => {
      const aHasConn = a.items.some((i) => Boolean(i.connection));
      const bHasConn = b.items.some((i) => Boolean(i.connection));
      return (
        Number(bHasConn) - Number(aHasConn) || b.items.length - a.items.length
      );
    });
}
