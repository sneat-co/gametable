import type { Route } from '@angular/router';
import { gametableRoutes } from '@sneat/extension-gametable';

export const appRoutes: Route[] = [
  {
    path: '',
    pathMatch: 'full',
    // The one real page this scaffold has. "fixture-venue" is a made-up id —
    // there is no real venue↔competition linking mechanism yet (open design
    // question the founder is writing up), and the page ignores the param
    // anyway since it renders fixture data.
    redirectTo: 'venue/fixture-venue/competition',
  },
  ...gametableRoutes,
];
