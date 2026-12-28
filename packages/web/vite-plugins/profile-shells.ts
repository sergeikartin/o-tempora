import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { resolve } from 'node:path';
import { BUILT_DATA_DIR } from '@o-tempora/data-pipeline/data-dir';
import {
  type Conflict,
  isReservedRootSlug,
  type MarkDataset,
  type Milestone,
  type Person,
  type Profile,
} from '@o-tempora/shared-types';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import type { Plugin, ResolvedConfig } from 'vite';
import { criticalFontPreloadHrefs } from './critical-font-preload.ts';
import { closeSsrServers, withSsrServer } from './ssr-server.ts';

const SITE_ORIGIN = 'https://otempora.info';
const DEV_EXCLUDED_SEGMENTS = new Set([
  'src',
  'public',
  'node_modules',
  'profile',
]);

export interface ProfileShellEntry {
  slug: string;
  kind: 'person' | 'conflict' | 'milestone';
  name: string;
  tagline: string;
  startYear: number;
  endYear?: number;
}

const GENERIC_TAGLINE_PATTERN = /^(?:aspect of history|аспект истории)$/i;

function stripTrailingYears(tagline: string): string {
  return tagline
    .replace(/\.+$/, '')
    .replace(/\s*\([^)]*\d{3,4}[^)]*\)\s*$/, '')
    .replace(/\.+$/, '')
    .trim();
}

function formatIsoYear(year: number): string {
  if (year < 0) {
    return `-${String(Math.abs(year)).padStart(4, '0')}`;
  }
  return String(year).padStart(4, '0');
}

export function formatProfileTitle(
  name: string,
  locale: 'en' | 'ru',
  kind: ProfileShellEntry['kind'] = 'person',
): string {
  const candidates =
    locale === 'ru'
      ? kind === 'person'
        ? [
            `${name}: факты, хронология и современники | O Tempora`,
            `${name}: факты и хронология | O Tempora`,
            `${name}: хронология | O Tempora`,
            `${name} — O Tempora`,
          ]
        : kind === 'conflict'
          ? [
              `${name}: хронология, факты и эпоха | O Tempora`,
              `${name}: хронология и факты | O Tempora`,
              `${name}: хронология | O Tempora`,
              `${name} — O Tempora`,
            ]
          : [
              `${name}: факты, хронология и эпоха | O Tempora`,
              `${name}: хронология и факты | O Tempora`,
              `${name}: хронология | O Tempora`,
              `${name} — O Tempora`,
            ]
      : kind === 'person'
        ? [
            `${name}: Facts, Timeline & Contemporaries | O Tempora`,
            `${name}: Facts & Timeline | O Tempora`,
            `${name} Timeline | O Tempora`,
            `${name} — O Tempora`,
          ]
        : kind === 'conflict'
          ? [
              `${name}: Timeline, Facts & Era | O Tempora`,
              `${name}: Timeline & Facts | O Tempora`,
              `${name} Timeline | O Tempora`,
              `${name} — O Tempora`,
            ]
          : [
              `${name}: Facts, Timeline & Era | O Tempora`,
              `${name}: Timeline & Facts | O Tempora`,
              `${name} Timeline | O Tempora`,
              `${name} — O Tempora`,
            ];
  for (const candidate of candidates) {
    if (candidate.length <= 60) return candidate;
  }
  return candidates[candidates.length - 1] ?? `${name} — O Tempora`;
}

function truncateDescription(text: string, maxLength = 155): string {
  const normalized = text.replace(/\s+/g, ' ').trim();
  if (normalized.length <= maxLength) return normalized;

  const head = normalized.slice(0, maxLength);
  const sentenceBoundary = Math.max(
    head.lastIndexOf('. '),
    head.lastIndexOf('! '),
    head.lastIndexOf('? '),
  );
  if (sentenceBoundary >= 100) {
    return head.slice(0, sentenceBoundary + 1);
  }

  const cut = normalized.slice(0, maxLength - 1);
  const lastSpace = cut.lastIndexOf(' ');
  const prefix = (lastSpace >= 80 ? cut.slice(0, lastSpace) : cut).replace(
    /[,;:—–-]+$/,
    '',
  );
  return `${prefix}…`;
}

