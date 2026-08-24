// The two plan cards, shared by the landing page's pricing section and the
// dedicated /pricing page so the two can never disagree about the offer.

import { icon } from './icons.ts';
import {
  MONTHLY_PRICE_USD,
  MONTHLY_REFUND_DAYS,
  ANNUAL_REFUND_DAYS,
  annualOfferLine,
  monthlyPriceLabel,
} from '../pricing.ts';

export const COMMUNITY_FEATURES = [
  'Public club profile',
  'Weekly recurring schedule',
  'Shareable RSVP links',
  'Single-elimination brackets',
  'Set it up yourself',
];

export const BUSINESS_FEATURES = [
  'Everything in Community',
  'Table and room layouts',
  'Game library and condition tracking',
  'Tournament results and table allocation',
  'The staff console',
  'Up to 100 players per event',
];

export function renderPricingCardsHtml(): string {
  return `
    <div class="pricing-grid">
      <div class="pricing-card">
        <div>
          <span class="plan-tag">Clubs and societies</span>
          <h3 class="plan-name">Community</h3>
          <p class="plan-for">University gaming societies, school clubs, and non-profit groups.</p>
          <div class="pricing-price">$0 <span>forever</span></div>
          <ul class="pricing-features">
            ${COMMUNITY_FEATURES.map((f) => `<li>${f}</li>`).join('')}
          </ul>
        </div>
        <a href="/app/register" class="btn btn-secondary">Start free</a>
      </div>

      <div class="pricing-card featured">
        <div>
          <span class="plan-tag is-featured">Stores, cafés, and gaming centres</span>
          <h3 class="plan-name">Business</h3>
          <p class="plan-for">Friendly Local Game Stores, board game cafés, and dedicated gaming venues.</p>
          <div class="pricing-price">${monthlyPriceLabel()} <span>/ month</span></div>
          <p class="plan-alt">${annualOfferLine()}</p>
          <ul class="guarantee-list">
            <li>${icon('shield')}<span><strong>${MONTHLY_REFUND_DAYS} days</strong> money back on monthly</span></li>
            <li>${icon('shield')}<span><strong>${ANNUAL_REFUND_DAYS} days</strong> money back on annual</span></li>
          </ul>
          <ul class="pricing-features">
            ${BUSINESS_FEATURES.map((f) => `<li>${f}</li>`).join('')}
            <li><strong>We set your venue up in person (Limerick &amp; Dublin)</strong></li>
          </ul>
        </div>
        <a href="/app/register" class="btn btn-primary">Start Business — $${MONTHLY_PRICE_USD}/month</a>
      </div>
    </div>
  `;
}
