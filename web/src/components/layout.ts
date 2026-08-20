// Shared Public Layout Components for GameTable.space
// Rendered only on marketing and public directory pages.

import { getSneatAuthUser, renderHeaderAuthButtonHtml } from '../auth.ts';
import { currentPath, resolveTheme, toggleTheme } from '../theme.ts';

export function renderPublicHeaderHtml(): string {
  const user = getSneatAuthUser();
  return `
    <header class="no-print" id="main-site-header">
      <div class="container nav-bar">
        <a href="/" class="logo-link">
          <div class="logo-icon">🎲</div>
          <span>GameTable<span style="color: var(--accent-green);">.space</span></span>
        </a>
        <ul class="nav-links">
          <li><a href="/#pricing">Pricing</a></li>
          <li><a href="/venues">Venues</a></li>
        </ul>
        <div class="nav-actions">
          ${renderThemeToggleHtml()}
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
        <div style="display: flex; align-items: center; gap: 0.75rem;">
          <div class="logo-icon" style="width: 28px; height: 28px; font-size: 0.9rem;">🎲</div>
          <span style="font-weight: 700; color: var(--text-main);">GameTable.space</span>
          <span style="color: var(--text-dim);">· Part of the <a href="https://sneat.co" target="_blank" style="color: var(--text-muted); text-decoration: none;">Sneat</a> Ecosystem</span>
        </div>
        <div style="display: flex; gap: 1.5rem; font-size: 0.8rem; align-items: center; flex-wrap: wrap;">
          <a href="https://competios.com" target="_blank" rel="noopener" style="color: var(--text-muted); text-decoration: none;">🏆 Competios.com</a>
          <a href="https://togethered.com" target="_blank" rel="noopener" style="color: var(--text-muted); text-decoration: none;">👥 ToGethered.com</a>
          <span style="color: var(--text-dim);">|</span>
          <span>Validated on SpecScore</span>
          <span>Repository: sneat-co/gametable</span>
          <span>© 2026 Sneat</span>
        </div>
      </div>
    </footer>
  `;
}
