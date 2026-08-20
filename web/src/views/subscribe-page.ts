// The subscription step: where a venue actually pays, or chooses not to yet.
// Routes: /register/subscribe?venue=<slug>  and  /register/return
//
// The checkout itself is Stripe's embedded form, opened through paymentus's
// /v0/checkout endpoints. This page owns the two decisions around it — which
// term, and whether to do it now at all.

import { renderPublicHeaderHtml, renderPublicFooterHtml } from '../components/layout.ts';
import { icon } from '../components/icons.ts';
import { getVenueBySlug } from '../venue-registry.ts';
import {
  PLAN_MONTHLY,
  PLAN_ANNUAL,
  createCheckoutSession,
  fetchSessionStatus,
  rememberDeferred,
  rememberPending,
  rememberActive,
  storedSubscription,
  explainCheckoutFailure,
  CheckoutUnavailableError,
  type CheckoutPlanId,
} from '../subscription.ts';
import {
  MONTHLY_PRICE_USD,
  ANNUAL_PRICE_USD,
  MONTHLY_REFUND_DAYS,
  ANNUAL_REFUND_DAYS,
  annualSavingUsd,
} from '../pricing.ts';

function venueSlugFromQuery(): string {
  if (typeof window === 'undefined') return '';
  return new URLSearchParams(window.location.search).get('venue') || '';
}

export function renderSubscribePageView(): string {
  const slug = venueSlugFromQuery();
  const venue = slug ? getVenueBySlug(slug) : null;
  const venueName = venue?.name || 'your venue';

  return `
    ${renderPublicHeaderHtml()}
    <div class="subscribe-page">
      <div class="container subscribe-shell">
        <header class="subscribe-header">
          <div class="glow-badge">Last step</div>
          <h1>Set up billing for ${venueName}</h1>
          <p>
            ${MONTHLY_REFUND_DAYS} days to change your mind on monthly, ${ANNUAL_REFUND_DAYS} on annual.
            No contract, and cancelling never takes your venue offline.
          </p>
        </header>

        <div class="term-choice" role="radiogroup" aria-label="Billing term">
          <label class="term-option is-selected">
            <input type="radio" name="term" value="${PLAN_MONTHLY}" checked />
            <div class="term-body">
              <span class="term-name">Monthly</span>
              <span class="term-price">$${MONTHLY_PRICE_USD}<small>/month</small></span>
              <span class="term-note">${MONTHLY_REFUND_DAYS}-day money back</span>
            </div>
          </label>
          <label class="term-option">
            <input type="radio" name="term" value="${PLAN_ANNUAL}" />
            <div class="term-body">
              <span class="term-name">Annual <em>save $${annualSavingUsd()}</em></span>
              <span class="term-price">$${ANNUAL_PRICE_USD}<small>/year</small></span>
              <span class="term-note">${ANNUAL_REFUND_DAYS}-day money back</span>
            </div>
          </label>
        </div>

        <div id="checkout-mount" class="checkout-mount" hidden></div>

        <div id="checkout-problem" class="checkout-problem" hidden>
          <span class="checkout-problem-mark">${icon('alert', { size: 20 })}</span>
          <p id="checkout-problem-text"></p>
        </div>

        <div class="subscribe-actions">
          <button type="button" id="checkout-start-btn" class="btn btn-primary">
            ${icon('card')}<span>Continue to payment</span>
          </button>
          <button type="button" id="checkout-defer-btn" class="btn btn-secondary">
            ${icon('clock')}<span>Set up first, pay later</span>
          </button>
        </div>

        <p class="subscribe-footnote">
          Choosing "pay later" keeps everything working. You'll see a reminder in your venue
          console until the subscription is set up.
        </p>
      </div>
    </div>
    ${renderPublicFooterHtml()}
  `;
}

export function attachSubscribePageEvents(): void {
  const slug = venueSlugFromQuery();

  document.querySelectorAll<HTMLInputElement>('input[name="term"]').forEach((input) => {
    input.addEventListener('change', () => {
      document.querySelectorAll('.term-option').forEach((option) => {
        option.classList.toggle('is-selected', option.contains(input) && input.checked);
      });
    });
  });

  const selectedPlan = (): CheckoutPlanId => {
    const checked = document.querySelector<HTMLInputElement>('input[name="term"]:checked');
    return (checked?.value as CheckoutPlanId) || PLAN_MONTHLY;
  };

  const showProblem = (message: string) => {
    const box = document.getElementById('checkout-problem');
    const text = document.getElementById('checkout-problem-text');
    if (box && text) {
      text.textContent = message;
      box.hidden = false;
    }
  };

  document.getElementById('checkout-defer-btn')?.addEventListener('click', () => {
    if (slug) rememberDeferred(slug);
    window.location.href = slug ? `/manage/venue/${slug}` : '/manage';
  });

  document.getElementById('checkout-start-btn')?.addEventListener('click', async (e) => {
    const button = e.currentTarget as HTMLButtonElement;
    const plan = selectedPlan();
    button.disabled = true;
    button.textContent = 'Opening checkout…';
    try {
      // The venue's space is what the provisioner will set the plan on.
      const spaceId = slug ? getVenueBySlug(slug)?.spaceId : undefined;
      const session = await createCheckoutSession(plan, spaceId);
      if (slug) rememberPending(slug, plan, session.sessionId, session.mode);
      await mountStripeCheckout(session.clientSecret);
    } catch (error) {
      const message =
        error instanceof CheckoutUnavailableError
          ? error.message
          : explainCheckoutFailure('unreachable');
      showProblem(message);
      button.disabled = false;
      button.innerHTML = '<span>Try again</span>';
    }
  });
}

