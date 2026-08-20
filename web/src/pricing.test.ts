import { describe, it, expect } from 'vitest';
import {
  MONTHLY_PRICE_USD,
  ANNUAL_PRICE_USD,
  annualSavingUsd,
  annualAsMonthlyUsd,
  annualSavingInMonths,
  annualOfferLine,
} from './pricing.ts';
import { renderLandingPageView } from './views/landing-page.ts';

describe('pricing arithmetic', () => {
  it('states the annual saving as the actual difference', () => {
    expect(annualSavingUsd()).toBe(MONTHLY_PRICE_USD * 12 - ANNUAL_PRICE_USD);
    expect(annualSavingUsd()).toBe(81);
  });

  it('expresses the annual price as a real monthly rate', () => {
    expect(annualAsMonthlyUsd()).toBe('8.25');
    expect(Number(annualAsMonthlyUsd()) * 12).toBeCloseTo(ANNUAL_PRICE_USD, 2);
  });

  it('knows the saving is worth well over two months', () => {
    // The card used to claim "two months cheaper". It is 5.4.
    expect(annualSavingInMonths()).toBe(5.4);
    expect(annualSavingInMonths()).toBeGreaterThan(2);
  });

  it('builds the annual offer line from the numbers, not by hand', () => {
    expect(annualOfferLine()).toBe('or $99 / year — save $81, about $8.25 a month');
  });
});

describe('the pricing shown on the landing page', () => {
  const html = renderLandingPageView();

  it('shows both prices', () => {
    expect(html).toContain('$15');
    expect(html).toContain('$99');
  });

  it('shows the derived saving rather than a hand-written claim', () => {
    expect(html).toContain(annualOfferLine());
  });

  it('no longer claims the annual plan saves two months', () => {
    expect(html).not.toContain('two months cheaper');
  });

  it('states both refund windows', () => {
    expect(html).toContain('30 days');
    expect(html).toContain('90 days');
  });
});
