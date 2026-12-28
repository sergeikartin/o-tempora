import type { IndexHtmlTransformContext } from 'vite';
import { expect, test } from 'vitest';
import { criticalFontPreloadPlugin } from './critical-font-preload';

type Bundle = NonNullable<IndexHtmlTransformContext['bundle']>;

function asset(fileName: string) {
  return {
    type: 'asset' as const,
    fileName,
    originalFileName: null,
    originalFileNames: [],
    source: '',
    name: undefined,
    names: [],
  };
}

function chunk(fileName: string) {
  return {
    type: 'chunk' as const,
    fileName,
    facadeModuleId: null,
    name: fileName,
    isEntry: true,
    isDynamicEntry: false,
    moduleIds: [],
    exports: [],
    modules: {},
    imports: [],
    dynamicImports: [],
    code: '',
    map: null,
    sourcemapFileName: null,
    preliminaryFileName: fileName,
  };
}

const bundle = {
  'assets/golos-text-latin-400-normal-abc.woff2': asset(
    'assets/golos-text-latin-400-normal-abc.woff2',
  ),
  'assets/golos-text-latin-700-normal-def.woff2': asset(
    'assets/golos-text-latin-700-normal-def.woff2',
  ),
  'assets/golos-text-latin-500-normal-yzz.woff2': asset(
    'assets/golos-text-latin-500-normal-yzz.woff2',
  ),
  'assets/golos-text-latin-600-normal-ghi.woff2': asset(
    'assets/golos-text-latin-600-normal-ghi.woff2',
  ),
  'assets/golos-text-latin-ext-400-normal-jkl.woff2': asset(
    'assets/golos-text-latin-ext-400-normal-jkl.woff2',
  ),
  'assets/golos-text-latin-ext-600-normal-jkm.woff2': asset(
    'assets/golos-text-latin-ext-600-normal-jkm.woff2',
  ),
  'assets/golos-text-cyrillic-400-normal-c40.woff2': asset(
    'assets/golos-text-cyrillic-400-normal-c40.woff2',
  ),
  'assets/golos-text-cyrillic-600-normal-c60.woff2': asset(
    'assets/golos-text-cyrillic-600-normal-c60.woff2',
  ),
  'assets/golos-text-cyrillic-700-normal-c70.woff2': asset(
    'assets/golos-text-cyrillic-700-normal-c70.woff2',
  ),
  'assets/golos-text-latin-400-normal-pqr.woff': asset(
    'assets/golos-text-latin-400-normal-pqr.woff',
  ),
  'assets/brygada-1918-latin-400-normal-st0.woff2': asset(
    'assets/brygada-1918-latin-400-normal-st0.woff2',
  ),
  'assets/brygada-1918-cyrillic-400-normal-c41.woff2': asset(
    'assets/brygada-1918-cyrillic-400-normal-c41.woff2',
  ),
  'assets/brygada-1918-latin-600-normal-stu.woff2': asset(
    'assets/brygada-1918-latin-600-normal-stu.woff2',
  ),
  'assets/brygada-1918-cyrillic-600-normal-c61.woff2': asset(
    'assets/brygada-1918-cyrillic-600-normal-c61.woff2',
  ),
  'assets/brygada-1918-latin-ext-600-normal-stv.woff2': asset(
    'assets/brygada-1918-latin-ext-600-normal-stv.woff2',
  ),
  'assets/main-vwx.js': chunk('assets/main-vwx.js'),
  // The real rolldown output types are opaque native handles that plain
  // fixtures can't satisfy structurally; this plugin only ever reads the
  // plain fields above, so the cast is safe for a test double.
} as unknown as Bundle;

type PreloadTag = {
  attrs: {
    href: string;
    rel: string;
    as: string;
    type: string;
    crossorigin: string;
  };
};

