// Dedicated pricing page for GameTable.space.
// Route: /pricing
//
// The landing page sells; this page is for the venue owner who has decided
// they are interested and now wants the awkward questions answered — what it
// costs, what happens to their data, and whether they are locked in.

import { renderPublicHeaderHtml, renderPublicFooterHtml } from '../components/layout.ts';
import { icon } from '../components/icons.ts';
import { renderPricingCardsHtml } from '../components/pricing-cards.ts';
import {
  MONTHLY_PRICE_USD,
  ANNUAL_PRICE_USD,
  MONTHLY_REFUND_DAYS,
  ANNUAL_REFUND_DAYS,
  PERSONAL_SETUP_PLACES,
  annualSavingUsd,
  annualAsMonthlyUsd,
} from '../pricing.ts';

interface ComparisonRow {
  label: string;
  community: string | boolean;
  business: string | boolean;
}

const COMPARISON: { group: string; rows: ComparisonRow[] }[] = [
  {
    group: 'Your community',
    rows: [
      { label: 'Public venue or club profile', community: true, business: true },
      { label: 'Weekly recurring schedule', community: true, business: true },
      { label: 'Shareable RSVP links (no player account)', community: true, business: true },
      { label: 'WhatsApp, Telegram, and Discord share cards', community: true, business: true },
    ],
  },
  {
    group: 'Your floor',
    rows: [
      { label: 'Table and room layouts', community: false, business: true },
      { label: 'Live table status and walk-in seating', community: false, business: true },
      { label: 'Printable table tent cards with QR', community: false, business: true },
      { label: 'On-table QR companion for guests', community: false, business: true },
    ],
  },
  {
    group: 'Your shelf',
    rows: [
      { label: 'Game library catalogue', community: false, business: true },
      { label: 'Shelf codes and condition tracking', community: false, business: true },
    ],
  },
  {
    group: 'Competition',
    rows: [
      { label: 'Single-elimination brackets', community: true, business: true },
      { label: 'Round-robin and table allocation', community: false, business: true },
      { label: 'Results held in Competios', community: false, business: true },
      { label: 'Up to 100 players per event', community: false, business: true },
    ],
  },
  {
    group: 'Getting started',
    rows: [
      { label: 'Self-service setup', community: true, business: true },
      { label: 'We set your venue up in person (Limerick & Dublin)', community: false, business: true },
      { label: 'Money-back window', community: 'n/a — free', business: `${MONTHLY_REFUND_DAYS} / ${ANNUAL_REFUND_DAYS} days` },
    ],
  },
];

const FAQ: { q: string; a: string }[] = [
  {
    q: 'Do you take a cut of my door money or entry fees?',
    a: `No. $${MONTHLY_PRICE_USD} a month is the whole thing, whether you run one game night or forty. We do not process your entry fees, we do not take a percentage of a tournament pot, and there is no per-player charge. What your players pay you stays between you and them.`,
  },
  {
    q: 'Do my players need an account?',
    a: 'Not to look. Anyone can open your venue page, browse tonight\'s schedule, check what is on the shelf, and follow a bracket without signing in or installing anything. They sign in only at the point of actually submitting an RSVP, and their draft is kept while they do.',
  },
  {
    q: 'Am I locked in?',
    a: `No contract. If you decide it is not for you, you get your money back within ${MONTHLY_REFUND_DAYS} days on monthly or ${ANNUAL_REFUND_DAYS} days on annual — a refund, not a credit.`,
  },
  {
    q: 'I already run organised play through Wizards EventLink. Does this replace it?',
    a: 'No, and it should not. EventLink is how your play stays sanctioned. GameTable shows your official Companion code beside your own table allocations so players see both in one place. We sit next to the publisher tools rather than asking you to risk your WPN status.',
  },
  {
    q: 'What if I run events bigger than 100 players?',
    a: 'Talk to me before you sign up. A hundred is the ceiling on the standard Business plan because it is the honest limit of what we have tested; a convention-scale event deserves a conversation rather than a checkout page.',
  },
  {
    q: 'Is annual actually cheaper?',
    a: `Yes, materially. Twelve months at $${MONTHLY_PRICE_USD} is $${MONTHLY_PRICE_USD * 12}; the annual plan is $${ANNUAL_PRICE_USD}, so it saves $${annualSavingUsd()} — about $${annualAsMonthlyUsd()} a month.`,
  },
  {
    q: 'We are a university society with no budget. Is Community really free?',
    a: 'Yes, permanently, and it is not a trial. Student societies, school clubs, and non-profit groups get the profile, the recurring schedule, the shareable RSVP links, and single-elimination brackets at no cost. We would rather you run your Thursday night on this than on a spreadsheet.',
  },
  {
    q: 'What is not built yet?',
    a: 'Swiss pairing with automatic table assignment, live-updating public brackets, FIDE and ICU rating-file export for chess, and the Best Coast Pairings deep link for 40k army lists are all on the roadmap rather than in the product. If one of those is the reason you would sign up, say so and I will tell you honestly where it is.',
  },
];

