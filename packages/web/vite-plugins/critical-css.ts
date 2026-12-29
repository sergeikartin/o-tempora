import Beasties from 'beasties';
import type { IndexHtmlTransformContext, Plugin } from 'vite';
import { htmlEntry } from './html-entry.ts';

type Bundle = NonNullable<IndexHtmlTransformContext['bundle']>;
type BundleOutput = Bundle[string];
type Asset = Extract<BundleOutput, { type: 'asset' }>;

function assetSource(asset: Asset): string {
  return typeof asset.source === 'string'
    ? asset.source
    : Buffer.from(asset.source).toString('utf-8');
}

function readBundledStylesheet(bundle: Bundle, filename: string): string {
  const key = filename.replace(/\\/g, '/').replace(/^\/+/, '');
  const output = bundle[key];
  if (output?.type !== 'asset') {
    throw new Error(
      `o-tempora:critical-css: no bundled stylesheet for "${filename}"`,
    );
  }
  return assetSource(output);
}

// Beasties decides what's critical by matching selectors against elements in
// the HTML it's given. This plugin runs after the prerender, so #root holds the
// real default-viewport markup, but the rules TimelineCanvas's measurement
// depends on are force-included anyway: container.clientWidth is measured
// synchronously in a useLayoutEffect (TimelineCanvas.tsx) before first paint,
// before a deferred stylesheet could load, so `.wrapper`/`.scrollContainer`
// (TimelineCanvas.module.css) go in via `allowRules`, independent of which
// marks happen to be prerendered. CSS Modules mangles them to
// `._wrapper_<hash>_<n>` (hash per source file, not per build), hence the
// prefix match.
const CRITICAL_TIMELINE_LAYOUT_SELECTORS = [
  /^\._wrapper_/,
  /^\._scrollContainer_/,
];

// The timeline entry stylesheet (`assets/main-<hash>.css`) holds CSS Modules
// for controls that mount on client hydration rather than during SSR — desktop
// Minimap (idle-mounted), mobile Scrubber (`useIsMobileViewport`), and the
// `?e=<slug>` era lens (`useEraLens`). Because Beasties defers stylesheets with
// `media="print"` (lowest network priority), JS hydration regularly outruns the
// deferred CSS and renders those controls unstyled (most visibly, the Minimap
// SVG expanding to its full aspect ratio in default black fill). Inlining this
// entry stylesheet in place preserves its cascade position after the shared
// stylesheets while keeping shared chrome (TopBar FiltersPanel, SearchInput
// dropdown) pruned and deferred by Beasties.
const TIMELINE_ENTRY_CSS_PATTERN = /^assets\/main-[^/]+\.css$/;
const STYLESHEET_LINK_TAG = /<link\b[^>]*\brel=["']stylesheet["'][^>]*>/gi;
const HREF_ATTR = /\bhref=["']([^"']+)["']/i;

function extractTimelineEntryStylesheets(
  html: string,
  bundle: Bundle,
): { html: string; inlinedCss: string[] } {
  const inlinedCss: string[] = [];
  const nextHtml = html.replace(STYLESHEET_LINK_TAG, (tag) => {
    const href = tag.match(HREF_ATTR)?.[1];
    if (!href) return tag;
    const key = href.replace(/\\/g, '/').replace(/^\/+/, '');
    if (!TIMELINE_ENTRY_CSS_PATTERN.test(key)) return tag;
    inlinedCss.push(readBundledStylesheet(bundle, key).trim());
    return '';
  });
  return { html: nextHtml, inlinedCss };
}

export function criticalCssPlugin(): Plugin {
  return {
    name: 'o-tempora:critical-css',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      async handler(html, ctx) {
        const bundle = ctx.bundle;
        if (!bundle) return html;
        const { kind } = htmlEntry(ctx.path);
        if (kind === 'profile' || kind === 'entry') return html;
        const { html: inputHtml, inlinedCss } =
          kind === 'timeline'
            ? extractTimelineEntryStylesheets(html, bundle)
            : { html, inlinedCss: [] };
        const beasties = new Beasties({
          path: '/',
          publicPath: '/',
          preload: 'media',
          allowRules: CRITICAL_TIMELINE_LAYOUT_SELECTORS,
          // The @font-face rules otherwise live only in the deferred
          // stylesheet, so the preloaded fonts wouldn't be wired to any
          // family until after first paint.
          inlineFonts: true,
          logLevel: 'warn',
        });
        // Beasties normally reads stylesheets from disk, but dist/ isn't written yet
        // (transformIndexHtml runs against the in-memory bundle), so take the CSS from
        // ctx.bundle by the fileName Rollup emitted it under (always forward-slashed,
        // per Rollup's OutputAsset contract).
        beasties.readFile = (filename: string) =>
          readBundledStylesheet(bundle, filename);
        const processed = await beasties.process(inputHtml);
        if (inlinedCss.length === 0) return processed;
        // Inject after Beasties so it doesn't prune inline styles, and right
        // before </head> so the timeline stylesheet stays last in the cascade
        // after the deferred shared stylesheets flip to media="all".
        const styleTags = inlinedCss
          .map((css) => `<style>${css}</style>`)
          .join('');
        return processed.replace('</head>', () => `${styleTags}</head>`);
      },
    },
  };
}
