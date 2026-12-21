import { cpSync, existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { BUILT_DATA_DIR } from '@o-tempora/data-pipeline/data-dir';
import type { Plugin } from 'vite';

const STATIC_DATA_DIRS = ['profiles', 'details'] as const;

// The panel fetches shipped Profiles (`profiles/<locale>/<slug>.json`) and
// non-Profile Detail buckets (`details/<locale>/<bucket>.json`) at runtime
// rather than bundling them, so both folders are served in dev and copied
// verbatim into `dist` on build.
export function profilesStaticPlugin(): Plugin {
  let outDir = '';
  return {
    name: 'o-tempora:profiles-static',
    configResolved(config) {
      outDir = resolve(config.root, config.build.outDir);
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const { pathname } = new URL(req.url ?? '/', 'http://localhost');
        if (!/^\/(?:profiles|details)\/[a-z]+\/[^/]+\.json$/.test(pathname)) {
          return next();
        }
        const file = resolve(BUILT_DATA_DIR, pathname.slice(1));
        if (!existsSync(file)) return next();
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.end(readFileSync(file));
      });
    },
    writeBundle() {
      for (const dirName of STATIC_DATA_DIRS) {
        const source = resolve(BUILT_DATA_DIR, dirName);
        if (!existsSync(source)) {
          throw new Error(
            `Missing built data directory "${source}". Run "npm run build-data --workspace packages/data-pipeline".`,
          );
        }
        cpSync(source, resolve(outDir, dirName), { recursive: true });
      }
    },
  };
}
