#!/usr/bin/env node
// Copies the built Angular app app (apps/gametable-app, built with
// `pnpm run build:app` from the repo root, base-href `/app/`) into this
// app's own `dist/app/` so `wrangler deploy` ships both apps from one
// asset directory. Must run AFTER `vite build`, which empties `dist/`
// entirely on every run — see `build:all` in package.json for the required
// order.
import { cpSync, existsSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const webDir = join(here, '..');
const source = join(webDir, '..', 'dist', 'apps', 'gametable-app', 'browser');
const dest = join(webDir, 'dist', 'app');

if (!existsSync(source)) {
  console.error(
    `[copy-app-dist] Angular build output not found at ${source}. ` +
      `Run "npm run build:app" (repo root: pnpm run build:app) first.`,
  );
  process.exit(1);
}

if (!existsSync(join(webDir, 'dist'))) {
  console.error(
    `[copy-app-dist] ${join(webDir, 'dist')} not found. Run "npm run build" (vite build) first.`,
  );
  process.exit(1);
}

rmSync(dest, { recursive: true, force: true });
cpSync(source, dest, { recursive: true });

// Deep-link shell for the Angular routes: public/_redirects rewrites them to
// /app-shell. It lives outside /app/ so the rewrite target does not match the
// rewrite rules themselves.
cpSync(join(dest, 'index.html'), join(webDir, 'dist', 'app-shell.html'));

console.log(`[copy-app-dist] copied ${source} -> ${dest}`);
