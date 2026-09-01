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
