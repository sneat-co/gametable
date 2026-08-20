import { describe, it, expect, afterEach } from 'vitest';
import {
  venueOwesPayment,
  editNeedsPaymentWarning,
  subscriptionHeadline,
  subscriptionDetail,
  explainCheckoutFailure,
  PLAN_MONTHLY,
  PLAN_ANNUAL,
  CHECKOUT_SITE,
  createCheckoutSession,
  type VenueSubscription,
} from './subscription.ts';

const paid = (subscription?: VenueSubscription) => ({ plan: 'founding_pilot', subscription });

describe('who owes payment', () => {
  it('never chases a free community venue', () => {
    expect(venueOwesPayment({ plan: 'community_free' })).toBe(false);
    expect(venueOwesPayment({ plan: 'community_free', subscription: { status: 'none' } })).toBe(false);
  });

  it('chases a paid venue that has not completed checkout', () => {
    expect(venueOwesPayment(paid())).toBe(true);
    expect(venueOwesPayment(paid({ status: 'none' }))).toBe(true);
    expect(venueOwesPayment(paid({ status: 'deferred' }))).toBe(true);
    expect(venueOwesPayment(paid({ status: 'pending' }))).toBe(true);
  });

  it('leaves a subscribed venue alone', () => {
    expect(venueOwesPayment(paid({ status: 'active' }))).toBe(false);
  });

  it('chases again once a subscription lapses or is cancelled', () => {
    expect(venueOwesPayment(paid({ status: 'past_due' }))).toBe(true);
    expect(venueOwesPayment(paid({ status: 'canceled' }))).toBe(true);
  });

  it('says nothing about a venue with no plan at all', () => {
    expect(venueOwesPayment({})).toBe(false);
  });
});

describe('the edit-time warning', () => {
  it('warns exactly when payment is owed', () => {
    expect(editNeedsPaymentWarning(paid({ status: 'deferred' }))).toBe(true);
    expect(editNeedsPaymentWarning(paid({ status: 'active' }))).toBe(false);
    expect(editNeedsPaymentWarning({ plan: 'community_free' })).toBe(false);
  });
});

describe('what the banner says', () => {
  it('distinguishes skipping payment from never having started', () => {
    expect(subscriptionHeadline({ status: 'deferred' })).not.toBe(subscriptionHeadline({ status: 'none' }));
  });

  it('has a distinct line for every state it can be in', () => {
    const states: VenueSubscription['status'][] = ['none', 'deferred', 'pending', 'past_due', 'canceled'];
    const headlines = states.map((status) => subscriptionHeadline({ status }));
    expect(new Set(headlines).size).toBe(headlines.length);
  });

  it('reassures rather than threatens, because nothing is locked', () => {
    expect(subscriptionDetail({ status: 'deferred' })).toContain('not a lock');
    expect(subscriptionDetail({ status: 'canceled' })).toContain('data is intact');
  });

  it('quotes both prices where it quotes a price', () => {
    expect(subscriptionDetail({ status: 'deferred' })).toContain('$15');
    expect(subscriptionDetail({ status: 'deferred' })).toContain('$99');
  });
});

describe('explaining a checkout failure', () => {
  it('owns an un-bootstrapped catalogue as our problem, not the venue\'s', () => {
    const message = explainCheckoutFailure('catalog_not_bootstrapped');
    expect(message).toContain('our end');
    expect(message).toContain('venue is saved');
  });

  it('says nothing was charged when a payment attempt fails', () => {
    expect(explainCheckoutFailure('stripe_error')).toContain('Nothing has been charged');
    expect(explainCheckoutFailure('http_500')).toContain('nothing has been charged');
  });

  it('always says something, even for a code it has never seen', () => {
    expect(explainCheckoutFailure('who_knows').length).toBeGreaterThan(20);
  });
});

describe('catalogue identifiers', () => {
  it('matches the storefront and plan ids paymentus declares', () => {
    // These are a contract with paymentus/backend/subscriptions/catalog.go —
    // a typo here is a 400 unknown_site_or_plan at the checkout.
    expect(CHECKOUT_SITE).toBe('gametable');
    expect(PLAN_MONTHLY).toBe('gametable-business');
    expect(PLAN_ANNUAL).toBe('gametable-business-annual');
  });
});

describe('naming the venue at checkout', () => {
  const originalFetch = globalThis.fetch;
  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  const capture = () => {
    const seen: { body: unknown }[] = [];
    globalThis.fetch = (async (_url: string, init: RequestInit) => {
      seen.push({ body: JSON.parse(String(init.body)) });
      return {
        ok: true,
        json: async () => ({ clientSecret: 'sec', sessionId: 'cs_1', mode: 'test' }),
      } as unknown as Response;
    }) as typeof fetch;
    return seen;
  };

  it('sends the space so the provisioner knows which venue was paid for', async () => {
    const seen = capture();
    await createCheckoutSession(PLAN_MONTHLY, 'space-gathering-limerick');
    expect(seen[0].body).toEqual({
      site: CHECKOUT_SITE,
      plan: PLAN_MONTHLY,
      spaceId: 'space-gathering-limerick',
    });
  });

  it('omits the key entirely rather than sending an empty space', async () => {
    const seen = capture();
    await createCheckoutSession(PLAN_ANNUAL);
    expect(seen[0].body).toEqual({ site: CHECKOUT_SITE, plan: PLAN_ANNUAL });
    expect(seen[0].body).not.toHaveProperty('spaceId');
  });
});
