import { expect, test } from 'vitest';
import {
  assertNoReservedProfileSlugs,
  buildSitemapXml,
  parseProfilePath,
  renderProfileShellHtml,
} from './profile-shells';

test('parseProfilePath matches English and Russian profile slugs and excludes reserved paths', () => {
  expect(parseProfilePath('/leonardo-da-vinci')).toEqual({
    locale: 'en',
    slug: 'leonardo-da-vinci',
  });
  expect(parseProfilePath('/leonardo-da-vinci/')).toEqual({
    locale: 'en',
    slug: 'leonardo-da-vinci',
  });
  expect(parseProfilePath('/ru/leonardo-da-vinci/')).toEqual({
    locale: 'ru',
    slug: 'leonardo-da-vinci',
  });

  for (const excluded of [
    '/',
    '/ru/',
    '/timeline/',
    '/ru/timeline/',
    '/entry/',
    '/ru/entry/',
    '/assets/',
    '/profiles/',
    '/details/',
    '/about/',
    '/help/',
    '/search/',
    '/api/',
    '/404/',
    '/en/',
    '/fr/',
    '/profile/',
    '/src/',
    '/@vite/',
    '/favicon.svg',
    '/leonardo-da-vinci/extra',
  ]) {
    expect(parseProfilePath(excluded), excluded).toBeNull();
  }
});

test('assertNoReservedProfileSlugs rejects reserved paths and 2-letter locale codes', () => {
  expect(() =>
    assertNoReservedProfileSlugs(['leonardo-da-vinci'], ['isaac-newton']),
  ).not.toThrow();
  expect(() => assertNoReservedProfileSlugs(['timeline'], [])).toThrow(
    /collides with reserved root path/,
  );
  expect(() => assertNoReservedProfileSlugs(['entry'], [])).toThrow(
    /collides with reserved root path/,
  );
  expect(() => assertNoReservedProfileSlugs([], ['ru'])).toThrow(
    /collides with reserved root path/,
  );
  expect(() => assertNoReservedProfileSlugs(['profile'], [])).toThrow(
    /collides with reserved root path/,
  );
});

test('renderProfileShellHtml sets title, description, canonical, and paired hreflang', () => {
  const template = `<!doctype html>
<html lang="en">
  <head>
    <title>O Tempora</title>
    <meta name="description" content="Default" />
    <!-- PROFILE_META_PLACEHOLDER -->
  </head>
</html>`;

  const enHtml = renderProfileShellHtml(
    template,
    {
      slug: 'leonardo-da-vinci',
      name: 'Leonardo da Vinci',
      tagline: 'Italian Renaissance polymath',
      startYear: 1452,
      endYear: 1519,
    },
    'en',
    true,
    true,
  );
  expect(enHtml).toContain('<html lang="en">');
  expect(enHtml).toContain('<title>Leonardo da Vinci — O Tempora</title>');
  expect(enHtml).toContain(
    'content="Leonardo da Vinci (1452–1519) — Italian Renaissance polymath."',
  );
  expect(enHtml).toContain(
    '<link rel="canonical" href="https://otempora.info/leonardo-da-vinci/" />',
  );
  expect(enHtml).toContain(
    '<link rel="alternate" hreflang="ru" href="https://otempora.info/ru/leonardo-da-vinci/" />',
  );
  expect(enHtml).toContain(
    '<link rel="alternate" hreflang="x-default" href="https://otempora.info/leonardo-da-vinci/" />',
  );

  // English-only profile omits ru hreflang
  const enOnly = renderProfileShellHtml(
    template,
    {
      slug: 'julius-caesar',
      name: 'Julius Caesar',
      tagline: 'Roman general',
      startYear: -99,
      endYear: -43,
    },
    'en',
    true,
    false,
  );
  expect(enOnly).toContain('100 BCE–44 BCE');
  expect(enOnly).not.toContain('hreflang="ru"');
});

test('renderProfileShellHtml injects prerendered bodyHtml verbatim and swaps RU font preloads', () => {
  const template = `<!doctype html>
<html lang="en">
  <head>
    <link rel="preload" href="/assets/golos-text-latin-400-normal-abc.woff2" as="font" type="font/woff2" crossorigin="">
    <title>O Tempora</title>
    <meta name="description" content="Default" />
    <!-- PROFILE_META_PLACEHOLDER -->
  </head>
  <body>
    <div id="root"></div>
  </body>
</html>`;

  const ruHtml = renderProfileShellHtml(
    template,
    {
      slug: 'leonardo-da-vinci',
      name: 'Леонардо да Винчи',
      tagline: 'Итальянский художник',
      startYear: 1452,
      endYear: 1519,
    },
    'ru',
    true,
    true,
    {
      bodyHtml:
        '<main><h1>Леонардо да Винчи</h1><p>Cost $100 and $&amp;</p></main>',
      fontPreloadHrefs: [
        '/assets/brygada-1918-cyrillic-600-normal-c61.woff2',
        '/assets/golos-text-cyrillic-400-normal-c40.woff2',
      ],
    },
  );

  expect(ruHtml).toContain(
    '<div id="root"><main><h1>Леонардо да Винчи</h1><p>Cost $100 and $&amp;</p></main></div>',
  );
  expect(ruHtml).not.toContain('golos-text-latin-400-normal-abc.woff2');
  expect(ruHtml).toContain(
    '<link rel="preload" href="/assets/brygada-1918-cyrillic-600-normal-c61.woff2" as="font" type="font/woff2" crossorigin="">',
  );
  expect(ruHtml).toContain(
    '<link rel="preload" href="/assets/golos-text-cyrillic-400-normal-c40.woff2" as="font" type="font/woff2" crossorigin="">',
  );
});

test('buildSitemapXml includes base routes and paired profile URLs', () => {
  const xml = buildSitemapXml(
    ['leonardo-da-vinci', 'en-only'],
    ['leonardo-da-vinci'],
  );
  expect(xml).toContain('<loc>https://otempora.info/</loc>');
  expect(xml).toContain('<loc>https://otempora.info/timeline/</loc>');
  expect(xml).toContain(
    `<loc>https://otempora.info/timeline/</loc>\n    <xhtml:link rel="alternate" hreflang="en" href="https://otempora.info/timeline/" />\n    <xhtml:link rel="alternate" hreflang="ru" href="https://otempora.info/ru/timeline/" />\n    <xhtml:link rel="alternate" hreflang="x-default" href="https://otempora.info/timeline/" />`,
  );
  expect(xml).toContain(
    `<loc>https://otempora.info/ru/timeline/</loc>\n    <xhtml:link rel="alternate" hreflang="en" href="https://otempora.info/timeline/" />\n    <xhtml:link rel="alternate" hreflang="ru" href="https://otempora.info/ru/timeline/" />\n    <xhtml:link rel="alternate" hreflang="x-default" href="https://otempora.info/timeline/" />`,
  );
  expect(xml).toContain('<loc>https://otempora.info/leonardo-da-vinci/</loc>');
  expect(xml).toContain(
    '<loc>https://otempora.info/ru/leonardo-da-vinci/</loc>',
  );
  expect(xml).toContain('<loc>https://otempora.info/en-only/</loc>');
  expect(xml).not.toContain('<loc>https://otempora.info/ru/en-only/</loc>');
  expect(xml).not.toContain('/entry/');
});
