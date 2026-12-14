// Client-Side Router for GameTable.space
// Handles URL routing, browser history, and view rendering into #app-root.

import { renderTableQRView } from './views/table-qr.ts';
import { renderTablePrintView } from './views/table-print.ts';
import { renderTableSettingsView, attachTableSettingsEvents } from './views/table-settings.ts';
import { renderVenuePortalView, attachVenuePortalEvents, isPortalTabSlug } from './views/venue-portal.ts';
import { renderOperatorConsoleView, attachOperatorEvents } from './views/operator-console.ts';
import { renderVenuesListView } from './views/venues-list.ts';
import { renderFloorPlanEditorView, attachFloorPlanEditorEvents } from './views/floor-plan-editor.ts';
import { renderVenueRegistrationView, attachVenueRegisterEvents } from './views/venue-register.ts';
import { renderLandingPageView, attachLandingPageEvents } from './views/landing-page.ts';
import { updateHeaderAuthState, initFirebaseAuthListener } from './auth.ts';
import { trackPageView } from './analytics.ts';
import { renderGameSettingsView, attachGameSettingsEvents } from './views/game-settings.ts';
import { renderPricingPageView } from './views/pricing-page.ts';
import {
  renderSubscribePageView,
  attachSubscribePageEvents,
  renderCheckoutReturnView,
  attachCheckoutReturnEvents,
} from './views/subscribe-page.ts';
import { applyThemeForPath } from './theme.ts';
import { applyPageMeta } from './page-meta.ts';
import { getVenueBySlug } from './venue-registry.ts';
import { attachThemeToggle, attachNavToggle } from './components/layout.ts';
import { FLOOR_PLAN_ROUTE, MANAGE_VENUE_TAB_ROUTE, plainRegisterRedirectTarget } from './route-patterns.ts';