function cell(value: string | boolean): string {
  if (value === true) return `<td class="is-yes">${icon('check', { title: 'Included' })}</td>`;
  if (value === false) return '<td class="is-no"><span aria-label="Not included">—</span></td>';
  return `<td>${value}</td>`;
}

export function renderPricingPageView(): string {
  return `
    ${renderPublicHeaderHtml()}
    <div class="pricing-page">
      <div class="container">
        <header class="pricing-page-header">
          <div class="glow-badge">Pricing</div>
          <h1>$${MONTHLY_PRICE_USD} a month. That's the whole thing.</h1>
          <p>
            One price whichever capabilities you switch on. No cut of your door money, no per-player
            fee, no paying to skip a waitlist, and no contract. Free forever for student and
            non-profit clubs.
          </p>
        </header>

        ${renderPricingCardsHtml()}

        <section class="pricing-compare" aria-labelledby="compare-heading">
          <h2 id="compare-heading">What's in each</h2>
          <div class="compare-scroll">
            <table class="compare-table">
              <thead>
                <tr>
                  <th scope="col">Capability</th>
                  <th scope="col">Community<span>$0</span></th>
                  <th scope="col" class="is-featured">Business<span>$${MONTHLY_PRICE_USD}/mo</span></th>
                </tr>
              </thead>
              ${COMPARISON.map(
                (section) => `
                <tbody>
                  <tr class="compare-group"><th scope="rowgroup" colspan="3">${section.group}</th></tr>
                  ${section.rows
                    .map(
                      (row) => `
                    <tr>
                      <th scope="row">${row.label}</th>
                      ${cell(row.community)}
                      ${cell(row.business)}
                    </tr>
                  `
                    )
                    .join('')}
                </tbody>
              `
              ).join('')}
            </table>
          </div>
        </section>

        <section class="pricing-faq" aria-labelledby="faq-heading">
          <h2 id="faq-heading">The awkward questions</h2>
          <div class="faq-list">
            ${FAQ.map(
              (item) => `
              <details class="faq-item">
                <summary>
                  <span>${item.q}</span>
                  ${icon('chevron-down')}
                </summary>
                <p>${item.a}</p>
              </details>
            `
            ).join('')}
          </div>
        </section>

        <aside class="pricing-close">
          <div class="glow-badge">Early access</div>
          <h2>Still not sure it's worth $${MONTHLY_PRICE_USD}?</h2>
          <p>
            Then let me set it up for you first. I'll build your table layout, import your game
            library, and run one game night with you — personally, for the next
            ${PERSONAL_SETUP_PLACES} venues. You have ${MONTHLY_REFUND_DAYS} days to get your money
            back, so the worst case is one well-organised night.
          </p>
          <div class="pricing-close-actions">
            <a href="mailto:alex@sneat.co?subject=GameTable%20setup" class="btn btn-primary">
              ${icon('mail')}<span>Email me — alex@sneat.co</span>
            </a>
            <a href="/app/register" class="btn btn-secondary">${icon('building')}<span>Set up my venue</span></a>
          </div>
          <p class="pricing-close-note">
            Prices in US dollars. Annual is $${ANNUAL_PRICE_USD}, billed once.
          </p>
        </aside>
      </div>
    </div>
    ${renderPublicFooterHtml()}
  `;
}
