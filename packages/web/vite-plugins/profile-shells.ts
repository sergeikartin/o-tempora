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
import { withSsrServer } from './ssr-server.ts';

const SITE_ORIGIN = 'https://otempora.info';
const DEV_EXCLUDED_SEGMENTS = new Set([
  'src',
  'public',
  'node_modules',
  'profile',
]);

export interface ProfileShellEntry {
  slug: string;
  name: string;
  tagline: string;
  startYear: number;
  endYear?: number;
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
    const allEntries: Array<Person | Conflict | Milestone> = [
      ...dataset.people,
      ...dataset.conflicts,
      ...dataset.milestones,
    ];
    for (const entry of allEntries) {
      if (!entry.hasProfile) continue;
      result.set(entry.slug, {
        slug: entry.slug,
        name: entry.name,
        tagline: entry.tagline,
        ...extractShellYears(entry),
      });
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
  const title = `${entry.name} — O Tempora`;
  const dateSpan = formatShellDateSpan(entry, locale);
  const description = entry.tagline
    ? `${entry.name} (${dateSpan}) — ${entry.tagline}.`
    : `${entry.name} (${dateSpan}) — O Tempora.`;
  const canonicalPath =
    locale === 'ru' ? `/ru/${entry.slug}/` : `/${entry.slug}/`;
  const canonicalUrl = `${SITE_ORIGIN}${canonicalPath}`;
  const enUrl = `${SITE_ORIGIN}/${entry.slug}/`;
  const ruUrl = `${SITE_ORIGIN}/ru/${entry.slug}/`;

  const metaLines: string[] = [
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
    `<meta name="twitter:title" content="${escapeHtmlAttr(title)}" />`,
    `<meta name="twitter:description" content="${escapeHtmlAttr(description)}" />`,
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
      { createViteDatasetLoader },
      { createMemoryEntityContentStore },
    ] = await Promise.all([
      server.ssrLoadModule(
        resolve(resolvedConfig.root, 'src/app/profile/ProfilePageApp.tsx'),
      ),
      server.ssrLoadModule(resolve(resolvedConfig.root, 'src/app/datasets.ts')),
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
      return renderProfileShellHtml(
        html,
        entry,
        parsed.locale,
        enEntities.has(parsed.slug),
        ruEntities.has(parsed.slug),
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
