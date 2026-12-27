import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { isParaglideFresh } from '../vite-plugins/paraglide-fresh.ts';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

if (!isParaglideFresh(root)) {
  execFileSync(
    'npx',
    [
      'paraglide-js',
      'compile',
      '--project',
      './project.inlang',
      '--outdir',
      './src/shared/paraglide',
      '--strategy',
      'url',
      'baseLocale',
      '--emit-ts-declarations',
    ],
    {
      cwd: root,
      stdio: 'inherit',
      env: { ...process.env, NODE_USE_ENV_PROXY: '1' },
    },
  );
}