function preloadedFontTags(
  transformBundle: Bundle | undefined,
  path = '/timeline/index.html',
) {
  const plugin = criticalFontPreloadPlugin();
  const hook = plugin.transformIndexHtml;
  if (!hook || typeof hook === 'function') {
    throw new Error('expected an object-form transformIndexHtml hook');
  }
  const handler = hook.handler as unknown as (
    html: string,
    ctx: IndexHtmlTransformContext,
  ) => PreloadTag[];
  return handler('', {
    path,
    filename: path,
    bundle: transformBundle,
  } as IndexHtmlTransformContext);
}

test('preloads the latin 400/600/700, latin-ext 400, and brygada-1918-latin 600 woff2 files on EN timeline', () => {
  const hrefs = preloadedFontTags(bundle)
    .map((tag) => tag.attrs.href)
    .sort();
  expect(hrefs).toEqual([
    '/assets/brygada-1918-latin-600-normal-stu.woff2',
    '/assets/golos-text-latin-400-normal-abc.woff2',
    '/assets/golos-text-latin-600-normal-ghi.woff2',
    '/assets/golos-text-latin-700-normal-def.woff2',
    '/assets/golos-text-latin-ext-400-normal-jkl.woff2',
  ]);
});

test('preloads latin and cyrillic faces on RU timeline', () => {
  const hrefs = preloadedFontTags(bundle, '/ru/timeline/index.html')
    .map((tag) => tag.attrs.href)
    .sort();
  expect(hrefs).toEqual([
    '/assets/brygada-1918-cyrillic-600-normal-c61.woff2',
    '/assets/brygada-1918-latin-600-normal-stu.woff2',
    '/assets/golos-text-cyrillic-400-normal-c40.woff2',
    '/assets/golos-text-cyrillic-600-normal-c60.woff2',
    '/assets/golos-text-cyrillic-700-normal-c70.woff2',
    '/assets/golos-text-latin-400-normal-abc.woff2',
    '/assets/golos-text-latin-600-normal-ghi.woff2',
    '/assets/golos-text-latin-700-normal-def.woff2',
  ]);
});

test('preloads only the landing faces on the landing entries', () => {
  expect(
    preloadedFontTags(bundle, '/index.html')
      .map((tag) => tag.attrs.href)
      .sort(),
  ).toEqual([
    '/assets/brygada-1918-latin-600-normal-stu.woff2',
    '/assets/golos-text-latin-400-normal-abc.woff2',
    '/assets/golos-text-latin-600-normal-ghi.woff2',
  ]);

  expect(
    preloadedFontTags(bundle, '/ru/index.html')
      .map((tag) => tag.attrs.href)
      .sort(),
  ).toEqual([
    '/assets/brygada-1918-cyrillic-600-normal-c61.woff2',
    '/assets/brygada-1918-latin-600-normal-stu.woff2',
    '/assets/golos-text-cyrillic-400-normal-c40.woff2',
    '/assets/golos-text-cyrillic-600-normal-c60.woff2',
    '/assets/golos-text-latin-400-normal-abc.woff2',
    '/assets/golos-text-latin-600-normal-ghi.woff2',
  ]);
});

test('sets font preload attributes required to avoid a double fetch', () => {
  const [tag] = preloadedFontTags(bundle).filter((t) =>
    t.attrs.href.includes('400'),
  );
  expect(tag?.attrs).toMatchObject({
    rel: 'preload',
    as: 'font',
    type: 'font/woff2',
    crossorigin: '',
  });
});

test('preloads Brygada 1918 400 alongside 600 on profile entries', () => {
  expect(
    preloadedFontTags(bundle, '/profile/index.html')
      .map((tag) => tag.attrs.href)
      .sort(),
  ).toEqual([
    '/assets/brygada-1918-latin-400-normal-st0.woff2',
    '/assets/brygada-1918-latin-600-normal-stu.woff2',
    '/assets/golos-text-latin-400-normal-abc.woff2',
    '/assets/golos-text-latin-600-normal-ghi.woff2',
    '/assets/golos-text-latin-700-normal-def.woff2',
    '/assets/golos-text-latin-ext-400-normal-jkl.woff2',
  ]);
});

test('returns nothing when no bundle is present (dev server)', () => {
  expect(preloadedFontTags(undefined)).toEqual([]);
});
