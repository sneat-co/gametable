import { describe, it, expect } from 'vitest';
import { renderSubscriptionBannerHtml, confirmEditWhilstUnpaid } from './subscription-banner.ts';

describe('the unpaid-venue banner', () => {
  it('says nothing to a venue that owes nothing', () => {
    expect(renderSubscriptionBannerHtml({ slug: 'x', plan: 'community_free' })).toBe('');
    expect(renderSubscriptionBannerHtml({ slug: 'x', plan: 'founding_pilot', subscription: { status: 'active' } })).toBe('');
  });

  it('stays quiet on the demo venues, which carry no plan at all', () => {
    // CANONICAL_VENUES have no `plan`, so the seeded demo venues must never
    // be nagged about a subscription nobody bought.
    expect(renderSubscriptionBannerHtml({ slug: 'the-gathering' })).toBe('');
  });

  it('appears for a paid venue that has not completed checkout', () => {
    const html = renderSubscriptionBannerHtml({ slug: 'x', plan: 'founding_pilot', subscription: { status: 'deferred' } });
    expect(html).toContain('subscription-banner');
    expect(html).toContain('/register/subscribe?venue=x');
  });

  it('escalates a failed payment but not a deferral', () => {
    const deferred = renderSubscriptionBannerHtml({ slug: 'x', plan: 'p', subscription: { status: 'deferred' } });
    const pastDue = renderSubscriptionBannerHtml({ slug: 'x', plan: 'p', subscription: { status: 'past_due' } });
    expect(deferred).not.toContain('is-urgent');
    expect(pastDue).toContain('is-urgent');
    expect(pastDue).toContain('Update card');
  });

  it('url-encodes the venue slug into the subscribe link', () => {
    expect(renderSubscriptionBannerHtml({ slug: 'a b&c', plan: 'p' })).toContain('venue=a%20b%26c');
  });

  it('promises the venue keeps working, because it does', () => {
    const html = renderSubscriptionBannerHtml({ slug: 'x', plan: 'p', subscription: { status: 'deferred' } });
    expect(html).toContain('not a lock');
  });
});

describe('the edit-time confirmation', () => {
  it('never interrupts a venue that owes nothing', () => {
    // No window.confirm is stubbed here: if it were called, this would throw.
    expect(confirmEditWhilstUnpaid({ slug: 'x', plan: 'community_free' }, 'Add table')).toBe(true);
    expect(confirmEditWhilstUnpaid({ slug: 'x', plan: 'p', subscription: { status: 'active' } }, 'Add table')).toBe(true);
  });

  it('lets the edit through when there is no way to ask', () => {
    // Non-browser render path: never silently swallow somebody's edit.
    expect(confirmEditWhilstUnpaid({ slug: 'x', plan: 'p' }, 'Add table')).toBe(true);
  });
});