function normalizeRussianTaglineStart(tagline: string): string {
  if (tagline.length < 2) return tagline;
  const first = tagline[0] ?? '';
  const second = tagline[1] ?? '';
  if (
    first === first.toUpperCase() &&
    first !== first.toLowerCase() &&
    second === second.toLowerCase() &&
    second !== second.toUpperCase()
  ) {
    return `${first.toLowerCase()}${tagline.slice(1)}`;
  }
  return tagline;
}

export function formatProfileDescription(
  entry: ProfileShellEntry,
  locale: 'en' | 'ru',
  _overview?: string,
): string {
  const maxLength = 155;
  const dateSpan = formatShellDateSpan(entry, locale);
  const rawTagline = stripTrailingYears(entry.tagline);
  const cleanTagline = GENERIC_TAGLINE_PATTERN.test(rawTagline)
    ? ''
    : locale === 'ru'
      ? normalizeRussianTaglineStart(rawTagline)
      : rawTagline;

  const suffix =
    locale === 'ru'
      ? entry.kind === 'person'
        ? 'Ключевые моменты, интересные факты и события эпохи.'
        : entry.kind === 'conflict'
          ? 'Хронология, ключевые моменты, интересные факты и люди той эпохи.'
          : 'Контекст, ключевые моменты, интересные факты и события эпохи.'
      : entry.kind === 'person'
        ? 'Key moments, interesting facts, and what happened while they lived.'
        : entry.kind === 'conflict'
          ? 'Timeline, key moments, interesting facts, and who was alive then.'
          : 'Context, key moments, interesting facts, and world events of the era.';

  const prefix = `${entry.name} (${dateSpan})`;
  if (!cleanTagline) {
    return truncateDescription(`${prefix}. ${suffix}`, maxLength);
  }

  const full = `${prefix} — ${cleanTagline}. ${suffix}`;
  if (full.length <= maxLength) {
    return full;
  }

  // Keep the positioning suffix intact by shortening the tagline when needed.
  const fixedOverhead = `${prefix} — . ${suffix}`.length;
  const availableForTagline = maxLength - fixedOverhead;
  if (availableForTagline >= 20) {
    const cut = cleanTagline.slice(0, availableForTagline - 1);
    const lastSpace = cut.lastIndexOf(' ');
    const shortTagline = (
      lastSpace >= 12 ? cut.slice(0, lastSpace) : cut
    ).replace(/[,;:—–.\s-]+$/, '');
    const shortened = `${prefix} — ${shortTagline}… ${suffix}`;
    if (shortened.length <= maxLength) {
      return shortened;
    }
  }

  return truncateDescription(`${prefix}. ${suffix}`, maxLength);
}

