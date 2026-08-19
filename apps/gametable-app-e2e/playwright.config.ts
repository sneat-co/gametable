import { defineConfig, devices } from '@playwright/test';
import { nxE2EPreset } from '@nx/playwright/preset';
import { workspaceRoot } from '@nx/devkit';
import { fileURLToPath } from 'node:url';

const baseURL = process.env['BASE_URL'] || 'http://localhost:4300';

// `__filename` isn't defined when this config is loaded as an ES module
// (Node's native TypeScript stripping treats a file with top-level
// `import`s as ESM regardless of the nearest package.json's "type" field) —
// derive the equivalent from `import.meta.url` instead of relying on the
// CommonJS-only global that togethered-app-e2e's older Node used.
const configDir = fileURLToPath(new URL('.', import.meta.url));

export default defineConfig({
  ...nxE2EPreset(configDir, { testDir: './src' }),
  use: {
    baseURL,
    trace: 'on-first-retry',
  },
  webServer: {
    command: 'pnpm exec nx run gametable-app:serve',
    url: 'http://localhost:4300',
    reuseExistingServer: true,
    cwd: workspaceRoot,
    // Cold CI builds the app on first request; allow generous startup time.
    timeout: 180_000,
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
});
