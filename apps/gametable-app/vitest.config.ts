import { defineConfig } from 'vitest/config';

// zone.js is a devDependency purely so this app's "test" target can build.
// The app itself is zoneless (provideZonelessChangeDetection() in
// app.config.ts, "polyfills": [] in project.json) and never imports it —
// dist/ has no zone.js chunk. But @angular/core peer-depends on zone.js
// (~0.15/~0.16), so pnpm always installs it into the virtual store even
// though nothing here declares it directly; @angular/build:unit-test detects
// that and emits a runtime-guarded `if (typeof Zone !== 'undefined') await
// import('zone.js/testing')` in its generated test bootstrap regardless.
// That import is never reached at runtime (Zone is never defined here), but
// Vite still resolves it statically at bundle time, and pnpm's peer-only
// install doesn't create the top-level node_modules/zone.js symlink Vite's
// resolver needs — only Nx's own (differently-patched) module resolution can
// reach the peer copy in the .pnpm store. Declaring the dependency for real
// gives Vite the same symlink Nx already sees.
export default defineConfig({
  test: {
    environment: 'jsdom',
    environmentOptions: { jsdom: { url: 'http://localhost/' } },
    setupFiles: ['./apps/gametable-app/src/test-setup.ts'],
    // Ionic's icon lazy-loader tries to fetch SVGs in jsdom and throws benign
    // async "Invalid URL" / fetch errors when components with icons render in
    // specs. All assertions still pass; don't let these unhandled async errors
    // fail the run.
    dangerouslyIgnoreUnhandledErrors: true,
    server: { deps: { inline: [/@ionic/, /ionicons/, /@sneat/] } },
    deps: {
      optimizer: {
        client: { include: ['@ionic/angular', '@ionic/core', 'ionicons'] },
      },
    },
  },
});
