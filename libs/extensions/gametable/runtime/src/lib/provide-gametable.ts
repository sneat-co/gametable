import type { Provider } from '@angular/core';

/**
 * Standards-shaped extension entrypoint (see
 * sneat-libs/docs/extension-standards/frontend-apps.md). Empty today: this
 * scaffold has no service seam — the venue competition page reads its
 * hard-coded fixture directly (see bracket/bracket.fixtures.ts) rather than
 * through an injectable. Kept as a real function, not omitted, so wiring in
 * a future Competios-backed provider doesn't change the app's bootstrap call
 * site (`...provideGametable()` in apps/gametable-app/src/app/app.config.ts).
 */
export function provideGametable(): Provider[] {
  return [];
}
