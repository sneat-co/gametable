// VenueCompetitionPageComponent is @Component()-decorated but this library
// ships partially AOT-compiled (no ngc pass in this test run), so resolving
// its factory falls back to the JIT compiler. Must be the FIRST import so the
// compiler is registered before the component module is evaluated.
import '@angular/compiler';
import { gametableRoutes } from './gametable.routes';
import { VenueCompetitionPageComponent } from './pages/venue-competition/venue-competition-page.component';

describe('gametableRoutes', () => {
  it('exposes the venue competition route with a :venueId param', () => {
    const competition = gametableRoutes.find(
      (r) => r.path === 'venue/:venueId/competition',
    );
    expect(competition).toBeDefined();
    expect(typeof competition?.loadComponent).toBe('function');
  });

  it('lazy-loads the actual VenueCompetitionPageComponent, not a stale import path', async () => {
    const competition = gametableRoutes.find(
      (r) => r.path === 'venue/:venueId/competition',
    );
    const loaded = await competition?.loadComponent?.();
    expect(loaded).toBe(VenueCompetitionPageComponent);
  });
});
