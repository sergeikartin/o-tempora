import type { IndexHtmlTransformContext } from 'vite';
import { expect, test } from 'vitest';
import { criticalCssPlugin } from './critical-css';

type Bundle = NonNullable<IndexHtmlTransformContext['bundle']>;

function asset(fileName: string, source: string) {
  return {
    type: 'asset' as const,
    fileName,
    originalFileName: null,
    originalFileNames: [],
    source,
    name: undefined,
    names: [],
  };
}

// Mirrors what CSS Modules actually emits for TimelineCanvas.module.css's
// .wrapper/.scrollContainer (`._<local>_<perFileHash>_<n>`) plus one
// unrelated, non-critical class the DOM-presence heuristic should still be
// free to drop — proving allowRules force-includes only what it targets
// rather than beasties inlining the whole stylesheet.
const CSS = `
._wrapper_1hltw_1{flex-direction:column;flex:auto;height:100vh;display:flex}
._scrollContainer_1hltw_54{overflow-x:scroll;cursor:grab}
._drawerToggle_1hltw_10{position:absolute;top:8px}
`;

const bundle = {
  'assets/main-test.css': asset('assets/main-test.css', CSS),
} as unknown as Bundle;

const HTML = `<!doctype html>
<html lang="en">
  <head>
    <link rel="stylesheet" crossorigin href="/assets/main-test.css">
  </head>
  <body>
    <div id="root"></div>
  </body>
</html>`;

async function processedHtml(
  html: string,
  transformBundle: Bundle | undefined,
  path = '/index.html',
) {
  const plugin = criticalCssPlugin();
  const hook = plugin.transformIndexHtml;
  if (!hook || typeof hook === 'function') {
    throw new Error('expected an object-form transformIndexHtml hook');
  }
  const handler = hook.handler as unknown as (
    html: string,
    ctx: IndexHtmlTransformContext,
  ) => Promise<string>;
  return handler(html, {
    path,
    filename: path,
    bundle: transformBundle,
  } as IndexHtmlTransformContext);
}

test('force-includes the TimelineCanvas layout selectors container.clientWidth depends on', async () => {
  const result = await processedHtml(HTML, bundle);
  expect(result).toMatch(/<style>[^<]*\._wrapper_1hltw_1\{[^}]*height:100vh/);
  expect(result).toMatch(
    /<style>[^<]*\._scrollContainer_1hltw_54\{[^}]*overflow-x:scroll/,
  );
});

test('does not force-include unrelated selectors the DOM-presence heuristic would drop', async () => {
  const result = await processedHtml(HTML, bundle);
  const inlined = result.match(/<style>([^<]*)<\/style>/)?.[1] ?? '';
  expect(inlined).not.toContain('_drawerToggle_1hltw_10');
});

test('defers the original stylesheet instead of leaving it render-blocking', async () => {
  const result = await processedHtml(HTML, bundle);
  expect(result).toContain('media="print"');
  expect(result).toContain(
    '<noscript><link rel="stylesheet" crossorigin href="/assets/main-test.css"></noscript>',
  );
});

test('is a no-op when no bundle is present (dev server)', async () => {
  const result = await processedHtml(HTML, undefined);
  expect(result).toBe(HTML);
});

test('inlines the full timeline entry stylesheet on timeline pages so client-mounted controls never flash unstyled', async () => {
  const timelineCss = `
._ridge_g3jds_104{display:block;width:100%;height:100%}
._peopleArea_g3jds_118{fill:var(--color-text-primary);fill-opacity:.24}
._track_vaa4o_5{position:relative;height:24px}
@keyframes _fadeIn_g3jds_1{0%{opacity:0}}
`;
  const topBarCss = `
._topBar_1osix_1{display:flex}
._panel_4n4pz_15{position:fixed;right:0}
`;
  const timelineBundle = {
    'assets/top-bar-test.css': asset('assets/top-bar-test.css', topBarCss),
    'assets/main-test.css': asset('assets/main-test.css', timelineCss),
  } as unknown as Bundle;
  const timelineHtml = `<!doctype html>
<html lang="ru">
  <head>
    <link rel="stylesheet" crossorigin href="/assets/top-bar-test.css">
    <link rel="stylesheet" crossorigin href="/assets/main-test.css">
  </head>
  <body>
    <div id="root"><header class="_topBar_1osix_1"></header></div>
  </body>
</html>`;

  for (const path of ['/timeline/index.html', '/ru/timeline/index.html']) {
    const result = await processedHtml(timelineHtml, timelineBundle, path);
    // All rules from the timeline entry chunk (Minimap, Scrubber, keyframes)
    // are inlined without a deferred media="print" link.
    expect(result).toContain('._ridge_g3jds_104{');
    expect(result).toContain('._peopleArea_g3jds_118{');
    expect(result).toContain('._track_vaa4o_5{');
    expect(result).toContain('@keyframes _fadeIn_g3jds_1');
    expect(result).not.toContain('href="/assets/main-test.css"');

    // Shared stylesheets remain pruned and deferred by Beasties, and stay
    // ordered before the inlined timeline stylesheet in the cascade.
    expect(result).toContain('href="/assets/top-bar-test.css"');
    expect(result).toContain('media="print"');
    const inlinedStyles = [...result.matchAll(/<style>([\s\S]*?)<\/style>/g)]
      .map((match) => match[1])
      .join('\n');
    expect(inlinedStyles).toContain('_topBar_1osix_1');
    expect(inlinedStyles).not.toContain('_panel_4n4pz_15');
    expect(result.indexOf('href="/assets/top-bar-test.css"')).toBeLessThan(
      result.indexOf('._ridge_g3jds_104{'),
    );
  }
});
