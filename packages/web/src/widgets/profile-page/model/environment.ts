import type {
  Conflict,
  MarkDataset,
  Milestone,
  MilestoneCategoryGroup,
  OccupationDomain,
  Person,
  Profile,
  ProfileConnection,
  Region,
} from '@o-tempora/shared-types';
import {
  DOMAIN_LABELS,
  MILESTONE_CATEGORY_GROUP_LABELS,
} from '../../../shared/config';
import {
  formatKeyMomentDate,
  formatYearMonth,
  formatYearRange,
  today,
  yearMonthToFractionalYear,
} from '../../../shared/lib/date';
import {
  entityColor,
  entitySpan,
  keyMomentSpan,
  type TimelineEntity,
} from '../../../shared/lib/entity';
import { m } from '../../../shared/paraglide/messages.js';

export type GenerationBucket = 'elders' | 'peers' | 'rising';
export type GeoScope = 'all' | 'nearby';
export type PeerScope = 'all' | 'profiled';
export type EventFilterMode = 'relevant' | 'connected' | 'nearby' | 'all';

const MIN_EVENT_WINDOW_YEARS = 30;
const MAX_PERSON_MOMENT_OVERFLOW_YEARS = 15;
const MAX_EVENT_MOMENT_OVERFLOW_YEARS = 30;

export interface ParsedKeyMoment {
  index: number;
  date: string;
  title: string;
  text: string;
  sourceUrl?: string;
  startYear: number | null;
  endYear: number | null;
  startApproximate?: true;
  endApproximate?: true;
  ageLabel: string | null;
  isSpan: boolean;
}

export interface InlineConnectionMeta {
  reason: string;
}

export interface ContemporaryPerson {
  person: Person;
  birthYear: number;
  deathYear: number;
  overlapYears: number;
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
  relevanceScore: number;
  startYear: number;
  endYear: number;
  startApproximate?: true;
  endApproximate?: true;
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
  reason: string;
  color: string;
  hasProfile: boolean;
  occupationDomain?: OccupationDomain;
  relationToLife: 'before' | 'during' | 'after';
  spanLabel: string;
  startYear: number | null;
  endYear: number | null;
}

export interface ProfileEnvironment {
  subjectType: TimelineEntity['entityType'];
  subject: Person | Conflict | Milestone;
  categoryLabel: string;
  birthYear: number;
  deathYear: number;
  startApproximate?: true;
  endApproximate?: true;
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
    peopleBefore: ConnectedEntityItem[];
    peopleAfter: ConnectedEntityItem[];
  };
}

function formatAgeSpan(startAge: number, endAge: number): string {
  const s = Math.max(0, Math.round(startAge));
  const e = Math.max(0, Math.round(endAge));
  return s === e
    ? m.profileAgeSingle({ age: s })
    : m.profileAgeRange({ start: s, end: e });
}

