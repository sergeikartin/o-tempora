import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import {
  DETAIL_BUCKET_COUNT,
  DETAIL_LEVEL_FAME_SCORE_FLOORS,
  detailBucketForSlug,
  type EntityDetails,
  PROFILE_LANES,
  type Profile,
  type ProfileConnection,
  type ProfileLane,
} from '@o-tempora/shared-types';
import {
  type ProfileLocale,
  type StoredProfile,
  StoredProfileSchema,
} from '../profiles/schemas.ts';
import {
  type CommittedProfileRecord,
  readCommittedProfiles,
} from '../profiles/store.ts';
import {
  assertProfileMarkup,
  checkProfileFreshness,
} from '../profiles/validate.ts';
import { parseKeyMomentYears, type SubjectSpan } from './moment-years.ts';
import { detailLevelOf } from './write-datasets.ts';

export type RawProfileRecord = CommittedProfileRecord;

export async function readRawProfiles(
  dir: string,
): Promise<RawProfileRecord[]> {
  return readCommittedProfiles(dir);
}

export function parseRawProfile(
  json: unknown,
  fileName: string,
): StoredProfile {
  const parsed = StoredProfileSchema.safeParse(json);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join('; ');
    throw new Error(`${fileName}: ${details}`);
  }
  return parsed.data;
}

export interface ProfileTarget {
  // Wikidata QID. A Person's dataset `id` is Pantheon's, so it is not the join key.
  qid: string;
  slug: string;
  name: string;
  nameRu?: string;
  lane: ProfileLane;
  fameScore: number;
  dates: string;
  dateSpan?: SubjectSpan;
}

function resolveConnections(
  qid: string,
  connections: readonly { qid: string; reason: string }[],
  targetByQid: ReadonlyMap<string, ProfileTarget>,
  locale: ProfileLocale,
): ProfileConnection[] {
  const resolved: ProfileConnection[] = [];
  const seen = new Set<string>();
  for (const { qid: targetQid, reason } of connections) {
    const target = targetByQid.get(targetQid);
    if (!target || target.qid === qid || seen.has(target.qid)) continue;
    seen.add(target.qid);
    resolved.push({
      slug: target.slug,
      reason,
      name: locale === 'ru' ? (target.nameRu ?? target.name) : target.name,
      lane: target.lane,
    });
  }
  return resolved;
}

export type ShippedProfileBody = Omit<
  Profile,
  'wikipediaUrl' | 'image' | 'imageAttribution'
>;