export function handleRoute(trackNavigation = true): void {
  const path = window.location.pathname;
  // Marketing and public pages run light, in-venue surfaces run dark. Stamp
  // before rendering so the first paint is already the right theme.
  applyThemeForPath(path);
  applyPageMeta(path, venueNameForPath(path));
  if (trackNavigation) trackPageView(path);
  const appRoot = document.getElementById('app-root');
  if (!appRoot) return;

  // 1a. Match /manage/venue/:venueSlug/new-game
  const newGameMatch = path.match(/^\/manage\/venue\/([a-zA-Z0-9_-]+)\/new-game\/?$/);
  if (newGameMatch) {
    appRoot.innerHTML = renderGameSettingsView(newGameMatch[1]);
    attachGameSettingsEvents(newGameMatch[1]);
    return;
  }

  // 1b. Match /manage/venue/:venueSlug/game/:gameId
  const gameSettingsMatch = path.match(/^\/manage\/venue\/([a-zA-Z0-9_-]+)\/(?:game|games)\/([a-zA-Z0-9_-]+)\/?$/);
  if (gameSettingsMatch) {
    appRoot.innerHTML = renderGameSettingsView(gameSettingsMatch[1], gameSettingsMatch[2]);
    attachGameSettingsEvents(gameSettingsMatch[1], gameSettingsMatch[2]);
    return;
  }

  // 1c. Match /manage/venue/:venueSlug/floor-plan
  //
  // ORDERING IS CORRECTNESS HERE, not tidiness. The generic
  // /manage/venue/:slug/:tab rule below matches 'floor-plan' — its character
  // class includes the hyphen — so it would claim this URL and render the
  // operator console with an unknown tab. This rule must stay above it.
  const floorPlanMatch = path.match(FLOOR_PLAN_ROUTE);
  if (floorPlanMatch) {
    appRoot.innerHTML = renderFloorPlanEditorView(floorPlanMatch[1]);
    attachFloorPlanEditorEvents(floorPlanMatch[1]);
    return;
  }

  // 1d. Match /manage/venue/:venueSlug/table/:tableId (and /tables/:tableId)
  const tableSettingsMatch = path.match(/^\/manage\/venue\/([a-zA-Z0-9_-]+)\/(?:table|tables)\/([a-zA-Z0-9_-]+)(?:\/settings)?\/?$/);
  if (tableSettingsMatch) {
    appRoot.innerHTML = renderTableSettingsView(tableSettingsMatch[1], tableSettingsMatch[2]);
    attachTableSettingsEvents(tableSettingsMatch[1], tableSettingsMatch[2]);
    return;
  }

  // 2. Match /manage/venue/:venueSlug/:tab?
  const manageMatch = path.match(MANAGE_VENUE_TAB_ROUTE);
  if (manageMatch) {
    appRoot.innerHTML = renderOperatorConsoleView(manageMatch[1], manageMatch[2] || 'overview');
    attachOperatorEvents();
    return;
  }

  // 2. Legacy operator & generic manage shortcuts -> Redirect to /manage/venue/:slug
  if (
    path === '/operator' ||
    path === '/operator/' ||
    path === '/dashboard' ||
    path === '/dashboard/' ||
    path === '/manage' ||
    path === '/manage/' ||
    path === '/manage/venue' ||
    path === '/manage/venue/' ||
    path.startsWith('/operator/') ||
    path.startsWith('/dashboard/')
  ) {
    const parts = path.split('/').filter(Boolean);
    const tab = parts[1] || '';
    const redirectUrl = tab ? `/manage/venue/the-gathering/${tab}` : `/manage/venue/the-gathering`;
    window.history.replaceState({}, '', redirectUrl);
    appRoot.innerHTML = renderOperatorConsoleView('the-gathering', tab || 'overview');
    attachOperatorEvents();
    return;
  }

  // 2b. Stripe returns the payer here after embedded checkout. Must be
  // matched before the /register prefix below claims it.
  if (path === '/register/return' || path === '/register/return/') {
    appRoot.innerHTML = renderCheckoutReturnView();
    updateHeaderAuthState();
    attachThemeToggle();
    attachNavToggle();
    void attachCheckoutReturnEvents();
    return;
  }

  // 2c. The billing step, reachable from registration and from the console's
  // unpaid banner.
  if (path === '/register/subscribe' || path === '/register/subscribe/') {
    appRoot.innerHTML = renderSubscribePageView();
    attachSubscribePageEvents();
    updateHeaderAuthState();
    attachThemeToggle();
    attachNavToggle();
    return;
  }

  // 3. Match /register, /register-venue, or /venues/register. Without ?slug=
  // these moved into the Angular app (see plainRegisterRedirectTarget).
  const registerRedirect = plainRegisterRedirectTarget(path, window.location.search);
  if (registerRedirect) {
    window.location.replace(registerRedirect);
    return;
  }
  if (
    path === '/register' ||
    path === '/register/' ||
    path === '/register-venue' ||
    path === '/register-venue/' ||
    path === '/venues/register' ||
    path === '/venues/register/'
  ) {
    appRoot.innerHTML = renderVenueRegistrationView();
    attachVenueRegisterEvents();
    updateHeaderAuthState();
    attachThemeToggle();
    attachNavToggle();
    return;
  }

  // 4. Match /venues or /venues/
  if (path === '/venues' || path === '/venues/' || path.startsWith('/venues/')) {
    appRoot.innerHTML = renderVenuesListView();
    updateHeaderAuthState();
    attachThemeToggle();
    attachNavToggle();
    return;
  }

  // 5. Match /venue/:venueSlug/print-tables (and legacy /v/:venueSlug/print-tables)
  const printMatch = path.match(/^\/(?:venue|v)\/([a-zA-Z0-9_-]+)\/print-tables\/?$/);
  if (printMatch) {
    appRoot.innerHTML = renderTablePrintView(printMatch[1]);
    return;
  }

  // 6. Match /venue/:venueSlug/t/:tableId (and legacy /v/:venueSlug/t/:tableId)
  const tableMatch = path.match(/^\/(?:venue|v)\/([a-zA-Z0-9_-]+)\/t\/([a-zA-Z0-9_-]+)\/?$/);
  if (tableMatch) {
    appRoot.innerHTML = renderTableQRView(tableMatch[1], tableMatch[2]);
    document.getElementById('qr-help-btn')?.addEventListener('click', () => {
      alert('Staff has been notified! Someone will assist you shortly.');
    });
    document.getElementById('qr-discord-btn')?.addEventListener('click', () => {
      window.open('https://discord.com', '_blank');
    });
    return;
  }

  // 6b. Match /venue/:venueSlug/:tab (and legacy /v/:venueSlug/:tab) — one of
  // the venue portal's own tab URLs, e.g. /venue/the-gathering/events. Must
  // come after the /t/:tableId match above (different, 3-segment route) and
  // before the bare /venue/:venueSlug match below (its own fallback default).
  const venueTabMatch = path.match(/^\/(?:venue|v)\/([a-zA-Z0-9_-]+)\/([a-zA-Z0-9_-]+)\/?$/);
  if (venueTabMatch && isPortalTabSlug(venueTabMatch[2])) {
    appRoot.innerHTML = renderVenuePortalView(venueTabMatch[1], venueTabMatch[2]);
    attachVenuePortalEvents();
    updateHeaderAuthState();
    attachThemeToggle();
    attachNavToggle();
    return;
  }

  // 7. Match /venue/:venueSlug (and legacy /v/:venueSlug) — renders the
  // default tab (Events). Kept working bare, no forced redirect: this URL
  // may already be shared/printed/QR-coded.
  const venueMatch = path.match(/^\/(?:venue|v)\/([a-zA-Z0-9_-]+)\/?$/);
  if (venueMatch) {
    appRoot.innerHTML = renderVenuePortalView(venueMatch[1]);
    attachVenuePortalEvents();
    updateHeaderAuthState();
    attachThemeToggle();
    attachNavToggle();
    return;
  }

  // 8. Match /pricing
  if (path === '/pricing' || path === '/pricing/') {
    appRoot.innerHTML = renderPricingPageView();
    updateHeaderAuthState();
    attachThemeToggle();
    attachNavToggle();
    return;
  }

  // Default: Landing Page
  appRoot.innerHTML = renderLandingPageView();
  attachLandingPageEvents();
  updateHeaderAuthState();
    attachThemeToggle();
    attachNavToggle();
}

