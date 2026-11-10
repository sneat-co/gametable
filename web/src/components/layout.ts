// Shared Public Layout Components for GameTable.space
// Rendered only on marketing and public directory pages.

import { getSneatAuthUser, renderHeaderAuthButtonHtml } from '../auth.ts';
import { currentPath, resolveTheme, toggleTheme } from '../theme.ts';
import { icon } from './icons.ts';

export function renderPublicHeaderHtml(): string {
  const user = getSneatAuthUser();
  return `
    <header class="no-print" id="main-site-header">
      <div class="container nav-bar">
        <a href="/" class="logo-link">
          <div class="logo-icon">${icon('dice', { size: 20 })}</div>
          <span>GameTable<span class="logo-tld">.space</span></span>
        </a>
        <ul class="nav-links" id="main-nav-links">
          <li><a href="/venues">Venues</a></li>
          <li><a href="/pricing">Pricing</a></li>
          <li><a href="/#demo">Demo</a></li>
        </ul>
        <div class="nav-actions">
          ${renderThemeToggleHtml()}
          <button id="nav-toggle-btn" type="button" class="nav-toggle" aria-label="Menu" aria-expanded="false" aria-controls="main-nav-links">
            ${icon('chevron-down', { size: 18 })}
          </button>
          <div id="header-auth-container" style="display: flex; align-items: center;">
            ${renderHeaderAuthButtonHtml(user)}
          </div>
        </div>
      </div>
    </header>
  `;
}

/** Lets a visitor override the surface's default theme. */
export function renderThemeToggleHtml(): string {
  const isDark = resolveTheme(currentPath()) === 'dark';
  const label = isDark ? 'Switch to light theme' : 'Switch to dark theme';
  return `
    <button
      id="theme-toggle-btn"
      type="button"
      class="theme-toggle"
      aria-label="${label}"
      title="${label}"
    >${isDark ? SUN_ICON : MOON_ICON}</button>
  `;
}

/** Wire the phone nav disclosure. Safe to call on every render. */
export function attachNavToggle(): void {
  if (typeof document === 'undefined') return;
  const btn = document.getElementById('nav-toggle-btn');
  const links = document.getElementById('main-nav-links');
  if (!btn || !links) return;
  btn.addEventListener('click', () => {
    const open = links.classList.toggle('is-open');
    btn.setAttribute('aria-expanded', String(open));
  });
  // Following a link should close the menu behind it.
  links.addEventListener('click', (e) => {
    if ((e.target as HTMLElement).closest('a')) {
      links.classList.remove('is-open');
      btn.setAttribute('aria-expanded', 'false');
    }
  });
}

/** Wire the toggle. Safe to call on every render; re-binds the current button. */
export function attachThemeToggle(): void {
  if (typeof document === 'undefined') return;
  const btn = document.getElementById('theme-toggle-btn');
  if (!btn) return;
  btn.addEventListener('click', () => {
    const next = toggleTheme(currentPath());
    const label = next === 'dark' ? 'Switch to light theme' : 'Switch to dark theme';
    btn.innerHTML = next === 'dark' ? SUN_ICON : MOON_ICON;
    btn.setAttribute('aria-label', label);
    btn.setAttribute('title', label);
  });
}

const SUN_ICON = `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4.25"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.2 5.2l1.4 1.4M17.4 17.4l1.4 1.4M18.8 5.2l-1.4 1.4M6.6 17.4l-1.4 1.4"/></svg>`;

const MOON_ICON = `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20.5 14.6A8.7 8.7 0 0 1 9.4 3.5a8.7 8.7 0 1 0 11.1 11.1Z"/></svg>`;

export function renderPublicFooterHtml(): string {
  return `
    <footer class="no-print" id="main-site-footer">
      <div class="container footer-grid">
        <div class="footer-brand">
          <div class="logo-icon logo-icon-sm">${icon('dice', { size: 15 })}</div>
          <div>
            <span class="footer-name">GameTable.space</span>
            <span class="footer-tag">Part of the Sneat platform</span>
          </div>
        </div>
        <nav class="footer-links" aria-label="Related products">
          <a href="/venues">Venues</a>
          <a href="/pricing">Pricing</a>
          <a href="/about/tech-stack/" data-document>Tech stack</a>
          <a href="mailto:alex@sneat.co">alex@sneat.co</a>
          <a href="https://competios.com" target="_blank" rel="noopener">Competios.com${icon('external')}</a>
          <a href="https://togethered.app" target="_blank" rel="noopener">ToGethered.app${icon('external')}</a>
        </nav>
        <span class="footer-copy">&copy; 2026 Sneat Co.</span>
      </div>
    </footer>
  `;
}