// Committed files under `data/raw/profiles/` are the publication truth.
// Output enforces deterministic invariants: dataset membership, bold-only
// markup, and warn-and-skip freshness for `meta.subjectDates` and Russian
// `meta.sourceHash`. English owns `sourceUrl` and `isLegend` authoritatively.
export function shipProfiles(
  records: readonly RawProfileRecord[],
  targets: readonly ProfileTarget[],
  locale: ProfileLocale = 'en',
  { warn = console.warn }: { warn?: (message: string) => void } = {},
): Map<string, ShippedProfileBody> {
  const targetByQid = new Map(targets.map((target) => [target.qid, target]));
  const enByQid = new Map<string, RawProfileRecord>();

  for (const record of records) {
    if (record.profile.meta.locale !== 'en') continue;
    const { qid } = record.profile.meta;
    if (enByQid.has(qid)) {
      throw new Error(
        `${record.fileName}: a second English Profile for ${qid}`,
      );
    }
    enByQid.set(qid, record);
  }

  const shipped = new Map<string, ShippedProfileBody>();
  for (const record of records) {
    const { profile, fileName } = record;
    if (profile.meta.locale !== locale) continue;

    const subject = targetByQid.get(profile.meta.qid);
    if (!subject) {
      throw new Error(
        `${fileName}: ${profile.meta.qid} is not an entity in the dataset`,
      );
    }
    if (shipped.has(subject.slug)) {
      throw new Error(
        `${fileName}: a second ${locale} Profile for ${profile.meta.qid}`,
      );
    }

    const enRecord =
      locale === 'ru' ? enByQid.get(profile.meta.qid) : undefined;
    const freshness = checkProfileFreshness(
      profile,
      subject.dates,
      enRecord?.profile,
    );
    if (!freshness.fresh) {
      const label =
        locale === 'ru'
          ? freshness.code === 'missing-or-stale-english'
            ? 'Russian'
            : 'stale Russian'
          : 'stale en';
      warn(`Skipping ${label} Profile ${fileName}: ${freshness.reason}`);
      continue;
    }
    const authoritativeEn = enRecord?.profile;

    assertProfileMarkup(profile, fileName);

    const keyMoments = profile.keyMoments.map((moment, i) => {
      const enMoment = authoritativeEn?.keyMoments[i];
      const sourceUrl = enMoment ? enMoment.sourceUrl : moment.sourceUrl;
      const years = parseKeyMomentYears(
        enMoment ? enMoment.date : moment.date,
        subject.dateSpan,
      );
      return {
        date: moment.date,
        title: moment.title,
        text: moment.text,
        ...(sourceUrl ? { sourceUrl } : {}),
        ...(years.startYear !== undefined
          ? { startYear: years.startYear }
          : {}),
        ...(years.endYear !== undefined ? { endYear: years.endYear } : {}),
      };
    });

    const interestingFacts = profile.interestingFacts.map((fact, i) => {
      const enFact = authoritativeEn?.interestingFacts[i];
      const sourceUrl = enFact ? enFact.sourceUrl : fact.sourceUrl;
      return {
        text: fact.text,
        isLegend: enFact ? enFact.isLegend : fact.isLegend,
        ...(sourceUrl ? { sourceUrl } : {}),
      };
    });

    shipped.set(subject.slug, {
      overview: profile.overview,
      keyMoments,
      interestingFacts,
      connections: resolveConnections(
        profile.meta.qid,
        profile.connections,
        targetByQid,
        locale,
      ),
    });
  }

  // Invert resolved outgoing connections across shipped Profiles in this locale
  // so each target Profile JSON embeds its incoming backlinks deterministically.
  const targetBySlug = new Map(targets.map((target) => [target.slug, target]));
  const incomingBySlug = new Map<
    string,
    { fameScore: number; connection: ProfileConnection }[]
  >();
  for (const [sourceSlug, body] of shipped) {
    const source = targetBySlug.get(sourceSlug);
    if (!source) continue;
    const sourceName =
      locale === 'ru' ? (source.nameRu ?? source.name) : source.name;
    for (const connection of body.connections) {
      if (connection.slug === sourceSlug) continue;
      if (!shipped.has(connection.slug)) continue;
      const list = incomingBySlug.get(connection.slug) ?? [];
      list.push({
        fameScore: source.fameScore,
        connection: {
          slug: source.slug,
          reason: connection.reason,
          name: sourceName,
          lane: source.lane,
        },
      });
      incomingBySlug.set(connection.slug, list);
    }
  }
  for (const [targetSlug, entries] of incomingBySlug) {
    entries.sort(
      (a, b) =>
        b.fameScore - a.fameScore ||
        a.connection.slug.localeCompare(b.connection.slug),
    );
    const existing = shipped.get(targetSlug);
    if (existing) {
      shipped.set(targetSlug, {
        ...existing,
        backlinks: entries.map((entry) => entry.connection),
      });
    }
  }

  return shipped;
}

export function withProfileFlags<T extends { slug: string }>(
  entries: T[],
  profiles: ReadonlyMap<string, ShippedProfileBody>,
): (T & { hasProfile?: true })[] {
  return entries.map((entry) =>
    profiles.has(entry.slug) ? { ...entry, hasProfile: true as const } : entry,
  );
}

