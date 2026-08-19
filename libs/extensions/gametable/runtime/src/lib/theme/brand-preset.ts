import { definePreset } from '@primeuix/themes';
import Aura from '@primeuix/themes/aura';

import { DARK_PRIMARY_RAMP, LIGHT_PRIMARY_RAMP } from './generated-palette';

/**
 * PrimeNG runs in STYLED mode with this custom preset (not `unstyled: true`),
 * per the founder's ruling from the ionic-primeng-spike. Unlike the spike's
 * two-tone `var(--color-accent)` fallback, this preset uses literal hex
 * shades generated at build time by `scripts/generate-primeng-palette.mjs`
 * from the SAME brand hex that drives Ionic's CSS custom properties (see
 * `../../../../../apps/gametable-app/src/styles/tokens.css`) — one brand
 * token, two independently-consumed outputs (a live CSS var() chain for
 * Ionic, a precomputed literal ramp for PrimeNG).
 *
 * `semantic.colorScheme.light.primary` / `.dark.primary` each carry a full,
 * independently-generated eleven-shade ramp (not one ramp with different
 * picks) — light and dark read different literal hex values at every slot,
 * selected at runtime by `providePrimeNG`'s `darkModeSelector` option.
 */
export const BrandPreset = definePreset(Aura, {
  semantic: {
    colorScheme: {
      light: {
        primary: {
          ...LIGHT_PRIMARY_RAMP,
          color: LIGHT_PRIMARY_RAMP[500],
          contrastColor: '#ffffff',
          hoverColor: LIGHT_PRIMARY_RAMP[600],
          activeColor: LIGHT_PRIMARY_RAMP[700],
        },
      },
      dark: {
        primary: {
          ...DARK_PRIMARY_RAMP,
          color: DARK_PRIMARY_RAMP[400],
          contrastColor: DARK_PRIMARY_RAMP[950],
          hoverColor: DARK_PRIMARY_RAMP[300],
          activeColor: DARK_PRIMARY_RAMP[200],
        },
      },
    },
  },
});