/**
 * Mount Stripe's embedded checkout.
 *
 * Stripe.js is loaded on demand rather than in index.html: a visitor reading
 * the landing page should not be paying for a payment SDK they will never
 * reach. Throws CheckoutUnavailableError so the caller's single failure path
 * covers a blocked script too.
 */
async function mountStripeCheckout(clientSecret: string): Promise<void> {
  const mount = document.getElementById('checkout-mount');
  if (!mount) return;
  const stripeGlobal = await loadStripeJs();
  const config = await import('../subscription.ts').then((m) => m.fetchCheckoutConfig());
  const stripe = stripeGlobal(config.publishableKey);
  const checkout = await stripe.initEmbeddedCheckout({ clientSecret });
  mount.hidden = false;
  checkout.mount('#checkout-mount');
  document.getElementById('checkout-start-btn')?.setAttribute('hidden', 'hidden');
}

type StripeFactory = (key: string) => {
  initEmbeddedCheckout(options: { clientSecret: string }): Promise<{ mount(selector: string): void }>;
};

function loadStripeJs(): Promise<StripeFactory> {
  const existing = (window as unknown as { Stripe?: StripeFactory }).Stripe;
  if (existing) return Promise.resolve(existing);
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://js.stripe.com/v3/';
    script.onload = () => {
      const factory = (window as unknown as { Stripe?: StripeFactory }).Stripe;
      if (factory) resolve(factory);
      else reject(new CheckoutUnavailableError('stripe_js_missing'));
    };
    script.onerror = () => reject(new CheckoutUnavailableError('stripe_js_blocked'));
    document.head.appendChild(script);
  });
}

// --- /register/return ----------------------------------------------------

export function renderCheckoutReturnView(): string {
  return `
    ${renderPublicHeaderHtml()}
    <div class="subscribe-page">
      <div class="container subscribe-shell" id="checkout-return-shell">
        <header class="subscribe-header">
          <div class="glow-badge">Checking with Stripe</div>
          <h1 id="return-title">Confirming your subscription…</h1>
          <p id="return-detail">One moment — we're asking Stripe whether the payment went through.</p>
        </header>
        <div class="subscribe-actions" id="return-actions" hidden></div>
      </div>
    </div>
    ${renderPublicFooterHtml()}
  `;
}

export async function attachCheckoutReturnEvents(): Promise<void> {
  const params = new URLSearchParams(window.location.search);
  const sessionId = params.get('session_id') || '';
  const mode = params.get('mode') || undefined;
  const title = document.getElementById('return-title');
  const detail = document.getElementById('return-detail');
  const actions = document.getElementById('return-actions');

  // Stripe returns to one URL for the whole storefront, so the venue this
  // belongs to comes from the pending record we wrote before redirecting.
  const slug = pendingVenueSlug(sessionId);

  const settle = (heading: string, body: string, links: string) => {
    if (title) title.textContent = heading;
    if (detail) detail.textContent = body;
    if (actions) {
      actions.innerHTML = links;
      actions.hidden = false;
    }
  };

  if (!sessionId) {
    settle(
      'We could not tell which checkout this was',
      'Nothing has been charged. Open your venue console and try the subscribe link again.',
      `<a class="btn btn-primary" href="/manage">${icon('arrow-right')}<span>Venue console</span></a>`
    );
    return;
  }

  try {
    const status = await fetchSessionStatus(sessionId, mode);
    if (status.status === 'complete') {
      if (slug) rememberActive(slug, status.plan as CheckoutPlanId | undefined, sessionId, status.mode);
      settle(
        'You are subscribed',
        `Thanks${status.customerEmail ? `, ${status.customerEmail}` : ''} — your venue is set up and the reminder is gone.`,
        `<a class="btn btn-primary" href="${slug ? `/manage/venue/${slug}` : '/manage'}">${icon('arrow-right')}<span>Open my venue</span></a>`
      );
      return;
    }
    settle(
      'Stripe has not confirmed this yet',
      'This sometimes lags by a moment. Your venue works either way — refresh this page, or carry on and check the console later.',
      `<a class="btn btn-secondary" href="${slug ? `/manage/venue/${slug}` : '/manage'}">${icon('arrow-right')}<span>Carry on</span></a>`
    );
  } catch (error) {
    settle(
      'We could not reach Stripe just now',
      error instanceof CheckoutUnavailableError ? error.message : explainCheckoutFailure('unreachable'),
      `<a class="btn btn-secondary" href="${slug ? `/manage/venue/${slug}` : '/manage'}">${icon('arrow-right')}<span>Carry on</span></a>`
    );
  }
}

/** Which venue opened this checkout, from the pending record we wrote first. */
function pendingVenueSlug(sessionId: string): string {
  const explicit = new URLSearchParams(window.location.search).get('venue');
  if (explicit) return explicit;
  try {
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i);
      if (!key || !key.startsWith('gametable.subscription.')) continue;
      const slug = key.slice('gametable.subscription.'.length);
      if (storedSubscription(slug)?.sessionId === sessionId) return slug;
    }
  } catch {
    // Storage disabled — fall through to the generic console link.
  }
  return '';
}