function buildProfileJsonLd(
  entry: ProfileShellEntry,
  locale: 'en' | 'ru',
  title: string,
  description: string,
  canonicalUrl: string,
  profile?: Profile,
): string {
  const homeUrl = locale === 'ru' ? `${SITE_ORIGIN}/ru/` : `${SITE_ORIGIN}/`;
  const profilesUrl =
    locale === 'ru'
      ? `${SITE_ORIGIN}/ru/profiles/`
      : `${SITE_ORIGIN}/profiles/`;
  const homeName = locale === 'ru' ? 'Главная' : 'Home';
  const profilesName = locale === 'ru' ? 'Все профили' : 'All profiles';
  const entityId = `${canonicalUrl}#entity`;

  const cleanTagline = stripTrailingYears(entry.tagline)
    .replace(/\.+$/, '')
    .trim();
  const entityDescription =
    cleanTagline && !GENERIC_TAGLINE_PATTERN.test(cleanTagline)
      ? cleanTagline
      : description;

  const subjectNode: Record<string, unknown> = {
    '@id': entityId,
    '@type':
      entry.kind === 'person'
        ? 'Person'
        : entry.kind === 'conflict'
          ? 'Event'
          : 'Thing',
    name: entry.name,
    description: entityDescription,
  };

  if (entry.kind === 'person') {
    subjectNode.birthDate = formatIsoYear(entry.startYear);
    if (entry.endYear !== undefined) {
      subjectNode.deathDate = formatIsoYear(entry.endYear);
    }
  } else if (entry.kind === 'conflict') {
    subjectNode.startDate = formatIsoYear(entry.startYear);
    if (entry.endYear !== undefined) {
      subjectNode.endDate = formatIsoYear(entry.endYear);
    }
  }

  if (profile?.wikipediaUrl) {
    subjectNode.sameAs = profile.wikipediaUrl;
  }
  if (profile?.image) {
    subjectNode.image = profile.image;
  }

  const graph = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          {
            '@type': 'ListItem',
            position: 1,
            name: homeName,
            item: homeUrl,
          },
          {
            '@type': 'ListItem',
            position: 2,
            name: profilesName,
            item: profilesUrl,
          },
          {
            '@type': 'ListItem',
            position: 3,
            name: entry.name,
            item: canonicalUrl,
          },
        ],
      },
      {
        '@type': 'Article',
        headline: title,
        description,
        inLanguage: locale,
        url: canonicalUrl,
        mainEntityOfPage: {
          '@type': 'WebPage',
          '@id': canonicalUrl,
        },
        about: { '@id': entityId },
        publisher: {
          '@type': 'Organization',
          name: 'O Tempora',
          url: `${SITE_ORIGIN}/`,
          logo: `${SITE_ORIGIN}/apple-touch-icon.png`,
        },
        image: profile?.image ?? `${SITE_ORIGIN}/og-image.png`,
      },
      subjectNode,
    ],
  };

  return JSON.stringify(graph).replace(/</g, '\\u003c');
}

function escapeHtmlAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatShellYear(year: number, locale: 'en' | 'ru'): string {
  if (year <= 0) {
    const bce = 1 - year;
    return locale === 'ru' ? `${bce} до н. э.` : `${bce} BCE`;
  }
  return String(year);
}

function formatShellDateSpan(
  entry: ProfileShellEntry,
  locale: 'en' | 'ru',
): string {
  const start = formatShellYear(entry.startYear, locale);
  if (entry.endYear === undefined || entry.endYear === entry.startYear) {
    return start;
  }
  return `${start}–${formatShellYear(entry.endYear, locale)}`;
}

export function parseProfilePath(
  pathname: string,
): { locale: 'en' | 'ru'; slug: string } | null {
  const match = pathname.match(/^(\/ru)?\/([^/]+)\/?$/);
  if (!match) return null;
  const locale: 'en' | 'ru' = match[1] === '/ru' ? 'ru' : 'en';
  const slug = match[2] ?? '';
  if (
    !slug ||
    slug.startsWith('@') ||
    slug.includes('.') ||
    DEV_EXCLUDED_SEGMENTS.has(slug) ||
    isReservedRootSlug(slug)
  ) {
    return null;
  }
  return { locale, slug };
}

function extractShellYears(entry: Person | Conflict | Milestone): {
  startYear: number;
  endYear?: number;
} {
  if ('lifespan' in entry) {
    return {
      startYear: entry.lifespan.start.year,
      endYear: entry.lifespan.end?.year,
    };
  }
  if ('period' in entry) {
    return {
      startYear: entry.period.start.year,
      endYear: entry.period.end?.year,
    };
  }
  return { startYear: entry.at.year };
}

