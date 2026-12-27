import path from 'node:path';
import { createElement, type ReactElement } from 'react';
import { renderToReadableStream } from 'react-dom/server';
import type { IndexHtmlTransformContext, Plugin, ResolvedConfig } from 'vite';
import { type EntryLocale, htmlEntry } from './html-entry.ts';
import { closeSsrServers, withSsrServer } from './ssr-server.ts';

// Match the client’s initial scroll positions before first paint to prevent
// a visible jump on hydration. Critical CSS makes the scroll geometry available.
//
// Mirror the main scroll offset into the sticky lanes so their first paint uses
// the same window. Derive the heading from the browser’s real width because
// the prerender only has a fallback width. The default span stays in CE.
function pinScrollScript(
  locale: EntryLocale,
  scrollContainerTargetLeft: number,
  defaultStartYear: number,
  pixelsPerYear: number,
): string {
  const isRu = locale === 'ru';
  return `<script>(function(){
var pl=document.querySelector('[class*="peopleLane"]');
var ax=document.querySelector('[class*="axisViewport"]');
var cm=document.querySelector('[class*="conflictsMilestonesLane"]');
var sc=document.querySelector('[class*="scrollContainer"]');
var vr=document.querySelector('[class*="focusRange"]');
var plScrollHeight=pl&&pl.scrollHeight;
var scMax=sc&&sc.scrollWidth-sc.clientWidth;
var target=Math.max(0,Math.min(${scrollContainerTargetLeft},scMax));
if(pl)pl.scrollTop=plScrollHeight;
if(pl)pl.scrollLeft=target;
if(ax)ax.scrollLeft=target;
if(cm)cm.scrollLeft=target;
if(sc)sc.scrollLeft=target;
if(vr&&sc){
var startYear=${defaultStartYear}+(target-${scrollContainerTargetLeft})/${pixelsPerYear};
var endYear=startYear+sc.clientWidth/${pixelsPerYear};
var mid=(startYear+endYear)/2,half=Math.min(25,(endYear-startYear)/6);
var c=function(y){var r=Math.round(y);return r<=0?{n:Math.ceil((1-r)/100),b:1}:{n:Math.floor((r-1)/100)+1,b:0};};
var s=c(mid-half),e=c(mid+half);
var fmt=${
    isRu
      ? `function(n){var a=[[1000,'M'],[900,'CM'],[500,'D'],[400,'CD'],[100,'C'],[90,'XC'],[50,'L'],[40,'XL'],[10,'X'],[9,'IX'],[5,'V'],[4,'IV'],[1,'I']],o='';for(var i=0;i<a.length;i++){while(n>=a[i][0]){o+=a[i][1];n-=a[i][0];}}return o;}`
      : `function(n){var r=n%100;if(r>=11&&r<=13)return n+'th';return n+(n%10===1?'st':n%10===2?'nd':n%10===3?'rd':'th');}`
  };
var sn=fmt(s.n),en=fmt(e.n);
vr.textContent=s.b===e.b&&s.n===e.n?(s.b?sn+${isRu ? `' \\u0432\\u0435\\u043a \\u0434\\u043e \\u043d. \\u044d.'` : `' century BCE'`}:sn+${isRu ? `' \\u0432\\u0435\\u043a'` : `' century'`}):s.b===e.b?(s.b?sn+' \\u2013 '+en+${isRu ? `' \\u0432\\u0435\\u043a\\u0430 \\u0434\\u043e \\u043d. \\u044d.'` : `' century BCE'`}:sn+' \\u2013 '+en+${isRu ? `' \\u0432\\u0435\\u043a\\u0430'` : `' century'`}):sn+${isRu ? `' \\u0432\\u0435\\u043a \\u0434\\u043e \\u043d. \\u044d. \\u2013 '` : `' century BCE \\u2013 '`}+en+${isRu ? `' \\u0432\\u0435\\u043a \\u043d. \\u044d.'` : `' century CE'`};
}
})()</script>`;
}

async function renderToHtml(element: ReactElement): Promise<string> {
  // Streaming SSR supports the timeline’s Suspense boundaries and produces hydratable markup.
  const stream = await renderToReadableStream(element);
  await stream.allReady;
  return new Response(stream).text();
}

