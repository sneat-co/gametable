#!/usr/bin/env node
// Copies the built Angular admin app (apps/gametable-app, built with
// `pnpm run build:admin` from the repo root, base-href `/admin/`) into this
// app's own `dist/admin/` so `wrangler deploy` ships both apps from one
// asset directory. Must run AFTER `vite build`, which empties `dist/`
// entirely on every run — see `build:all` in package.json for the required
// order.
import { cpSync, existsSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const webDir = join(here, '..');
const source = join(webDir, '..', 'dist', 'apps', 'gametable-app', 'browser');
const dest = join(webDir, 'dist', 'admin');

if (!existsSync(source)) {
  console.error(
    `[copy-admin-dist] Angular build output not found at ${source}. ` +
      `Run "npm run build:admin" (repo root: pnpm run build:admin) first.`,
  );
  process.exit(1);
}

if (!existsSync(join(webDir, 'dist'))) {
  console.error(
    `[copy-admin-dist] ${join(webDir, 'dist')} not found. Run "npm run build" (vite build) first.`,
  );
  process.exit(1);
}

rmSync(dest, { recursive: true, force: true });
cpSync(source, dest, { recursive: true });

console.log(`[copy-admin-dist] copied ${source} -> ${dest}`);