// Attaches detail-panel metadata (`wikipediaUrl`, `image`, `imageAttribution`)
// directly to each Profile JSON so opening a Profiled entity is always one
// request (omitting `description`, which Profiles replace).
export function enrichProfilesWithDetails(
  profiles: ReadonlyMap<string, ShippedProfileBody>,
  entries: readonly (EntityDetails & { slug: string })[],
): Map<string, Profile> {
  const bySlug = new Map<string, EntityDetails>();
  for (const entry of entries) bySlug.set(entry.slug, entry);

  const enriched = new Map<string, Profile>();
  for (const [slug, profile] of profiles) {
    const details = bySlug.get(slug);
    if (!details) {
      throw new Error(`Profile ${slug} has no matching dataset entry`);
    }
    enriched.set(slug, {
      ...profile,
      wikipediaUrl: details.wikipediaUrl,
      ...(details.image ? { image: details.image } : {}),
      ...(details.imageAttribution
        ? { imageAttribution: details.imageAttribution }
        : {}),
    });
  }
  return enriched;
}

const PROFILE_LOCALES = ['en', 'ru'] as const;

// Writes `<outputDir>/profiles/<locale>/<slug>.json`, replacing the previous
// run's files so a Profile that no longer ships does not linger.
export async function writeProfiles(
  outputDir: string,
  profiles: ReadonlyMap<string, Profile>,
  russianProfiles: ReadonlyMap<string, Profile> = new Map(),
): Promise<void> {
  const profilesDir = path.join(outputDir, 'profiles');
  await rm(profilesDir, { recursive: true, force: true });
  for (const locale of PROFILE_LOCALES) {
    const localeDir = path.join(profilesDir, locale);
    await mkdir(localeDir, { recursive: true });
    for (const [slug, profile] of locale === 'ru'
      ? russianProfiles
      : profiles) {
      await writeFile(
        path.join(localeDir, `${slug}.json`),
        JSON.stringify(profile, null, 2),
      );
    }
  }
}

type BuiltTarget = Pick<ProfileConnection, 'slug' | 'lane'> & {
  hasProfile?: boolean;
};

function asRecord(value: unknown, where: string): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error(`${where}: expected an object`);
  }
  return value as Record<string, unknown>;
}

function asArray(value: unknown, where: string): unknown[] {
  if (!Array.isArray(value)) throw new Error(`${where}: expected an array`);
  return value;
}

function asString(value: unknown, where: string): string {
  if (typeof value !== 'string') throw new Error(`${where}: expected a string`);
  return value;
}

async function readBuiltTargets(outputDir: string, locale: ProfileLocale) {
  const targets: BuiltTarget[] = [];
  const suffix = locale === 'ru' ? '.ru' : '';
  for (const tier of ['core', 'extended'] as const) {
    const file = path.join(outputDir, `marks.${tier}${suffix}.json`);
    const dataset = asRecord(JSON.parse(await readFile(file, 'utf8')), file);
    for (const lane of PROFILE_LANES) {
      const rows = asArray(dataset[lane], `${file}: ${lane}`);
      for (const row of rows) {
        const entity = asRecord(row, file);
        targets.push({
          slug: asString(entity.slug, `${file}: slug`),
          hasProfile: entity.hasProfile === true,
          lane,
        });
      }
    }
  }
  return targets;
}

async function verifyDetailBuckets(
  outputDir: string,
  locale: ProfileLocale,
  targets: ReadonlyMap<string, BuiltTarget>,
): Promise<void> {
  const dir = path.join(outputDir, 'details', locale);
  let entries: string[];
  try {
    entries = await readdir(dir);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return;
    throw error;
  }
  const bucketFiles = new Set(entries.filter((name) => name.endsWith('.json')));
  const buckets = new Map<string, Record<string, unknown>>();
  for (let i = 0; i < DETAIL_BUCKET_COUNT; i++) {
    const id = i.toString(16);
    const fileName = `${id}.json`;
    if (!bucketFiles.has(fileName)) {
      throw new Error(`Missing Detail bucket: ${path.join(dir, fileName)}`);
    }
    const file = path.join(dir, fileName);
    buckets.set(id, asRecord(JSON.parse(await readFile(file, 'utf8')), file));
  }
  for (const { slug, hasProfile } of targets.values()) {
    const bucketId = detailBucketForSlug(slug);
    const bucket = buckets.get(bucketId);
    const inBucket = bucket !== undefined && slug in bucket;
    if (hasProfile && inBucket) {
      throw new Error(
        `Profiled entity ${slug} should not appear in Detail bucket ${locale}/${bucketId}.json`,
      );
    }
    if (!hasProfile && !inBucket) {
      throw new Error(
        `Missing non-Profile entity ${slug} in Detail bucket ${locale}/${bucketId}.json`,
      );
    }
  }
}