export function loadProfiledEntities(
  dataDir: string,
  locale: 'en' | 'ru',
): Map<string, ProfileShellEntry> {
  const suffix = locale === 'ru' ? '.ru' : '';
  const result = new Map<string, ProfileShellEntry>();
  for (const tier of ['core', 'extended'] as const) {
    const file = resolve(dataDir, `marks.${tier}${suffix}.json`);
    if (!existsSync(file)) continue;
    const dataset = JSON.parse(readFileSync(file, 'utf8')) as MarkDataset;
    const typedGroups: Array<{
      kind: ProfileShellEntry['kind'];
      entries: Array<Person | Conflict | Milestone>;
    }> = [
      { kind: 'person', entries: dataset.people },
      { kind: 'conflict', entries: dataset.conflicts },
      { kind: 'milestone', entries: dataset.milestones },
    ];
    for (const { kind, entries } of typedGroups) {
      for (const entry of entries) {
        if (!entry.hasProfile) continue;
        result.set(entry.slug, {
          slug: entry.slug,
          kind,
          name: entry.name,
          tagline: entry.tagline,
          ...extractShellYears(entry),
        });
      }
    }
  }
  return result;
}

export function assertNoReservedProfileSlugs(
  enSlugs: Iterable<string>,
  ruSlugs: Iterable<string>,
): void {
  const collisions: string[] = [];
  const seen = new Set<string>();
  for (const slug of [...enSlugs, ...ruSlugs]) {
    if (seen.has(slug)) continue;
    seen.add(slug);
    if (isReservedRootSlug(slug) || slug === 'profile') {
      collisions.push(slug);
    }
  }
  if (collisions.length > 0) {
    throw new Error(
      `o-tempora:profile-shells: profiled Person slug collides with reserved root path: ${collisions.join(', ')}`,
    );
  }
}

export interface RenderProfileShellOptions {
  bodyHtml?: string;
  fontPreloadHrefs?: readonly string[];
  profile?: Profile;
}

function replaceFontPreloads(
  html: string,
  fontPreloadHrefs: readonly string[],
): string {
  const withoutFontPreloads = html.replace(
    /^[ \t]*<link\s+rel="preload"[^>]*as="font"[^>]*>\r?\n?/gm,
    '',
  );
  if (fontPreloadHrefs.length === 0) return withoutFontPreloads;
  const tags = fontPreloadHrefs
    .map(
      (href) =>
        `    <link rel="preload" href="${href}" as="font" type="font/woff2" crossorigin="">`,
    )
    .join('\n');
  return withoutFontPreloads.replace('<head>', () => `<head>\n${tags}`);
}

export function renderProfileShellHtml(
  templateHtml: string,
  entry: ProfileShellEntry,
  locale: 'en' | 'ru',
  hasEn: boolean,
  hasRu: boolean,
  options: RenderProfileShellOptions = {},
): string {
  const title = formatProfileTitle(entry.name, locale, entry.kind);
  const description = formatProfileDescription(
    entry,
    locale,
    options.profile?.overview,
  );
  const canonicalPath =
    locale === 'ru' ? `/ru/${entry.slug}/` : `/${entry.slug}/`;
  const canonicalUrl = `${SITE_ORIGIN}${canonicalPath}`;
  const enUrl = `${SITE_ORIGIN}/${entry.slug}/`;
  const ruUrl = `${SITE_ORIGIN}/ru/${entry.slug}/`;

  const metaLines: string[] = [
    `<meta http-equiv="content-language" content="${locale}" />`,
    `<link rel="canonical" href="${canonicalUrl}" />`,
  ];
  if (hasEn) {
    metaLines.push(`<link rel="alternate" hreflang="en" href="${enUrl}" />`);
  }
  if (hasRu) {
    metaLines.push(`<link rel="alternate" hreflang="ru" href="${ruUrl}" />`);
  }
  if (hasEn) {
    metaLines.push(
      `<link rel="alternate" hreflang="x-default" href="${enUrl}" />`,
    );
  }
  metaLines.push(
    `<meta property="og:title" content="${escapeHtmlAttr(title)}" />`,
    `<meta property="og:description" content="${escapeHtmlAttr(description)}" />`,
    `<meta property="og:url" content="${canonicalUrl}" />`,
    `<meta property="og:locale" content="${locale === 'ru' ? 'ru_RU' : 'en_US'}" />`,
  );
  if (hasEn && hasRu) {
    metaLines.push(
      `<meta property="og:locale:alternate" content="${locale === 'ru' ? 'en_US' : 'ru_RU'}" />`,
    );
  }
  metaLines.push(
    `<meta name="twitter:title" content="${escapeHtmlAttr(title)}" />`,
    `<meta name="twitter:description" content="${escapeHtmlAttr(description)}" />`,
    `<script type="application/ld+json">${buildProfileJsonLd(entry, locale, title, description, canonicalUrl, options.profile)}</script>`,
  );

  let html = templateHtml
    .replace(/<html lang="[^"]*">/, () => `<html lang="${locale}">`)
    .replace(
      /<title>[^<]*<\/title>/,
      () => `<title>${escapeHtmlAttr(title)}</title>`,
    )
    .replace(
      /<meta name="description" content="[^"]*"\s*\/>/,
      () =>
        `<meta name="description" content="${escapeHtmlAttr(description)}" />`,
    )
    .replace('<!-- PROFILE_META_PLACEHOLDER -->', () =>
      metaLines.join('\n    '),
    );

  if (options.fontPreloadHrefs) {
    html = replaceFontPreloads(html, options.fontPreloadHrefs);
  }

  if (options.bodyHtml !== undefined) {
    html = html.replace(
      '<div id="root"></div>',
      () => `<div id="root">${options.bodyHtml}</div>`,
    );
  }

  return html;
}

