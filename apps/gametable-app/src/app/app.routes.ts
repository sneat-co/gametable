import type { Route } from '@angular/router';
import { gametableRoutes } from '@sneat/extension-gametable';

export const appRoutes: Route[] = [
  {
    // Register a venue — the unified space-registration flow (sneat-specs
    // decision 0006), in the shared focused frame. Served at
    // gametable.space/app/register; the worker redirects the old /register
    // front door here.
    path: 'register',
    loadComponent: () =>
      import('./register/register-venue-page.component').then(
        (m) => m.RegisterVenuePageComponent,
      ),
  },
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
