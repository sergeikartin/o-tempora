import type { IndexHtmlTransformContext, Plugin } from 'vite';
import { type EntryKind, type EntryLocale, htmlEntry } from './html-entry.ts';

type BundleOutput = NonNullable<IndexHtmlTransformContext['bundle']>[string];
type Asset = Extract<BundleOutput, { type: 'asset' }>;

// Preload only the font variants used in the prerendered first viewport.
const CRITICAL_TIMELINE_FONT_PATTERN_EN =
  /^assets\/(?:golos-text-latin-(?:400|600|700)|golos-text-latin-ext-400|brygada-1918-latin-600)-normal-.*\.woff2$/;

const CRITICAL_PROFILE_FONT_PATTERN_EN =
  /^assets\/(?:golos-text-latin-(?:400|600|700)|golos-text-latin-ext-400|brygada-1918-latin-(?:400|600))-normal-.*\.woff2$/;

const CRITICAL_LANDING_FONT_PATTERN_EN =
  /^assets\/(?:golos-text-latin-(?:400|600)|brygada-1918-latin-600)-normal-.*\.woff2$/;

const CRITICAL_TIMELINE_FONT_PATTERN_RU =
  /^assets\/(?:golos-text-(?:latin|cyrillic)-(?:400|600|700)|brygada-1918-(?:latin|cyrillic)-600)-normal-.*\.woff2$/;

const CRITICAL_PROFILE_FONT_PATTERN_RU =
  /^assets\/(?:golos-text-(?:latin|cyrillic)-(?:400|600|700)|brygada-1918-(?:latin|cyrillic)-(?:400|600))-normal-.*\.woff2$/;

const CRITICAL_LANDING_FONT_PATTERN_RU =
  /^assets\/(?:golos-text-(?:latin|cyrillic)-(?:400|600)|brygada-1918-(?:latin|cyrillic)-600)-normal-.*\.woff2$/;

const CRITICAL_FONT_PATTERN_BY_LOCALE: Record<
  EntryLocale,
  Record<EntryKind, RegExp>
> = {
  en: {
    timeline: CRITICAL_TIMELINE_FONT_PATTERN_EN,
    landing: CRITICAL_LANDING_FONT_PATTERN_EN,
    profiles: CRITICAL_LANDING_FONT_PATTERN_EN,
    profile: CRITICAL_PROFILE_FONT_PATTERN_EN,
    entry: CRITICAL_PROFILE_FONT_PATTERN_EN,
  },
  ru: {
    timeline: CRITICAL_TIMELINE_FONT_PATTERN_RU,
    landing: CRITICAL_LANDING_FONT_PATTERN_RU,
    profiles: CRITICAL_LANDING_FONT_PATTERN_RU,
    profile: CRITICAL_PROFILE_FONT_PATTERN_RU,
    entry: CRITICAL_PROFILE_FONT_PATTERN_RU,
  },
};

export function criticalFontPreloadHrefs(
  assetFileNames: readonly string[],
  locale: EntryLocale,
  kind: EntryKind,
): string[] {
  const pattern = CRITICAL_FONT_PATTERN_BY_LOCALE[locale][kind];
  return assetFileNames
    .filter((fileName) => pattern.test(fileName))
    .sort()
    .map((fileName) => `/${fileName}`);
}

export function criticalFontPreloadPlugin(): Plugin {
  return {
    name: 'o-tempora:critical-font-preload',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(_html, ctx) {
        if (!ctx.bundle) return [];
        const { locale, kind } = htmlEntry(ctx.path);
        const assetFileNames = Object.values(ctx.bundle)
          .filter((output): output is Asset => output.type === 'asset')
          .map((asset) => asset.fileName);
        return criticalFontPreloadHrefs(assetFileNames, locale, kind).map(
          (href) => ({
            tag: 'link',
            injectTo: 'head-prepend' as const,
            attrs: {
              rel: 'preload',
              href,
              as: 'font',
              type: 'font/woff2',
              crossorigin: '',
            },
          }),
        );
      },
    },
  };
}
