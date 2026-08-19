import { defineConfig, devices } from '@playwright/test';
import { nxE2EPreset } from '@nx/playwright/preset';
import { workspaceRoot } from '@nx/devkit';
import { join } from 'node:path';

const baseURL = process.env['BASE_URL'] || 'http://localhost:4300';

// Neither `__filename` nor `import.meta.url` is safe here: this file gets
// loaded by two different loaders in this toolchain (@nx/playwright's graph
// plugin, and Playwright's own CLI test runner) that disagree on whether a
// .ts file with top-level `import`s is CommonJS or an ES module — one
// leaves `__filename` undefined, the other rejects `import.meta`. Derive the
// config's directory from `workspaceRoot` instead, which is loader-agnostic.
const configDir = join(workspaceRoot, 'apps', 'gametable-app-e2e');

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