async function renderDefaultViewportHtml(
  locale: EntryLocale,
  resolvedConfig: ResolvedConfig,
): Promise<{
  appHtml: string;
  scrollContainerTargetLeft: number;
  defaultStartYear: number;
  pixelsPerYear: number;
}> {
  return withSsrServer(locale, resolvedConfig, async (server) => {
    const [
      { App },
      { createViteDatasetLoader },
      { buildXScale, REFERENCE_PIXELS_PER_YEAR },
      { DEFAULT_VIEWPORT_START_YEAR },
    ] = await Promise.all([
      server.ssrLoadModule(
        path.resolve(resolvedConfig.root, 'src/app/App.tsx'),
      ),
      server.ssrLoadModule(
        path.resolve(resolvedConfig.root, 'src/shared/api/index.ts'),
      ),
      server.ssrLoadModule(
        path.resolve(
          resolvedConfig.root,
          'src/widgets/timeline-canvas/options.ts',
        ),
      ),
      server.ssrLoadModule(
        path.resolve(resolvedConfig.root, 'src/shared/config/viewport.ts'),
      ),
    ]);
    const datasetLoader = createViteDatasetLoader({ locale });
    await datasetLoader.loadCore();
    const { scale } = buildXScale(REFERENCE_PIXELS_PER_YEAR);
    return {
      appHtml: await renderToHtml(createElement(App, { datasetLoader })),
      scrollContainerTargetLeft: scale(DEFAULT_VIEWPORT_START_YEAR),
      defaultStartYear: DEFAULT_VIEWPORT_START_YEAR,
      pixelsPerYear: REFERENCE_PIXELS_PER_YEAR,
    };
  });
}

async function renderLandingHtml(
  locale: EntryLocale,
  resolvedConfig: ResolvedConfig,
): Promise<string> {
  return withSsrServer(locale, resolvedConfig, async (server) => {
    const { LandingPage } = await server.ssrLoadModule(
      path.resolve(resolvedConfig.root, 'src/app/landing/index.ts'),
    );
    return renderToHtml(createElement(LandingPage));
  });
}

async function renderProfilesIndexHtml(
  locale: EntryLocale,
  resolvedConfig: ResolvedConfig,
): Promise<string> {
  return withSsrServer(locale, resolvedConfig, async (server) => {
    const [{ ProfilesIndexPage }, { createViteDatasetLoader }] =
      await Promise.all([
        server.ssrLoadModule(
          path.resolve(resolvedConfig.root, 'src/app/profiles/index.ts'),
        ),
        server.ssrLoadModule(
          path.resolve(resolvedConfig.root, 'src/shared/api/index.ts'),
        ),
      ]);
    const datasetLoader = createViteDatasetLoader({ locale });
    await datasetLoader.loadCore();
    return renderToHtml(createElement(ProfilesIndexPage, { datasetLoader }));
  });
}

export function prerenderDefaultViewportPlugin(): Plugin {
  let resolvedConfig: ResolvedConfig;
  return {
    name: 'o-tempora:prerender-default-viewport',
    apply: 'build',
    configResolved(config) {
      resolvedConfig = config;
    },
    async buildEnd(error) {
      if (error && resolvedConfig) {
        await closeSsrServers(resolvedConfig);
      }
    },
    transformIndexHtml: {
      order: 'post',
      async handler(html, ctx: IndexHtmlTransformContext) {
        if (!ctx.bundle) return html;
        const { locale, kind } = htmlEntry(ctx.path);
        if (kind === 'profile' || kind === 'entry') return html;
        if (kind === 'landing') {
          const landingHtml = await renderLandingHtml(locale, resolvedConfig);
          return html.replace(
            '<div id="root"></div>',
            () => `<div id="root">${landingHtml}</div>`,
          );
        }
        if (kind === 'profiles') {
          const profilesHtml = await renderProfilesIndexHtml(
            locale,
            resolvedConfig,
          );
          return html.replace(
            '<div id="root"></div>',
            () => `<div id="root">${profilesHtml}</div>`,
          );
        }
        const {
          appHtml,
          scrollContainerTargetLeft,
          defaultStartYear,
          pixelsPerYear,
        } = await renderDefaultViewportHtml(locale, resolvedConfig);
        return html.replace(
          '<div id="root"></div>',
          `<div id="root">${appHtml}</div>${pinScrollScript(locale, scrollContainerTargetLeft, defaultStartYear, pixelsPerYear)}`,
        );
      },
    },
  };
}