export function buildSitemapXml(
  enSlugs: readonly string[],
  ruSlugs: readonly string[],
): string {
  const enSet = new Set(enSlugs);
  const ruSet = new Set(ruSlugs);
  const allSlugs = Array.from(new Set([...enSlugs, ...ruSlugs])).sort();

  const lines: string[] = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"',
    '        xmlns:xhtml="http://www.w3.org/1999/xhtml">',
    '  <url>',
    `    <loc>${SITE_ORIGIN}/</loc>`,
    `    <xhtml:link rel="alternate" hreflang="en" href="${SITE_ORIGIN}/" />`,
    `    <xhtml:link rel="alternate" hreflang="ru" href="${SITE_ORIGIN}/ru/" />`,
    `    <xhtml:link rel="alternate" hreflang="x-default" href="${SITE_ORIGIN}/" />`,
    '  </url>',
    '  <url>',
    `    <loc>${SITE_ORIGIN}/ru/</loc>`,
    `    <xhtml:link rel="alternate" hreflang="en" href="${SITE_ORIGIN}/" />`,
    `    <xhtml:link rel="alternate" hreflang="ru" href="${SITE_ORIGIN}/ru/" />`,
    `    <xhtml:link rel="alternate" hreflang="x-default" href="${SITE_ORIGIN}/" />`,
    '  </url>',
    '  <url>',
    `    <loc>${SITE_ORIGIN}/timeline/</loc>`,
    `    <xhtml:link rel="alternate" hreflang="en" href="${SITE_ORIGIN}/timeline/" />`,
    `    <xhtml:link rel="alternate" hreflang="ru" href="${SITE_ORIGIN}/ru/timeline/" />`,
    `    <xhtml:link rel="alternate" hreflang="x-default" href="${SITE_ORIGIN}/timeline/" />`,
    '  </url>',
    '  <url>',
    `    <loc>${SITE_ORIGIN}/ru/timeline/</loc>`,
    `    <xhtml:link rel="alternate" hreflang="en" href="${SITE_ORIGIN}/timeline/" />`,
    `    <xhtml:link rel="alternate" hreflang="ru" href="${SITE_ORIGIN}/ru/timeline/" />`,
    `    <xhtml:link rel="alternate" hreflang="x-default" href="${SITE_ORIGIN}/timeline/" />`,
    '  </url>',
    '  <url>',
    `    <loc>${SITE_ORIGIN}/profiles/</loc>`,
    `    <xhtml:link rel="alternate" hreflang="en" href="${SITE_ORIGIN}/profiles/" />`,
    `    <xhtml:link rel="alternate" hreflang="ru" href="${SITE_ORIGIN}/ru/profiles/" />`,
    `    <xhtml:link rel="alternate" hreflang="x-default" href="${SITE_ORIGIN}/profiles/" />`,
    '  </url>',
    '  <url>',
    `    <loc>${SITE_ORIGIN}/ru/profiles/</loc>`,
    `    <xhtml:link rel="alternate" hreflang="en" href="${SITE_ORIGIN}/profiles/" />`,
    `    <xhtml:link rel="alternate" hreflang="ru" href="${SITE_ORIGIN}/ru/profiles/" />`,
    `    <xhtml:link rel="alternate" hreflang="x-default" href="${SITE_ORIGIN}/profiles/" />`,
    '  </url>',
  ];

  for (const slug of allSlugs) {
    const hasEn = enSet.has(slug);
    const hasRu = ruSet.has(slug);
    const enUrl = `${SITE_ORIGIN}/${slug}/`;
    const ruUrl = `${SITE_ORIGIN}/ru/${slug}/`;
    const alternates: string[] = [];
    if (hasEn) {
      alternates.push(
        `    <xhtml:link rel="alternate" hreflang="en" href="${enUrl}" />`,
      );
    }
    if (hasRu) {
      alternates.push(
        `    <xhtml:link rel="alternate" hreflang="ru" href="${ruUrl}" />`,
      );
    }
    if (hasEn) {
      alternates.push(
        `    <xhtml:link rel="alternate" hreflang="x-default" href="${enUrl}" />`,
      );
    }
    if (hasEn) {
      lines.push(
        '  <url>',
        `    <loc>${enUrl}</loc>`,
        ...alternates,
        '  </url>',
      );
    }
    if (hasRu) {
      lines.push(
        '  <url>',
        `    <loc>${ruUrl}</loc>`,
        ...alternates,
        '  </url>',
      );
    }
  }

  lines.push('</urlset>', '');
  return lines.join('\n');
}

