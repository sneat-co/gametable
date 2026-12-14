import type { Route } from '@angular/router';
import { gametableRoutes } from '@sneat/extension-gametable';
import type { RegisterSignInPageComponent } from './register/register-sign-in-page.component';

// Deep links into these top-level routes are rewritten to the Angular shell by
// web/public/_redirects (no Worker). Adding a new top-level route? Add a
// matching /app/<route>/* rule there.
export const appRoutes: Route[] = [
  {
    // Register a venue — the unified space-registration wizard (sneat-specs
    // decision 0006): form first, sign-in at the commit point with the
    // visitor's data still on screen, then plan, then onboarding. Served at
    // gametable.space/app/register/*; the old /register front door redirects
    // here (a client-side redirect in web/src/router.ts). Deliberately
    // unguarded — a sign-in wall before the form is where registrations die.
    path: 'register',
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'start' },
      {
        path: 'start',
        loadComponent: () =>
          import('./register/register-start-page.component').then(
            (m) => m.RegisterStartPageComponent,
          ),
      },
      {
        path: 'sign-in',
        canDeactivate: [(page: RegisterSignInPageComponent) => page.canLeaveSignIn()],
        loadComponent: () =>
          import('./register/register-sign-in-page.component').then(
            (m) => m.RegisterSignInPageComponent,
          ),
      },
      {
        path: 'plan',
        loadComponent: () =>
          import('./register/register-plan-page.component').then(
            (m) => m.RegisterPlanPageComponent,
          ),
      },
      {
        path: 'welcome',
        loadComponent: () =>
          import('./register/register-welcome-page.component').then(
            (m) => m.RegisterWelcomePageComponent,
          ),
      },
    ],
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
