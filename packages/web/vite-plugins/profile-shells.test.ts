import { expect, test } from 'vitest';
import {
  assertNoReservedProfileSlugs,
  buildSitemapXml,
  formatProfileDescription,
  formatProfileTitle,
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

test('renderProfileShellHtml sets title, enriched description, canonical, paired hreflang, and JSON-LD', () => {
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
      kind: 'person',
      name: 'Leonardo da Vinci',
      tagline: 'Italian Renaissance polymath (1452–1519)',
      startYear: 1452,
      endYear: 1519,
    },
    'en',
    true,
    true,
    {
      profile: {
        overview:
          'Painter, engineer, and **anatomist** whose notebooks anticipated modern science.',
        keyMoments: [],
        interestingFacts: [],
        connections: [],
        wikipediaUrl: 'https://en.wikipedia.org/wiki/Leonardo_da_Vinci',
        image: 'https://commons.wikimedia.org/wiki/Special:FilePath/Leo.jpg',
      },
    },
  );
  expect(enHtml).toContain('<html lang="en">');
  expect(enHtml).toContain(
    '<meta http-equiv="content-language" content="en" />',
  );
  expect(enHtml).toContain(
    '<title>Leonardo da Vinci: Facts &amp; Timeline | O Tempora</title>',
  );
  expect(enHtml).toContain(
    'content="Leonardo da Vinci (1452–1519) — Italian Renaissance polymath. Key moments, interesting facts, and what happened while they lived."',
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
  expect(enHtml).toContain(
    '<meta property="og:locale:alternate" content="ru_RU" />',
  );
  expect(enHtml).toContain('<script type="application/ld+json">');
  expect(enHtml).toContain('"@type":"Person"');
  expect(enHtml).toContain('"birthDate":"1452"');
  expect(enHtml).toContain('"deathDate":"1519"');
  expect(enHtml).toContain(
    '"sameAs":"https://en.wikipedia.org/wiki/Leonardo_da_Vinci"',
  );

  // English-only profile omits ru hreflang and og:locale:alternate
  const enOnly = renderProfileShellHtml(
    template,
    {
      slug: 'julius-caesar',
      kind: 'person',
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
  expect(enOnly).toContain(
    '<title>Julius Caesar: Facts, Timeline &amp; Contemporaries | O Tempora</title>',
  );
  expect(enOnly).not.toContain('hreflang="ru"');
  expect(enOnly).not.toContain('og:locale:alternate');
  expect(enOnly).toContain('"birthDate":"-0099"');
});

test('formatProfileTitle and formatProfileDescription vary by kind and stay concise', () => {
  expect(formatProfileTitle('Aristotle', 'en', 'person')).toBe(
    'Aristotle: Facts, Timeline & Contemporaries | O Tempora',
  );
  expect(formatProfileTitle('World War II', 'en', 'conflict')).toBe(
    'World War II: Timeline, Facts & Era | O Tempora',
  );
  expect(formatProfileTitle('Hagia Sophia', 'en', 'milestone')).toBe(
    'Hagia Sophia: Facts, Timeline & Era | O Tempora',
  );
  expect(
    formatProfileTitle(
      'Basilica and Expiatory Church of the Holy Family',
      'en',
      'milestone',
    ),
  ).toBe('Basilica and Expiatory Church of the Holy Family — O Tempora');
  expect(formatProfileTitle('Аристотель', 'ru', 'person')).toBe(
    'Аристотель: факты, хронология и современники | O Tempora',
  );
  expect(formatProfileTitle('Первая мировая война', 'ru', 'conflict')).toBe(
    'Первая мировая война: хронология, факты и эпоха | O Tempora',
  );

  const genericDesc = formatProfileDescription(
    {
      slug: 'first-paper',
      kind: 'milestone',
      name: 'First paper',
      tagline: 'Aspect of history',
      startYear: -140,
    },
    'en',
  );
  expect(genericDesc).not.toContain('Aspect of history');
  expect(genericDesc).toContain('141 BCE');
  expect(genericDesc).toContain('interesting facts');
  expect(genericDesc.length).toBeLessThanOrEqual(155);

  const longTaglineDesc = formatProfileDescription(
    {
      slug: 'claude-monet',
      kind: 'person',
      name: 'Claude Monet',
      tagline:
        'French painter and founder of Impressionism whose plein air landscapes reshaped nineteenth-century European art',
      startYear: 1840,
      endYear: 1926,
    },
    'en',
  );
  expect(longTaglineDesc).toContain(
    'Key moments, interesting facts, and what happened while they lived.',
  );
  expect(longTaglineDesc.length).toBeLessThanOrEqual(155);

  const ruDesc = formatProfileDescription(
    {
      slug: 'leonardo-da-vinci',
      kind: 'person',
      name: 'Леонардо да Винчи',
      tagline: 'Итальянский художник и учёный',
      startYear: 1452,
      endYear: 1519,
    },
    'ru',
  );
  expect(ruDesc).toBe(
    'Леонардо да Винчи (1452–1519) — итальянский художник и учёный. Ключевые моменты, интересные факты и события эпохи.',
  );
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
      kind: 'person',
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

test('buildSitemapXml includes base routes, profiles directory, and paired profile URLs', () => {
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
  expect(xml).toContain(
    `<loc>https://otempora.info/profiles/</loc>\n    <xhtml:link rel="alternate" hreflang="en" href="https://otempora.info/profiles/" />\n    <xhtml:link rel="alternate" hreflang="ru" href="https://otempora.info/ru/profiles/" />\n    <xhtml:link rel="alternate" hreflang="x-default" href="https://otempora.info/profiles/" />`,
  );
  expect(xml).toContain('<loc>https://otempora.info/ru/profiles/</loc>');
  expect(xml).toContain('<loc>https://otempora.info/leonardo-da-vinci/</loc>');
  expect(xml).toContain(
    '<loc>https://otempora.info/ru/leonardo-da-vinci/</loc>',
  );
  expect(xml).toContain('<loc>https://otempora.info/en-only/</loc>');
  expect(xml).not.toContain('<loc>https://otempora.info/ru/en-only/</loc>');
  expect(xml).not.toContain('/entry/');
});