async function emitLocaleProfilePages(
  locale: 'en' | 'ru',
  entities: ReadonlyMap<string, ProfileShellEntry>,
  siblingEntities: ReadonlyMap<string, ProfileShellEntry>,
  templateHtml: string,
  outDir: string,
  resolvedConfig: ResolvedConfig,
  fontPreloadHrefs?: readonly string[],
): Promise<void> {
  if (entities.size === 0) return;

  await withSsrServer(locale, resolvedConfig, async (server) => {
    const [
      { ProfilePageApp },
      { createMemoryEntityContentStore, createViteDatasetLoader },
    ] = await Promise.all([
      server.ssrLoadModule(
        resolve(resolvedConfig.root, 'src/app/profile/ProfilePageApp.tsx'),
      ),
      server.ssrLoadModule(
        resolve(resolvedConfig.root, 'src/shared/api/index.ts'),
      ),
    ]);

    const datasetLoader = createViteDatasetLoader({ locale });
    await datasetLoader.loadCore();

    for (const [slug, entry] of entities) {
      const profilePath = resolve(
        BUILT_DATA_DIR,
        'profiles',
        locale,
        `${slug}.json`,
      );
      if (!existsSync(profilePath)) {
        throw new Error(
          `o-tempora:profile-shells: missing Profile JSON "${profilePath}"`,
        );
      }
      const profile = JSON.parse(readFileSync(profilePath, 'utf8')) as Profile;
      const contentStore = createMemoryEntityContentStore({
        profiles: { [`${locale}/${slug}`]: profile },
        eager: true,
      });

      const hasEn = locale === 'en' ? true : siblingEntities.has(slug);
      const hasRu = locale === 'ru' ? true : siblingEntities.has(slug);
      const hasSiblingLocale = locale === 'en' ? hasRu : hasEn;

      const bodyHtml = renderToString(
        createElement(ProfilePageApp, {
          datasetLoader,
          contentStore,
          initialSlug: slug,
          hasSiblingLocale,
        }),
      );

      const dir =
        locale === 'ru' ? resolve(outDir, 'ru', slug) : resolve(outDir, slug);
      mkdirSync(dir, { recursive: true });
      writeFileSync(
        resolve(dir, 'index.html'),
        renderProfileShellHtml(templateHtml, entry, locale, hasEn, hasRu, {
          bodyHtml,
          fontPreloadHrefs,
          profile,
        }),
      );
    }
  });
}

