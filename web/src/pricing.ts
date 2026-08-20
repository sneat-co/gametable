// The commercial terms, in one place.
//
// These used to be written out by hand on each surface, which is how the
// pricing card came to claim the annual plan was "two months cheaper" when
// $15 x 12 - $99 is $81 — closer to five and a half months. Anything derived
// from the numbers is derived here, and pricing.test.ts checks the arithmetic,
// so the copy cannot drift from the price again.

export const MONTHLY_PRICE_USD = 15;
export const ANNUAL_PRICE_USD = 99;

/** Days a venue can change its mind and get the money back. */
export const MONTHLY_REFUND_DAYS = 30;
export const ANNUAL_REFUND_DAYS = 90;

/** How many venues the founder will personally set up. Stated publicly. */
export const PERSONAL_SETUP_PLACES = 25;

/** What paying yearly saves against twelve monthly payments. */
export function annualSavingUsd(): number {
  return MONTHLY_PRICE_USD * 12 - ANNUAL_PRICE_USD;
}

/** The annual price expressed as a monthly rate, to two decimal places. */
export function annualAsMonthlyUsd(): string {
  return (ANNUAL_PRICE_USD / 12).toFixed(2);
}

/** How many months of the monthly plan the annual saving is worth. */
export function annualSavingInMonths(): number {
  return Math.round((annualSavingUsd() / MONTHLY_PRICE_USD) * 10) / 10;
}

export function monthlyPriceLabel(): string {
  return `$${MONTHLY_PRICE_USD}`;
}

export function annualPriceLabel(): string {
  return `$${ANNUAL_PRICE_USD}`;
}

/** e.g. "or $99 / year — save $81, about $8.25 a month" */
export function annualOfferLine(): string {
  return `or $${ANNUAL_PRICE_USD} / year — save $${annualSavingUsd()}, about $${annualAsMonthlyUsd()} a month`;
}
