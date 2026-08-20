// Venue subscription state and the checkout client.
//
// The checkout itself is not ours: paymentus/backend/subscriptions owns the
// catalogue, the Stripe sessions, and the webhook that turns a completed
// payment into an entitlement, and sneat-go mounts it at /v0/checkout. This
// module is the GameTable storefront's client for that API, plus the local
// answer to one question the venue console keeps asking: is this venue paid
// up, and if not, what should we say about it?

import { getSneatApiBaseUrl } from './api/sneat-api.ts';
import { MONTHLY_PRICE_USD, ANNUAL_PRICE_USD } from './pricing.ts';

/** Our storefront id in the paymentus catalogue. */
export const CHECKOUT_SITE = 'gametable';

/** The plans that storefront sells, as the catalogue names them. */
export const PLAN_MONTHLY = 'gametable-business';
export const PLAN_ANNUAL = 'gametable-business-annual';

export type CheckoutPlanId = typeof PLAN_MONTHLY | typeof PLAN_ANNUAL;

/**
 * Where a venue stands with us.
 *
 * `deferred` is ours, not Stripe's: the venue chose to set up first and pay
 * later. It is deliberately distinct from `none` so the console can say
 * something accurate — "you haven't paid yet" reads very differently from
 * "you skipped this, here's the link".
 */
export type SubscriptionStatus = 'none' | 'deferred' | 'pending' | 'active' | 'past_due' | 'canceled';

export interface VenueSubscription {
  status: SubscriptionStatus;
  plan?: CheckoutPlanId;
  /** Stripe world the purchase belongs to; a test purchase is not a real one. */
  mode?: 'test' | 'live';
  sessionId?: string;
  updatedAt?: string;
}

/** Plans that carry no charge, so nothing to collect. */
const FREE_PLANS = new Set(['community_free']);

const STORAGE_PREFIX = 'gametable.subscription.';

export interface CheckoutPlanFacts {
  id: string;
  label: string;
  amount: number;
  currency: string;
  interval: string;
  perSeat: boolean;
}

export interface CheckoutConfig {
  publishableKey: string;
  site: string;
  mode: 'test' | 'live';
  plans: CheckoutPlanFacts[];
}

function checkoutBaseUrl(): string {
  return `${getSneatApiBaseUrl()}/v0/checkout`;
}

/** The storefront's publishable key and the plans it may sell. */
export async function fetchCheckoutConfig(): Promise<CheckoutConfig> {
  const response = await fetch(`${checkoutBaseUrl()}/config?site=${CHECKOUT_SITE}`, {
    headers: { Accept: 'application/json' },
  });
  if (!response.ok) {
    throw new CheckoutUnavailableError(await describeFailure(response));
  }
  return (await response.json()) as CheckoutConfig;
}

export interface CheckoutSession {
  clientSecret: string;
  sessionId: string;
  mode: 'test' | 'live';
}

/**
 * Open an embedded Stripe Checkout session for one of our plans.
 *
 * spaceId names the venue being paid for. It matters: an entitlement is keyed
 * by the buyer's email, which does not identify WHICH of their venues was
 * paid for — without it, someone running two venues would have one upgraded at
 * random. sneat-go's provisioner reads it back off the entitlement.
 */
export async function createCheckoutSession(plan: CheckoutPlanId, spaceId?: string): Promise<CheckoutSession> {
  const response = await fetch(`${checkoutBaseUrl()}/session`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(spaceId ? { site: CHECKOUT_SITE, plan, spaceId } : { site: CHECKOUT_SITE, plan }),
  });
  if (!response.ok) {
    throw new CheckoutUnavailableError(await describeFailure(response));
  }
  return (await response.json()) as CheckoutSession;
}

export interface CheckoutSessionStatus {
  status: string;
  customerEmail?: string | null;
  plan?: string | null;
  mode: 'test' | 'live';
}

/** What became of a session, once Stripe has returned the payer to us. */
export async function fetchSessionStatus(sessionId: string, mode?: string): Promise<CheckoutSessionStatus> {
  const query = new URLSearchParams({ site: CHECKOUT_SITE, session_id: sessionId });
  if (mode) query.set('mode', mode);
  const response = await fetch(`${checkoutBaseUrl()}/session-status?${query.toString()}`, {
    headers: { Accept: 'application/json' },
  });
  if (!response.ok) {
    throw new CheckoutUnavailableError(await describeFailure(response));
  }
  return (await response.json()) as CheckoutSessionStatus;
}

/**
 * Checkout could not be reached or is not ready to sell.
 *
 * Carries the API's own error code so a venue owner gets an honest sentence
 * rather than "something went wrong" — `catalog_not_bootstrapped` in
 * particular means we have not finished setting Stripe up, which is our
 * problem and not theirs.
 */
