import path from 'node:path';
import type { ResolvedConfig, ViteDevServer } from 'vite';
import { createServer } from 'vite';
import type { EntryLocale } from './html-entry.ts';

// Reuse one Vite SSR module graph per locale across a build so CSS-Module
// class hashes match the real build (web/docs/adr/0013) without paying
// server startup per HTML entry, while keeping Paraglide locale state isolated
// between `en` and `ru`.
const serversByConfig = new WeakMap<
  ResolvedConfig,
  Map<EntryLocale, Promise<ViteDevServer>>
>();

async function startLocaleServer(
  locale: EntryLocale,
  resolvedConfig: ResolvedConfig,
): Promise<ViteDevServer> {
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
    // Must land before any module that evaluates Paraglide messages at import
    // time (such as taxonomy label tables in shared/config) loads.
    runtime.overwriteGetLocale(() => locale);
    return server;
  } catch (error) {
    await server.close();
    throw error;
  }
}

function getOrCreateLocaleServer(
  locale: EntryLocale,
  resolvedConfig: ResolvedConfig,
): Promise<ViteDevServer> {
  let byLocale = serversByConfig.get(resolvedConfig);
  if (!byLocale) {
    byLocale = new Map();
    serversByConfig.set(resolvedConfig, byLocale);
  }
  const existing = byLocale.get(locale);
  if (existing) return existing;

  const created = startLocaleServer(locale, resolvedConfig);
  byLocale.set(locale, created);
  return created;
}

export async function withSsrServer<T>(
  locale: EntryLocale,
  resolvedConfig: ResolvedConfig,
  render: (server: ViteDevServer) => Promise<T>,
): Promise<T> {
  const server = await getOrCreateLocaleServer(locale, resolvedConfig);
  return render(server);
}

export async function closeSsrServers(
  resolvedConfig: ResolvedConfig,
): Promise<void> {
  const byLocale = serversByConfig.get(resolvedConfig);
  if (!byLocale) return;
  serversByConfig.delete(resolvedConfig);
  const servers = await Promise.allSettled([...byLocale.values()]);
  await Promise.all(
    servers
      .filter(
        (result): result is PromiseFulfilledResult<ViteDevServer> =>
          result.status === 'fulfilled',
      )
      .map((result) => result.value.close()),
  );
}
