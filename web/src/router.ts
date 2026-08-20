// Client-Side Router for GameTable.space
// Handles URL routing, browser history, and view rendering into #app-root.

import { renderTableQRView } from './views/table-qr.ts';
import { renderTablePrintView } from './views/table-print.ts';
import { renderTableSettingsView, attachTableSettingsEvents } from './views/table-settings.ts';
import { renderVenuePortalView, attachVenuePortalEvents, isPortalTabSlug } from './views/venue-portal.ts';
import { renderOperatorConsoleView, attachOperatorEvents } from './views/operator-console.ts';
import { renderVenuesListView } from './views/venues-list.ts';
import { renderVenueRegistrationView, attachVenueRegisterEvents } from './views/venue-register.ts';
import { renderLandingPageView, attachLandingPageEvents } from './views/landing-page.ts';
import { updateHeaderAuthState, initFirebaseAuthListener } from './auth.ts';
import { trackPageView } from './analytics.ts';
import { renderGameSettingsView, attachGameSettingsEvents } from './views/game-settings.ts';
import { applyThemeForPath } from './theme.ts';
import { attachThemeToggle, attachNavToggle } from './components/layout.ts';

export function handleRoute(): void {
  const path = window.location.pathname;
  // Marketing and public pages run light, in-venue surfaces run dark. Stamp
  // before rendering so the first paint is already the right theme.
  applyThemeForPath(path);
  trackPageView(path);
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

  // 1c. Match /manage/venue/:venueSlug/table/:tableId (and /tables/:tableId)
  const tableSettingsMatch = path.match(/^\/manage\/venue\/([a-zA-Z0-9_-]+)\/(?:table|tables)\/([a-zA-Z0-9_-]+)(?:\/settings)?\/?$/);
  if (tableSettingsMatch) {
    appRoot.innerHTML = renderTableSettingsView(tableSettingsMatch[1], tableSettingsMatch[2]);
    attachTableSettingsEvents(tableSettingsMatch[1], tableSettingsMatch[2]);
    return;
  }

  // 2. Match /manage/venue/:venueSlug/:tab?
  const manageMatch = path.match(/^\/manage\/venue\/([a-zA-Z0-9_-]+)(?:\/([a-zA-Z0-9_-]+))?\/?$/);
  if (manageMatch) {
    appRoot.innerHTML = renderOperatorConsoleView(manageMatch[1], manageMatch[2] || 'overview');
    attachOperatorEvents();
    return;
  }

  // 2. Legacy operator & generic manage shortcuts -> Redirect to /manage/venue/:slug
  if (
    path === '/operator' ||
    path === '/operator/' ||
    path === '/app' ||
    path === '/app/' ||
    path === '/dashboard' ||
    path === '/dashboard/' ||
    path === '/manage' ||
    path === '/manage/' ||
    path === '/manage/venue' ||
    path === '/manage/venue/' ||
    path.startsWith('/operator/') ||
    path.startsWith('/app/') ||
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

  // 3. Match /register, /register-venue, or /venues/register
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

  // Default: Landing Page
  appRoot.innerHTML = renderLandingPageView();
  attachLandingPageEvents();
  updateHeaderAuthState();
    attachThemeToggle();
    attachNavToggle();
}

export function initRouter(): void {
  initFirebaseAuthListener(() => {
    handleRoute();
  });

  window.addEventListener('popstate', handleRoute);

  document.body.addEventListener('click', (e) => {
    const target = (e.target as HTMLElement).closest('a');
    if (target && target.getAttribute('href')?.startsWith('/')) {
      const href = target.getAttribute('href')!;
      if (!href.startsWith('//') && !href.startsWith('http') && !href.startsWith('mailto:')) {
        e.preventDefault();
        window.history.pushState({}, '', href);
        handleRoute();
        window.scrollTo(0, 0);
      }
    }
  });

  handleRoute();
}
