import type { IndexHtmlTransformContext, Plugin } from 'vite';
import { eagerDetailChunkLocale } from './eager-detail-modulepreload.ts';
import { htmlEntry } from './html-entry.ts';

type Bundle = NonNullable<IndexHtmlTransformContext['bundle']>;
type BundleOutput = Bundle[string];
type Chunk = Extract<BundleOutput, { type: 'chunk' }>;

// An HTML entry's chunk has the HTML file itself as its facade module; Vite
// drops that stub from the output, so only what it imports is prefetchable.
const PROFILE_ENTRY_HTML = /[\\/]profile[\\/]index\.html$/;

function staticImportClosure(bundle: Bundle, entry: Chunk): Chunk[] {
  const seen = new Set<string>();
  const chunks: Chunk[] = [];
  const visit = (chunk: Chunk) => {
    if (seen.has(chunk.fileName)) return;
    seen.add(chunk.fileName);
    chunks.push(chunk);
    for (const imported of chunk.imports) {
      const next = bundle[imported];
      if (next?.type === 'chunk') visit(next);
    }
  };
  visit(entry);
  return chunks;
}

// The landing pages ship no profile-page code or data, and their CTA opens the
// active Curiosity's Profile Page (`/<slug>/#...`). List the profile entry's
// JS/CSS closure and this locale's eager `marks.core` dataset chunk as JSON;
// `app/landing/prefetch-profile.ts` turns them (plus the active slug's HTML and
// profile JSON) into `<link rel="prefetch">` tags once the visitor shows intent.
// Anything the landing itself already loads is left out.
export function landingProfilePrefetchPlugin(): Plugin {
  return {
    name: 'o-tempora:landing-profile-prefetch',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(_html, ctx) {
        if (!ctx.bundle) return [];
        const { locale, kind } = htmlEntry(ctx.path);
        if (kind !== 'landing') return [];
        const bundle = ctx.bundle;
        const chunks = Object.values(bundle).filter(
          (output): output is Chunk => output.type === 'chunk',
        );
        const profileEntry = chunks.find(
          (chunk) =>
            chunk.isEntry &&
            chunk.facadeModuleId !== null &&
            PROFILE_ENTRY_HTML.test(chunk.facadeModuleId),
        );
        if (!profileEntry) return [];

        const alreadyLoaded = new Set<string>();
        if (ctx.chunk) {
          for (const chunk of staticImportClosure(bundle, ctx.chunk)) {
            alreadyLoaded.add(chunk.fileName);
            for (const css of chunk.viteMetadata?.importedCss ?? []) {
              alreadyLoaded.add(css);
            }
          }
        }

        const profileClosure = staticImportClosure(bundle, profileEntry);
        const eagerLocaleChunks = chunks.filter(
          (chunk) => eagerDetailChunkLocale(chunk) === locale,
        );
        // Vite drops the HTML entry stub itself from output; only its static
        // imports and locale core dataset chunk are emitted as prefetchable JS.
        const scripts = [
          ...profileClosure.filter((chunk) => chunk !== profileEntry),
          ...eagerLocaleChunks,
        ];
        const styles = [
          ...new Set(
            [...profileClosure, ...eagerLocaleChunks].flatMap((chunk) => [
              ...(chunk.viteMetadata?.importedCss ?? []),
            ]),
          ),
        ];
        const assets: { href: string; as: string; fileName: string }[] = [
          ...scripts.map((chunk) => ({
            href: `/${chunk.fileName}`,
            as: 'script',
            fileName: chunk.fileName,
          })),
          ...styles.map((fileName) => ({
            href: `/${fileName}`,
            as: 'style',
            fileName,
          })),
        ];
        const entries: { href: string; as?: string }[] = assets
          .filter(({ fileName }) => !alreadyLoaded.has(fileName))
          .map(({ href, as }) => ({ href, as }));

        return [
          {
            tag: 'script',
            injectTo: 'head' as const,
            attrs: { type: 'application/json', id: 'profile-prefetch' },
            children: JSON.stringify(entries),
          },
        ];
      },
    },
  };
}
