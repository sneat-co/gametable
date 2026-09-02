import { appRoutes } from './app.routes';

describe('appRoutes', () => {
  it('serves the venue competition scaffold at the root path', () => {
    // The one real page this scaffold has; the root redirects to it (see the
    // comment in app.routes.ts on why "fixture-venue" is made up).
    const root = appRoutes.find((r) => r.path === '' && r.pathMatch === 'full');
    expect(root?.redirectTo).toBe('venue/fixture-venue/competition');
  });

  it('mounts the unguarded registration wizard with all four steps', () => {
    // Deliberately unguarded — a sign-in wall before the form is where
    // registrations die (see the comment in app.routes.ts).
    const register = appRoutes.find((r) => r.path === 'register');
    expect(register?.children).toBeDefined();
    const children = register?.children ?? [];

    const index = children.find((r) => r.path === '' && r.pathMatch === 'full');
    expect(index?.redirectTo).toBe('start');

    for (const path of ['start', 'sign-in', 'plan', 'welcome']) {
      const step = children.find((r) => r.path === path);
      expect(step, `register step "${path}" is missing`).toBeDefined();
      expect(typeof step?.loadComponent).toBe('function');
    }
  });

  it('exposes the extension route for venue/:venueId/competition', () => {
    // Comes from gametableRoutes (@sneat/extension-gametable), spread into
    // the app's own route table — this asserts the wiring, not the
    // extension's own routes.spec.
    const competition = appRoutes.find(
      (r) => r.path === 'venue/:venueId/competition',
    );
    expect(competition).toBeDefined();
    expect(typeof competition?.loadComponent).toBe('function');
  });

  it('lazy-loads every routed page via loadComponent, not eager component refs', () => {
    const leafPaths = [
      ...(appRoutes.find((r) => r.path === 'register')?.children ?? []).filter(
        (r) => r.path !== '',
      ),
      ...appRoutes.filter((r) => r.path && r.path !== 'register'),
    ];
    for (const route of leafPaths) {
      expect(
        typeof route.loadComponent,
        `route "${route.path}" does not lazy-load its component`,
      ).toBe('function');
    }
  });
});
