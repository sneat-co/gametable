// Shared Public Layout Components for GameTable.space
// Rendered only on marketing and public directory pages.

import { getSneatAuthUser, renderHeaderAuthButtonHtml } from '../auth.ts';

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
        <div id="header-auth-container" style="display: flex; align-items: center;">
          ${renderHeaderAuthButtonHtml(user)}
        </div>
      </div>
    </header>
  `;
}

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
