import {
  ApplicationConfig,
  provideBrowserGlobalErrorListeners,
  provideZonelessChangeDetection,
} from '@angular/core';
import { provideRouter, withRouterConfig } from '@angular/router';
import { provideIonicAngular } from '@ionic/angular/provide';
import { BrandPreset, provideGametable } from '@sneat/extension-gametable';
import { providePrimeNG } from 'primeng/config';

import { appRoutes } from './app.routes';

export const appConfig: ApplicationConfig = {
  providers: [
    provideZonelessChangeDetection(),
    provideBrowserGlobalErrorListeners(),
    // A canceled Back during sign-in must preserve the Start history entry.
    provideRouter(appRoutes, withRouterConfig({ canceledNavigationResolution: 'computed' })),
    provideIonicAngular({}),
    // Styled mode with a custom preset — NOT unstyled: true — per the
    // founder's ruling from the ionic-primeng-spike. darkModeSelector is a
    // real CSS class selector (not disabled) so the generated dark ramp in
    // BrandPreset is reachable, even though nothing in this scaffold flips
    // it yet.
    providePrimeNG({
      theme: {
        preset: BrandPreset,
        options: {
          darkModeSelector: '.gametable-dark',
        },
      },
    }),
    ...provideGametable(),
  ],
};
