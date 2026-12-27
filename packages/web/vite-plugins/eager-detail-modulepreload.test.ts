import type { IndexHtmlTransformContext } from 'vite';
import { expect, test } from 'vitest';
import { eagerDetailModulePreloadPlugin } from './eager-detail-modulepreload';

type Bundle = NonNullable<IndexHtmlTransformContext['bundle']>;

function chunk(fileName: string, facadeModuleId: string | null) {
  return {
    type: 'chunk' as const,
    fileName,
    facadeModuleId,
    name: fileName,
    isEntry: false,
    isDynamicEntry: true,
    moduleIds: facadeModuleId ? [facadeModuleId] : [],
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

const bundle = {
  'assets/marks.core-abc.js': chunk(
    'assets/marks.core-abc.js',
    '/repo/packages/data-pipeline/dist/data/marks.core.json',
  ),
  'assets/marks.core.ru-jkl.js': chunk(
    'assets/marks.core.ru-jkl.js',
    '/repo/packages/data-pipeline/dist/data/marks.core.ru.json',
  ),
  'assets/marks.extended-stu.js': chunk(
    'assets/marks.extended-stu.js',
    '/repo/packages/data-pipeline/dist/data/marks.extended.json',
  ),
  'assets/marks.extended.ru-abc2.js': chunk(
    'assets/marks.extended.ru-abc2.js',
    '/repo/packages/data-pipeline/dist/data/marks.extended.ru.json',
  ),
  'assets/main-vwx.js': chunk('assets/main-vwx.js', '/repo/src/main.tsx'),
  'assets/golos-text-latin-400-normal-yz1.woff2': asset(
    'assets/golos-text-latin-400-normal-yz1.woff2',
  ),
  // The real rolldown output types are opaque native handles that plain
  // fixtures can't satisfy structurally; this plugin only ever reads the
  // plain fields above, so the cast is safe for a test double.
} as unknown as Bundle;

type PreloadTag = { attrs: { href: string; rel: string; crossorigin: string } };

function preloadedHrefs(path: string, transformBundle: Bundle | undefined) {
  const plugin = eagerDetailModulePreloadPlugin();
  const hook = plugin.transformIndexHtml;
  if (!hook || typeof hook === 'function') {
    throw new Error('expected an object-form transformIndexHtml hook');
  }
  const handler = hook.handler as unknown as (
    html: string,
    ctx: IndexHtmlTransformContext,
  ) => PreloadTag[];
  const result = handler('', {
    path,
    filename: path,
    bundle: transformBundle,
  } as IndexHtmlTransformContext);
  return result.map((tag) => tag.attrs.href);
}

test('preloads only the EN core chunk for the EN entry html, not extended', () => {
  expect(preloadedHrefs('/timeline/index.html', bundle).sort()).toEqual([
    '/assets/marks.core-abc.js',
  ]);
});

test('preloads only the RU core chunk for the RU entry html', () => {
  expect(preloadedHrefs('/ru/timeline/index.html', bundle).sort()).toEqual([
    '/assets/marks.core.ru-jkl.js',
  ]);
});

test('preloads no datasets on the landing entries', () => {
  expect(preloadedHrefs('/index.html', bundle)).toEqual([]);
  expect(preloadedHrefs('/ru/index.html', bundle)).toEqual([]);
});

test('returns nothing when no bundle is present (dev server)', () => {
  expect(preloadedHrefs('/timeline/index.html', undefined)).toEqual([]);
});

test('matches a chunk whose facadeModuleId uses Windows-style backslashes', () => {
  const windowsBundle = {
    'assets/marks.core-abc.js': chunk(
      'assets/marks.core-abc.js',
      'C:\\repo\\packages\\data-pipeline\\dist\\data\\marks.core.json',
    ),
  } as unknown as Bundle;
  expect(preloadedHrefs('/timeline/index.html', windowsBundle)).toEqual([
    '/assets/marks.core-abc.js',
  ]);
});