function formatEntitySpan(entity: Person | Conflict | Milestone): string {
  const span = entitySpan(entity);
  if (span.isPoint) {
    return formatYearMonth({
      year: span.start.year,
      approximate: span.start.approximate,
    });
  }
  return span.isOngoing
    ? `${formatYearMonth({ year: span.start.year, approximate: span.start.approximate })}–`
    : formatYearRange(
        span.start.year,
        span.end.year,
        span.start.approximate,
        span.end.approximate,
      );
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
  subjectRef: TimelineEntity,
  profile: Profile,
  dataset: MarkDataset,
): ProfileEnvironment {
  const currentYear = today();
  const { entityType: subjectType, entity: subject } = subjectRef;
  const isPerson = subjectType === 'person';
  const subjectBounds = entitySpan(subject, currentYear);
  const startYear = subjectBounds.start.year;
  const endYear = subjectBounds.end.year;
  const isPoint = subjectBounds.isPoint;
  const isLiving = subjectBounds.isOngoing;
  const lifespanYears = Math.max(0, endYear - startYear);
  const subjectRegions = new Set<Region>(subject.regionTags);

  const subjectDomain =
    subjectType === 'person' ? subjectRef.entity.occupationDomain : undefined;
  const color = entityColor(subjectRef);
  const categoryLabel =
    subjectType === 'person'
      ? DOMAIN_LABELS[subjectRef.entity.occupationDomain]
      : subjectType === 'conflict'
        ? m.profileEventConflict()
        : MILESTONE_CATEGORY_GROUP_LABELS[subjectRef.entity.categoryGroup];

  // Index all entities by slug for connection/backlink lookup.
  const personBySlug = new Map<string, Person>();
  for (const p of dataset.people) personBySlug.set(p.slug, p);
  const conflictBySlug = new Map<string, Conflict>();
  for (const c of dataset.conflicts) conflictBySlug.set(c.slug, c);
  const milestoneBySlug = new Map<string, Milestone>();
  for (const ms of dataset.milestones) milestoneBySlug.set(ms.slug, ms);

  // Merge outgoing connections and precomputed incoming backlinks (outgoing reason wins).
  const connMap = new Map<string, InlineConnectionMeta>();
  const connOrder: string[] = [];
  const registerConnection = (entry: ProfileConnection) => {
    if (entry.slug === subject.slug || connMap.has(entry.slug)) return;
    connOrder.push(entry.slug);
    connMap.set(entry.slug, { reason: entry.reason });
  };
  for (const c of profile.connections) registerConnection(c);
  for (const b of profile.backlinks ?? []) registerConnection(b);

  // Key Moments using structured YearMonth / Period dates from the Profile.
  const keyMoments: ParsedKeyMoment[] = profile.keyMoments.map(
    (moment, index) => {
      const span = keyMomentSpan(moment);
      const mStart = span ? yearMonthToFractionalYear(span.start) : null;
      const mEnd = span ? yearMonthToFractionalYear(span.end) : null;
      const isSpan = Boolean(span && !span.isPoint);
      const isDuringLife =
        isPerson &&
        span !== null &&
        span.start.year <= endYear &&
        span.end.year >= startYear;
      const ageLabel =
        isDuringLife && span !== null
          ? formatAgeSpan(
              Math.max(startYear, span.start.year) - startYear,
              Math.min(endYear, span.end.year) - startYear,
            )
          : null;

      return {
        index,
        date: formatKeyMomentDate(moment.date),
        title: moment.title,
        text: moment.text,
        sourceUrl: moment.sourceUrl,
        startYear: mStart,
        endYear: mEnd,
        ...(span?.start.approximate && { startApproximate: true as const }),
        ...(isSpan &&
          span?.end.approximate && { endApproximate: true as const }),
        ageLabel,
        isSpan,
      };
    },
  );

  // Compute contextual timeline window.
  // Expand the subject's span only for moments near that span so far-removed
  // legacy or background moments (e.g. a translation or rediscovery centuries
  // later) don't crush the subject's actual era onto a tiny sliver of the axis
  // or flood World Events with unrelated centuries.
  // For Conflicts & Milestones, widen short/point spans to at least
  // MIN_EVENT_WINDOW_YEARS so they have a readable contextual timeline.
  const maxMomentOverflow = isPerson
    ? MAX_PERSON_MOMENT_OVERFLOW_YEARS
    : MAX_EVENT_MOMENT_OVERFLOW_YEARS;
  let timelineStartYear = startYear;
  let timelineEndYear = endYear;
  for (const km of keyMoments) {
    if (
      km.startYear !== null &&
      km.startYear >= startYear - maxMomentOverflow
    ) {
      timelineStartYear = Math.min(timelineStartYear, Math.floor(km.startYear));
    }
    if (km.endYear !== null && km.endYear <= endYear + maxMomentOverflow) {
      timelineEndYear = Math.max(timelineEndYear, Math.ceil(km.endYear));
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
    const pSpan = entitySpan(person, currentYear);
    const pBirth = pSpan.start.year;
    const pDeath = pSpan.end.year;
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
      overlapYears,
      generation,
      isNearby: sharesRegion(subjectRegions, person.regionTags),
      hasProfile: Boolean(person.hasProfile),
      color: entityColor({ entityType: 'person', entity: person }),
      spanLabel: formatEntitySpan(person),
      overlapAgeLabel: isPerson
        ? formatAgeSpan(overlapStart - startYear, overlapEnd - startYear)
        : null,
      connection: connMap.get(person.slug),
    });
  }

  // World Events overlapping the contextual timeline window, plus directly
  // connected Conflicts/Milestones from outside the window (excluding self).
  const eventsWindowStart = isPerson ? startYear : timelineStartYear;
  const eventsWindowEnd = isPerson ? endYear : timelineEndYear;

  const events: LifetimeEvent[] = [];
  for (const conflict of dataset.conflicts) {
    if (conflict.id === subject.id || conflict.slug === subject.slug) continue;
    const bounds = entitySpan(conflict, currentYear);
    const connection = connMap.get(conflict.slug);
    const overlapsWindow =
      bounds.end.year >= eventsWindowStart &&
      bounds.start.year <= eventsWindowEnd;
    if (!overlapsWindow && !connection) {
      continue;
    }
    const overlapsSubject =
      bounds.end.year >= startYear && bounds.start.year <= endYear;
    const overlapStart = Math.max(startYear, bounds.start.year);
    const overlapEnd = Math.min(endYear, bounds.end.year);
    const isNearby = sharesRegion(subjectRegions, conflict.regionTags);
    const relevanceScore =
      conflict.fameScore +
      (isNearby ? 10 : 0) +
      domainAffinityBonus(subjectDomain, 'conflict') +
      (connection ? 50 : 0);

    events.push({
      id: conflict.id,
      slug: conflict.slug,
      name: conflict.name,
      tagline: conflict.tagline,
      kind: 'conflict',
      relevanceScore,
      startYear: bounds.start.year,
      endYear: bounds.end.year,
      ...(bounds.start.approximate && { startApproximate: true as const }),
      ...(!bounds.isPoint &&
        bounds.end.approximate && { endApproximate: true as const }),
      isPoint: bounds.isPoint,
      ageLabel:
        isPerson && overlapsSubject
          ? formatAgeSpan(overlapStart - startYear, overlapEnd - startYear)
          : null,
      dateLabel: formatEntitySpan(conflict),
      isNearby,
      hasProfile: Boolean(conflict.hasProfile),
      color: entityColor({ entityType: 'conflict', entity: conflict }),
      connection,
    });
  }

  for (const milestone of dataset.milestones) {
    if (milestone.id === subject.id || milestone.slug === subject.slug) {
      continue;
    }
    const bounds = entitySpan(milestone, currentYear);
    const connection = connMap.get(milestone.slug);
    const overlapsWindow =
      bounds.end.year >= eventsWindowStart &&
      bounds.start.year <= eventsWindowEnd;
    if (!overlapsWindow && !connection) {
      continue;
    }
    const overlapsSubject =
      bounds.end.year >= startYear && bounds.start.year <= endYear;
    const overlapStart = Math.max(startYear, bounds.start.year);
    const overlapEnd = Math.min(endYear, bounds.end.year);
    const isNearby = sharesRegion(subjectRegions, milestone.regionTags);
    const milestoneGroup = milestone.categoryGroup;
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
      relevanceScore,
      startYear: bounds.start.year,
      endYear: bounds.end.year,
      ...(bounds.start.approximate && { startApproximate: true as const }),
      ...(!bounds.isPoint &&
        bounds.end.approximate && { endApproximate: true as const }),
      isPoint: bounds.isPoint,
      ageLabel:
        isPerson && overlapsSubject
          ? formatAgeSpan(overlapStart - startYear, overlapEnd - startYear)
          : null,
      dateLabel: formatEntitySpan(milestone),
      isNearby,
      hasProfile: Boolean(milestone.hasProfile),
      color: entityColor({ entityType: 'milestone', entity: milestone }),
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
    const target: TimelineEntity | null = person
      ? { entityType: 'person', entity: person }
      : conflict
        ? { entityType: 'conflict', entity: conflict }
        : milestone
          ? { entityType: 'milestone', entity: milestone }
          : null;
    if (!target) continue;
    const entity = target.entity;

    const bounds = entitySpan(entity, currentYear);
    const relationToLife: 'before' | 'during' | 'after' =
      bounds.end.year < startYear
        ? 'before'
        : bounds.start.year > endYear
          ? 'after'
          : 'during';

    const lane: 'people' | 'conflicts' | 'milestones' = person
      ? 'people'
      : conflict
        ? 'conflicts'
        : 'milestones';

    allConnections.push({
      slug,
      name: entity.name,
      tagline: entity.tagline,
      lane,
      reason: meta.reason,
      color: entityColor(target),
      hasProfile: Boolean(entity.hasProfile),
      occupationDomain: person?.occupationDomain,
      relationToLife,
      spanLabel: formatEntitySpan(entity),
      startYear: bounds.start.year,
      endYear: bounds.end.year,
    });
  }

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
    ...(subjectBounds.start.approximate && {
      startApproximate: true as const,
    }),
    ...(!isPoint &&
      subjectBounds.end.approximate && { endApproximate: true as const }),
    spanLabel: formatEntitySpan(subject),
    color,
    keyMoments,
    contemporaries,
    events,
    connections: {
      peopleBefore: allConnections.filter(
        (c) => c.relationToLife === 'before' && c.lane === 'people',
      ),
      peopleAfter: allConnections.filter(
        (c) => c.relationToLife === 'after' && c.lane === 'people',
      ),
    },
  };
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

  if (mode === 'nearby') {
    return events
      .filter((e) => Boolean(e.connection) || e.isNearby)
      .sort((a, b) => a.startYear - b.startYear);
  }

  // 'relevant': always include all direct connections + top remaining by relevanceScore.
  const connected = events.filter((e) => Boolean(e.connection));
  const others = events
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
