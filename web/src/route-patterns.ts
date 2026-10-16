// Route patterns whose ORDER is load-bearing.
//
// They live outside router.ts so the ordering hazard below can be asserted in a
// test without importing the router — which pulls in every view, Firebase auth
// and the analytics bootstrap.

/** /manage/venue/:venueSlug/floor-plan */
export const FLOOR_PLAN_ROUTE = /^\/manage\/venue\/([a-zA-Z0-9_-]+)\/floor-plan\/?$/;

/**
 * /manage/venue/:venueSlug/:tab? — the operator console's generic tab route.
 *
 * Its tab character class includes the hyphen, so it MATCHES 'floor-plan' and
 * will happily render the console with an unknown tab. Every specific
 * /manage/venue/:slug/... route has to be tested before this one.
 */
export const MANAGE_VENUE_TAB_ROUTE = /^\/manage\/venue\/([a-zA-Z0-9_-]+)(?:\/([a-zA-Z0-9_-]+))?\/?$/;

/** The plain register front doors that moved into the Angular app. */
const PLAIN_REGISTER_PATHS = /^\/(?:register|register-venue|venues\/register)\/?$/;

/**
 * Where a visit to a plain register URL should go, or null to stay here.
 *
 * The plain register page moved into the Angular app (/app/register, sneat-specs
 * decision 0006). The claim-by-slug flow (?slug=...) is a different journey and
 * stays in this app. This used to be a Worker 301; the site is now served as
 * static assets and `_redirects` cannot match on a query string, so it is a
 * client-side redirect.
 */
export function plainRegisterRedirectTarget(pathname: string, search: string): string | null {
  if (!PLAIN_REGISTER_PATHS.test(pathname)) return null;
  if (new URLSearchParams(search).has('slug')) return null;
  return '/app/register';
}
