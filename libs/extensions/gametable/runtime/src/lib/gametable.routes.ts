import type { Route } from '@angular/router';

/**
 * GameTable's extension routes. Only the venue competition scaffold page
 * exists so far. `venueId` is accepted but unused by the fixture-backed page
 * — it's here so the route shape doesn't have to change when a real data
 * source is wired in later.
 */
export const gametableRoutes: Route[] = [
  {
    path: 'venue/:venueId/competition',
    loadComponent: () =>
      import('./pages/venue-competition/venue-competition-page.component').then(
        (m) => m.VenueCompetitionPageComponent,
      ),
  },
];
