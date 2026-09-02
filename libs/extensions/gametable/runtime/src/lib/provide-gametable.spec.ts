import { provideGametable } from './provide-gametable';

describe('provideGametable', () => {
  it('returns an empty provider array — this scaffold has no service seam yet', () => {
    // See the doc comment on provideGametable(): the venue competition page
    // reads its fixture directly rather than through an injectable, so there
    // is deliberately nothing to provide today. This pins that contract so a
    // provider silently dropped from a future wiring change (or an
    // accidental non-array return) fails here rather than at runtime in
    // app.config.ts's `...provideGametable()` spread.
    const providers = provideGametable();
    expect(Array.isArray(providers)).toBe(true);
    expect(providers).toEqual([]);
  });
});
