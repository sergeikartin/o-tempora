import path from 'node:path';
import type { ResolvedConfig, ViteDevServer } from 'vite';
import { createServer } from 'vite';
import type { EntryLocale } from './html-entry.ts';

// A throwaway Vite SSR module graph reusing the real build's resolved
// css/resolve config (web/docs/adr/0013) so CSS-Module class hashes match the
// build output. Runs once per locale so Paraglide locale state never leaks
// across locales while amortizing startup across many renders.
export async function withSsrServer<T>(
  locale: EntryLocale,
  resolvedConfig: ResolvedConfig,
  render: (server: ViteDevServer) => Promise<T>,
): Promise<T> {
  const server = await createServer({
    configFile: false,
    root: resolvedConfig.root,
    resolve: resolvedConfig.resolve,
    css: resolvedConfig.css,
    plugins: [(await import('@vitejs/plugin-react')).default()],
    appType: 'custom',
    server: { middlewareMode: true, hmr: false },
    logLevel: 'error',
  });
  try {
    const runtime = await server.ssrLoadModule(
      path.resolve(resolvedConfig.root, 'src/shared/paraglide/runtime.js'),
    );
    // Must land before any module that reads getLocale() at import time
    // (config/routes.ts) evaluates.
    runtime.overwriteGetLocale(() => locale);
    return await render(server);
  } finally {
    await server.close();
  }
}
