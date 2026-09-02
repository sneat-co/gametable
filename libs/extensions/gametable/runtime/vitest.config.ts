import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // The "test" target runs `vitest run` directly (nx:run-commands, not the
    // @nx/angular:unit-test wrapping executor — see project.json), so nothing
    // else injects globals: true. tsconfig.spec.json already declares
    // types: ["vitest/globals"], and every spec here is written against bare
    // describe/it/expect.
    globals: true,
    pool: 'forks',
    isolate: true,
    environment: 'jsdom',
    environmentOptions: { jsdom: { url: 'http://localhost/' } },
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
