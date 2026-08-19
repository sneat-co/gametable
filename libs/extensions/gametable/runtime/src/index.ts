export { provideGametable } from './lib/provide-gametable';
export { gametableRoutes } from './lib/gametable.routes';

// Bootstrap-only theming config the app's composition root needs to hand to
// providePrimeNG({ theme: { preset } }). Not a page/service/component, so it
// doesn't violate the "root entrypoint exports only providers/routes"
// convention in spirit — it's host registration metadata for the one place
// (main.ts / app.config.ts) allowed to reach past the app tier.
export { BrandPreset } from './lib/theme/brand-preset';
