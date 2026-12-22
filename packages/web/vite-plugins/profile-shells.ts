import {
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { resolve } from 'node:path';
import { BUILT_DATA_DIR } from '@o-tempora/data-pipeline/data-dir';
import {
  isReservedRootSlug,
  type MarkDataset,
  type Person,
} from '@o-tempora/shared-types';
import type { Plugin } from 'vite';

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
  birthYear: number;
  deathYear?: number;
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

function formatShellLifespan(
  entry: ProfileShellEntry,
  locale: 'en' | 'ru',
): string {
  const start = formatShellYear(entry.birthYear, locale);
  if (entry.deathYear === undefined) return start;
  return `${start}–${formatShellYear(entry.deathYear, locale)}`;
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

export function loadProfiledPeople(
  dataDir: string,
  locale: 'en' | 'ru',
): Map<string, ProfileShellEntry> {
  const suffix = locale === 'ru' ? '.ru' : '';
  const result = new Map<string, ProfileShellEntry>();
  for (const tier of ['core', 'extended'] as const) {
    const file = resolve(dataDir, `marks.${tier}${suffix}.json`);
    if (!existsSync(file)) continue;
    const dataset = JSON.parse(readFileSync(file, 'utf8')) as MarkDataset;
    for (const person of dataset.people as Person[]) {
      if (!person.hasProfile) continue;
      result.set(person.slug, {
        slug: person.slug,
        name: person.name,
        tagline: person.tagline,
        birthYear: person.lifespan.start.year,
        deathYear: person.lifespan.end?.year,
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

export function renderProfileShellHtml(
  templateHtml: string,
  entry: ProfileShellEntry,
  locale: 'en' | 'ru',
  hasEn: boolean,
  hasRu: boolean,
): string {
  const title = `${entry.name} — O Tempora`;
  const lifespan = formatShellLifespan(entry, locale);
  const description = entry.tagline
    ? `${entry.name} (${lifespan}) — ${entry.tagline}.`
    : `${entry.name} (${lifespan}) — O Tempora.`;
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

  return templateHtml
    .replace(/<html lang="[^"]*">/, `<html lang="${locale}">`)
    .replace(/<title>[^<]*<\/title>/, `<title>${escapeHtmlAttr(title)}</title>`)
    .replace(
      /<meta name="description" content="[^"]*"\s*\/>/,
      `<meta name="description" content="${escapeHtmlAttr(description)}" />`,
    )
    .replace('<!-- PROFILE_META_PLACEHOLDER -->', metaLines.join('\n    '));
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
    `    <xhtml:link rel="alternate" hreflang="x-default" href="${SITE_ORIGIN}/" />`,
    '  </url>',
    '  <url>',
    `    <loc>${SITE_ORIGIN}/ru/timeline/</loc>`,
    `    <xhtml:link rel="alternate" hreflang="en" href="${SITE_ORIGIN}/timeline/" />`,
    `    <xhtml:link rel="alternate" hreflang="ru" href="${SITE_ORIGIN}/ru/timeline/" />`,
    `    <xhtml:link rel="alternate" hreflang="x-default" href="${SITE_ORIGIN}/" />`,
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

export function profileShellsPlugin(): Plugin {
  let outDir = '';
  let isBuild = false;

  return {
    name: 'o-tempora:profile-shells',
    configResolved(config) {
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

        // Only match profiled People (Conflicts/Milestones stay on /timeline/?e=).
        const profiledPeople = loadProfiledPeople(
          BUILT_DATA_DIR,
          parsed.locale,
        );
        if (!profiledPeople.has(parsed.slug)) return next();

        req.url = `/profile/index.html${url.search}`;
        return next();
      });
    },
    transformIndexHtml(html, ctx) {
      if (isBuild || !ctx.originalUrl) return html;
      const url = new URL(ctx.originalUrl, 'http://localhost');
      const parsed = parseProfilePath(url.pathname);
      if (!parsed) return html;
      const enPeople = loadProfiledPeople(BUILT_DATA_DIR, 'en');
      const ruPeople = loadProfiledPeople(BUILT_DATA_DIR, 'ru');
      const entry =
        parsed.locale === 'ru'
          ? ruPeople.get(parsed.slug)
          : enPeople.get(parsed.slug);
      if (!entry) return html;
      return renderProfileShellHtml(
        html,
        entry,
        parsed.locale,
        enPeople.has(parsed.slug),
        ruPeople.has(parsed.slug),
      );
    },
    closeBundle() {
      if (!isBuild) return;
      const templatePath = resolve(outDir, 'profile', 'index.html');
      if (!existsSync(templatePath)) {
        throw new Error(
          `o-tempora:profile-shells: missing compiled template "${templatePath}"`,
        );
      }

      const enPeople = loadProfiledPeople(BUILT_DATA_DIR, 'en');
      const ruPeople = loadProfiledPeople(BUILT_DATA_DIR, 'ru');
      assertNoReservedProfileSlugs(enPeople.keys(), ruPeople.keys());

      const templateHtml = readFileSync(templatePath, 'utf8');

      for (const [slug, entry] of enPeople) {
        const dir = resolve(outDir, slug);
        mkdirSync(dir, { recursive: true });
        writeFileSync(
          resolve(dir, 'index.html'),
          renderProfileShellHtml(
            templateHtml,
            entry,
            'en',
            true,
            ruPeople.has(slug),
          ),
        );
      }

      for (const [slug, entry] of ruPeople) {
        const dir = resolve(outDir, 'ru', slug);
        mkdirSync(dir, { recursive: true });
        writeFileSync(
          resolve(dir, 'index.html'),
          renderProfileShellHtml(
            templateHtml,
            entry,
            'ru',
            enPeople.has(slug),
            true,
          ),
        );
      }

      // Remove intermediate /profile/ entry so /profile/ returns 404.
      rmSync(resolve(outDir, 'profile'), { recursive: true, force: true });

      // Write sitemap.xml including all emitted Profile Pages.
      writeFileSync(
        resolve(outDir, 'sitemap.xml'),
        buildSitemapXml([...enPeople.keys()], [...ruPeople.keys()]),
      );
    },
  };
}