const DETAIL_LEVELS = [
  [1, 'L1 Legendary'],
  [2, 'L2 Mainstream'],
  [3, 'L3 Specialized'],
  [4, 'L4 Deep Cut'],
] as const;

export function formatProfilesByDetailLevel(
  targets: readonly Pick<ProfileTarget, 'slug' | 'lane' | 'fameScore'>[],
  enSlugs: ReadonlySet<string> | ReadonlyMap<string, unknown>,
  ruSlugs: ReadonlySet<string> | ReadonlyMap<string, unknown>,
): string[] {
  const counts = new Map<
    1 | 2 | 3 | 4,
    { total: number; en: number; ru: number }
  >(DETAIL_LEVELS.map(([level]) => [level, { total: 0, en: 0, ru: 0 }]));

  for (const target of targets) {
    const level = detailLevelOf(
      target.fameScore,
      DETAIL_LEVEL_FAME_SCORE_FLOORS[target.lane],
    );
    const bucket = counts.get(level);
    if (!bucket) continue;
    bucket.total += 1;
    if (enSlugs.has(target.slug)) bucket.en += 1;
    if (ruSlugs.has(target.slug)) bucket.ru += 1;
  }

  return DETAIL_LEVELS.map(([level, name]) => {
    const bucket = counts.get(level) ?? { total: 0, en: 0, ru: 0 };
    const label = `${name}:`.padEnd(16);
    return `    ${label}${bucket.en} en, ${bucket.ru} ru (of ${bucket.total})`;
  });
}

export async function verifyBuiltProfiles(
  outputDir: string,
  datasets?: Record<ProfileLocale, readonly BuiltTarget[]>,
): Promise<void> {
  for (const locale of PROFILE_LOCALES) {
    const targets = new Map<string, BuiltTarget>();
    for (const entry of datasets?.[locale] ??
      (await readBuiltTargets(outputDir, locale))) {
      if (targets.has(entry.slug))
        throw new Error(
          `Duplicate entity slug in ${locale} Detail Level datasets: ${entry.slug}`,
        );
      targets.set(entry.slug, entry);
    }
    const directory = path.join(outputDir, 'profiles', locale);
    const files = new Set(
      (
        await readdir(directory).catch((error: NodeJS.ErrnoException) => {
          if (error.code === 'ENOENT') return [];
          throw error;
        })
      )
        .filter((name) => name.endsWith('.json'))
        .sort(),
    );
    for (const { slug, hasProfile } of targets.values()) {
      if (hasProfile && !files.has(`${slug}.json`))
        throw new Error(
          `Missing Profile file: ${path.join(directory, `${slug}.json`)}`,
        );
    }
    for (const name of files) {
      const file = path.join(directory, name);
      if (!targets.get(name.slice(0, -5))?.hasProfile)
        throw new Error(`Orphan Profile file: ${file}`);
      let raw: unknown;
      try {
        raw = JSON.parse(await readFile(file, 'utf8'));
      } catch (error) {
        throw new Error(`Unreadable Profile JSON: ${file}`, { cause: error });
      }
      const profile = asRecord(raw, file);
      for (const field of ['connections', 'backlinks'] as const) {
        const rawList = profile[field];
        if (field === 'backlinks' && rawList === undefined) continue;
        for (const entry of asArray(rawList, `${file}: ${field}`)) {
          const connection = asRecord(entry, `${file}: ${field}`);
          const slug = asString(connection.slug, `${file}: ${field} slug`);
          const target = targets.get(slug);
          if (!target)
            throw new Error(`${file}: unknown ${field} slug ${slug}`);
          if (connection.lane !== target.lane)
            throw new Error(
              `${file}: ${field} ${slug} must match lane ${target.lane}`,
            );
        }
      }
    }
    await verifyDetailBuckets(outputDir, locale, targets);
  }
}