/**
 * Honour the fragment on a same-origin link. The click handler used to scroll
 * to the top unconditionally, which silently broke every "/#section" link in
 * the header — the URL changed and nothing moved.
 */
function scrollToFragmentOrTop(fragment: string | undefined): void {
  if (!fragment) {
    window.scrollTo(0, 0);
    return;
  }
  // Wait a frame so a freshly rendered view has its elements in the document.
  requestAnimationFrame(() => {
    const target = document.getElementById(fragment);
    if (target) target.scrollIntoView({ behavior: 'smooth' });
    else window.scrollTo(0, 0);
  });
}

/** The venue a route is about, so its title can name it. */
function venueNameForPath(path: string): string | undefined {
  const match = path.match(/^\/(?:venue|v|manage\/venue)\/([a-zA-Z0-9_-]+)/);
  if (!match) return undefined;
  return getVenueBySlug(match[1])?.name;
}

export function initRouter(): void {
  initFirebaseAuthListener((user, previousUser) => {
    if (user || previousUser || document.querySelector('[data-session-restoring]')) {
      handleRoute(false);
    }
  });

  window.addEventListener('popstate', () => handleRoute());

  document.body.addEventListener('click', (e) => {
    const target = (e.target as HTMLElement).closest('a');
    if (target?.hasAttribute('data-document')) return;
    if (target && target.getAttribute('href')?.startsWith('/')) {
      const href = target.getAttribute('href')!;
      if (!href.startsWith('//') && !href.startsWith('http') && !href.startsWith('mailto:')) {
        e.preventDefault();
        const [pathPart, fragment] = href.split('#');
        const samePage = (pathPart || '/') === window.location.pathname;
        window.history.pushState({}, '', href);
        // Re-render unless we are only moving within the page we are already on.
        if (!samePage) handleRoute();
        scrollToFragmentOrTop(fragment);
      }
    }
  });

  handleRoute();
}