export class CheckoutUnavailableError extends Error {
  readonly code: string;

  constructor(code: string) {
    super(explainCheckoutFailure(code));
    this.name = 'CheckoutUnavailableError';
    this.code = code;
  }
}

export function explainCheckoutFailure(code: string): string {
  switch (code) {
    case 'catalog_not_bootstrapped':
    case 'not_configured':
    case 'mode_not_configured':
      return "Card payments aren't switched on yet at our end. Your venue is saved — email alex@sneat.co and we'll sort the subscription out directly.";
    case 'unknown_site_or_plan':
    case 'unknown_site':
      return 'That plan is not available from this page. Email alex@sneat.co and we will sort it out.';
    case 'stripe_error':
      return 'The payment provider turned that away. Nothing has been charged — try again, or email alex@sneat.co.';
    default:
      return "We couldn't reach the payment service. Your venue is saved and nothing has been charged.";
  }
}

async function describeFailure(response: Response): Promise<string> {
  try {
    const body = (await response.json()) as { code?: string };
    if (body?.code) return body.code;
  } catch {
    // A non-JSON error body tells us nothing beyond the status.
  }
  return `http_${response.status}`;
}

// --- What the console needs to know -------------------------------------

/** A venue on a paid plan that has not completed checkout owes us money. */
export function venueOwesPayment(venue: { plan?: string; subscription?: VenueSubscription }): boolean {
  if (!venue.plan || FREE_PLANS.has(venue.plan)) return false;
  const status = venue.subscription?.status ?? 'none';
  return status !== 'active';
}

/**
 * Whether an edit should be interrupted with a warning first.
 *
 * Deliberately a warning and not a block: a venue that has skipped payment
 * still has a game night on Tuesday, and locking them out of their own table
 * layout the evening before helps nobody. Read, share, and run tonight all
 * keep working.
 */
export function editNeedsPaymentWarning(venue: { plan?: string; subscription?: VenueSubscription }): boolean {
  return venueOwesPayment(venue);
}

/** One sentence for the banner, matched to how the venue got here. */
export function subscriptionHeadline(subscription?: VenueSubscription): string {
  switch (subscription?.status) {
    case 'deferred':
      return 'Your subscription is still to set up';
    case 'pending':
      return 'We are still waiting on your payment';
    case 'past_due':
      return 'Your last payment did not go through';
    case 'canceled':
      return 'Your subscription has been cancelled';
    default:
      return 'Your venue is not subscribed yet';
  }
}

export function subscriptionDetail(subscription?: VenueSubscription): string {
  switch (subscription?.status) {
    case 'pending':
      return 'Stripe has not confirmed it yet. This usually takes a moment — refresh, or check back shortly.';
    case 'past_due':
      return 'Everything keeps working for now, but update your card to avoid losing the venue console.';
    case 'canceled':
      return `Your venue stays online and your data is intact. Resubscribe any time at $${MONTHLY_PRICE_USD}/month or $${ANNUAL_PRICE_USD}/year.`;
    default:
      return `Everything still works — this is a reminder, not a lock. $${MONTHLY_PRICE_USD}/month or $${ANNUAL_PRICE_USD}/year, cancel any time.`;
  }
}

// --- Local record of a deferral -----------------------------------------
//
// Until the sneat-go provisioner writes subscription state onto the space,
// "I'll pay later" has nowhere server-side to live. Keeping it in this one
// module means there is a single place to delete when it does.

export function rememberDeferred(venueSlug: string): void {
  writeStored(venueSlug, { status: 'deferred', updatedAt: new Date().toISOString() });
}

export function rememberPending(venueSlug: string, plan: CheckoutPlanId, sessionId: string, mode: 'test' | 'live'): void {
  writeStored(venueSlug, { status: 'pending', plan, sessionId, mode, updatedAt: new Date().toISOString() });
}

export function rememberActive(venueSlug: string, plan: CheckoutPlanId | undefined, sessionId: string, mode: 'test' | 'live'): void {
  writeStored(venueSlug, { status: 'active', plan, sessionId, mode, updatedAt: new Date().toISOString() });
}

export function storedSubscription(venueSlug: string): VenueSubscription | undefined {
  try {
    const raw = localStorage.getItem(STORAGE_PREFIX + venueSlug);
    return raw ? (JSON.parse(raw) as VenueSubscription) : undefined;
  } catch {
    return undefined;
  }
}

function writeStored(venueSlug: string, subscription: VenueSubscription): void {
  try {
    localStorage.setItem(STORAGE_PREFIX + venueSlug, JSON.stringify(subscription));
  } catch {
    // Storage disabled: the banner falls back to "not subscribed", which is
    // the safe thing to say.
  }
}
