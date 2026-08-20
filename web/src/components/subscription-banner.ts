// The unpaid-venue banner, and the warning an edit gets before it saves.
//
// A venue that chose "set up now, pay later" keeps working: it can be read,
// shared, and run tonight. What it gets is a standing reminder at the top of
// the console and a confirmation step in front of edits — enough to be
// unmissable, not enough to strand somebody the evening before a game night.

import { icon } from './icons.ts';
import {
  venueOwesPayment,
  editNeedsPaymentWarning,
  subscriptionHeadline,
  subscriptionDetail,
  type VenueSubscription,
} from '../subscription.ts';
import { MONTHLY_PRICE_USD } from '../pricing.ts';

interface BannerVenue {
  slug: string;
  plan?: string;
  subscription?: VenueSubscription;
}

/** The console banner. Empty string when the venue owes nothing. */
export function renderSubscriptionBannerHtml(venue: BannerVenue): string {
  if (!venueOwesPayment(venue)) return '';
  const status = venue.subscription?.status ?? 'none';
  const urgent = status === 'past_due';

  return `
    <div class="subscription-banner${urgent ? ' is-urgent' : ''}" role="status" data-venue-slug="${venue.slug}">
      <span class="subscription-banner-mark">${icon(urgent ? 'alert' : 'card', { size: 20 })}</span>
      <div class="subscription-banner-copy">
        <strong>${subscriptionHeadline(venue.subscription)}</strong>
        <span>${subscriptionDetail(venue.subscription)}</span>
      </div>
      <div class="subscription-banner-actions">
        <a class="btn btn-primary btn-sm" href="/register/subscribe?venue=${encodeURIComponent(venue.slug)}">
          ${icon('card')}<span>${status === 'past_due' ? 'Update card' : `Subscribe — $${MONTHLY_PRICE_USD}/mo`}</span>
        </a>
        <a class="btn btn-secondary btn-sm" href="/pricing">${icon('arrow-right')}<span>What I get</span></a>
      </div>
    </div>
  `;
}

/**
 * Ask before an edit on an unsubscribed venue.
 *
 * Returns true when the edit should go ahead. A venue that owes nothing is
 * never interrupted, so callers can put this in front of every edit without
 * thinking about plans.
 */
export function confirmEditWhilstUnpaid(venue: BannerVenue, whatChanges: string): boolean {
  if (!editNeedsPaymentWarning(venue)) return true;
  if (typeof window === 'undefined' || typeof window.confirm !== 'function') return true;
  return window.confirm(
    `${whatChanges}\n\n` +
      `${subscriptionHeadline(venue.subscription)}. Your changes are saved and your venue keeps working — ` +
      `we'll keep reminding you until the subscription is set up.\n\n` +
      `Continue?`
  );
}
