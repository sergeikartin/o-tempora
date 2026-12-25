import type { ProfileLane } from '@o-tempora/shared-types';
import { formatDates, type ProfileSubject } from '../profile-model/index.ts';

function normalizeSearch(value: string): string {
  return value
    .normalize('NFKD')
    .replace(/\p{Diacritic}/gu, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

function extractWikiTitle(query: string): string | undefined {
  try {
    const url = new URL(query);
    if (
      url.hostname.endsWith('wikipedia.org') &&
      url.pathname.startsWith('/wiki/')
    ) {
      return decodeURIComponent(url.pathname.slice('/wiki/'.length));
    }
  } catch {}
  return undefined;
}

export interface EntityMatch {
  qid: string;
  slug: string;
  name: string;
  lane: ProfileLane;
  dates: string;
  detailLevel: 1 | 2 | 3 | 4;
  tagline?: string;
}

// Offline lookup across all dataset entities for picking Connection QIDs.
export function findEntities(
  subjects: readonly ProfileSubject[],
  query: string,
  limit = 5,
): EntityMatch[] {
  const trimmed = query.trim();
  if (!trimmed) return [];
  const wikiTitle = extractWikiTitle(trimmed);
  const needle = normalizeSearch(wikiTitle ?? trimmed);
  if (!needle) return [];

  const scored: { subject: ProfileSubject; rank: number }[] = [];
  for (const subject of subjects) {
    const qidNorm = subject.qid.toLowerCase();
    const nameNorm = normalizeSearch(subject.name);
    const slugNorm = normalizeSearch(subject.slug);
    const ruNorm = subject.ru?.name ? normalizeSearch(subject.ru.name) : '';
    const wikiNorm = normalizeSearch(
      extractWikiTitle(subject.wikipediaUrl) ?? '',
    );
    const taglineNorm = subject.tagline ? normalizeSearch(subject.tagline) : '';

    let rank = 0;
    if (
      qidNorm === needle ||
      nameNorm === needle ||
      slugNorm === needle ||
      wikiNorm === needle ||
      ruNorm === needle
    ) {
      rank = 4;
    } else if (
      nameNorm.startsWith(needle) ||
      slugNorm.startsWith(needle) ||
      ruNorm.startsWith(needle)
    ) {
      rank = 3;
    } else if (
      nameNorm.includes(needle) ||
      slugNorm.includes(needle) ||
      wikiNorm.includes(needle) ||
      ruNorm.includes(needle)
    ) {
      rank = 2;
    } else if (taglineNorm.includes(needle)) {
      rank = 1;
    }

    if (rank > 0) scored.push({ subject, rank });
  }

  scored.sort(
    (a, b) => b.rank - a.rank || b.subject.fameScore - a.subject.fameScore,
  );

  return scored.slice(0, limit).map(({ subject }) => ({
    qid: subject.qid,
    slug: subject.slug,
    name: subject.name,
    lane: subject.lane,
    dates: formatDates(subject.dateSpan),
    detailLevel: subject.detailLevel,
    ...(subject.tagline ? { tagline: subject.tagline } : {}),
  }));
}