export function profileShellsPlugin(): Plugin {
  let outDir = '';
  let isBuild = false;
  let resolvedConfig: ResolvedConfig;

  return {
    name: 'o-tempora:profile-shells',
    configResolved(config) {
      resolvedConfig = config;
      outDir = resolve(config.root, config.build.outDir);
      isBuild = config.command === 'build';
    },
    configureServer(server) {
      server.middlewares.use((req, _res, next) => {
        if (!req.url || (req.method !== 'GET' && req.method !== 'HEAD')) {
          return next();
        }
        const url = new URL(req.url, 'http://localhost');
        const parsed = parseProfilePath(url.pathname);
        if (!parsed) return next();

        const profileJson = resolve(
          BUILT_DATA_DIR,
          'profiles',
          parsed.locale,
          `${parsed.slug}.json`,
        );
        if (!existsSync(profileJson)) return next();

        const profiledEntities = loadProfiledEntities(
          BUILT_DATA_DIR,
          parsed.locale,
        );
        if (!profiledEntities.has(parsed.slug)) return next();

        req.url = `/profile/index.html${url.search}`;
        return next();
      });
    },
    transformIndexHtml(html, ctx) {
      if (isBuild || !ctx.originalUrl) return html;
      const url = new URL(ctx.originalUrl, 'http://localhost');
      const parsed = parseProfilePath(url.pathname);
      if (!parsed) return html;
      const enEntities = loadProfiledEntities(BUILT_DATA_DIR, 'en');
      const ruEntities = loadProfiledEntities(BUILT_DATA_DIR, 'ru');
      const entry =
        parsed.locale === 'ru'
          ? ruEntities.get(parsed.slug)
          : enEntities.get(parsed.slug);
      if (!entry) return html;
      const profilePath = resolve(
        BUILT_DATA_DIR,
        'profiles',
        parsed.locale,
        `${parsed.slug}.json`,
      );
      const profile = existsSync(profilePath)
        ? (JSON.parse(readFileSync(profilePath, 'utf8')) as Profile)
        : undefined;
      return renderProfileShellHtml(
        html,
        entry,
        parsed.locale,
        enEntities.has(parsed.slug),
        ruEntities.has(parsed.slug),
        { profile },
      );
    },
    async closeBundle() {
      if (!isBuild) return;
      const templatePath = resolve(outDir, 'profile', 'index.html');
      if (!existsSync(templatePath)) {
        throw new Error(
          `o-tempora:profile-shells: missing compiled template "${templatePath}"`,
        );
      }

      const enEntities = loadProfiledEntities(BUILT_DATA_DIR, 'en');
      const ruEntities = loadProfiledEntities(BUILT_DATA_DIR, 'ru');
      assertNoReservedProfileSlugs(enEntities.keys(), ruEntities.keys());

      const templateHtml = readFileSync(templatePath, 'utf8');
      const assetsDir = resolve(outDir, 'assets');
      const assetFileNames = existsSync(assetsDir)
        ? readdirSync(assetsDir).map((name) => `assets/${name}`)
        : [];
      const ruFontPreloadHrefs = criticalFontPreloadHrefs(
        assetFileNames,
        'ru',
        'profile',
      );

      try {
        await emitLocaleProfilePages(
          'en',
          enEntities,
          ruEntities,
          templateHtml,
          outDir,
          resolvedConfig,
        );
        await emitLocaleProfilePages(
          'ru',
          ruEntities,
          enEntities,
          templateHtml,
          outDir,
          resolvedConfig,
          ruFontPreloadHrefs,
        );
      } finally {
        await closeSsrServers(resolvedConfig);
      }

      // Remove intermediate /profile/ entry so /profile/ returns 404.
      rmSync(resolve(outDir, 'profile'), { recursive: true, force: true });

      // Write sitemap.xml including all emitted Profile Pages.
      writeFileSync(
        resolve(outDir, 'sitemap.xml'),
        buildSitemapXml([...enEntities.keys()], [...ruEntities.keys()]),
      );
    },
  };
}
