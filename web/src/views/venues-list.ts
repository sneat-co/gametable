// Venues Directory for GameTable.space
// Route: /venues or /venues/

import { getAllVenues } from '../venue-registry.ts';
import { renderPublicHeaderHtml, renderPublicFooterHtml } from '../components/layout.ts';

export function renderVenuesListView(): string {
  const venues = getAllVenues();

  return `
    ${renderPublicHeaderHtml()}
    <div class="venues-page-wrapper" style="padding: 3.5rem 0 5rem;">
      <div class="container">
        <!-- Directory Header -->
        <div style="text-align: center; max-width: 750px; margin: 0 auto 3rem;">
          <div class="glow-badge" style="margin-bottom: 1rem;">
            Gaming Venues Network (${venues.length} Spaces)
          </div>
          <h1 style="font-size: 2.75rem; font-weight: 900; letter-spacing: -0.02em; margin-bottom: 0.75rem;">
            Discover Gaming Spaces
          </h1>
          <p style="color: var(--text-muted); font-size: 1.1rem; line-height: 1.5; margin-bottom: 1.5rem;">
            Browse friendly local game stores, board game cafés, wargaming clubs, and tabletop communities powered by GameTable.space.
          </p>
          <a href="/register" class="btn btn-primary btn-sm" style="display: inline-flex; align-items: center; gap: 0.4rem;">
            <span>+ Register Your Venue</span>
          </a>
        </div>

        <!-- Venue Cards Grid -->
        <div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(360px, 1fr)); gap: 2rem; margin-bottom: 4rem;">
          ${venues.map((venue) => {
            const venueLink = `/venue/${venue.slug}`;
            const isFeatured = venue.featured;

            return `
              <div class="venue-dir-card" style="background: var(--bg-card); border: 1px solid ${isFeatured ? 'var(--accent-green)' : 'var(--border-active)'}; border-radius: 16px; overflow: hidden; display: flex; flex-direction: column; box-shadow: 0 10px 30px rgba(0,0,0,0.3); transition: transform 0.2s ease;">
                <div style="height: 190px; background-image: linear-gradient(180deg, rgba(9, 13, 22, 0.2) 0%, rgba(17, 23, 38, 0.95) 100%), url('${venue.imageUrl}'); background-size: cover; background-position: center; position: relative; padding: 1.25rem; display: flex; flex-direction: column; justify-content: space-between;">
                  <div style="display: flex; justify-content: space-between; align-items: flex-start;">
                    <span class="status-pill status-available" style="font-size: 0.75rem;">🟢 ${venue.tableCount} Tables Ready</span>
                    ${isFeatured ? `<span class="glow-badge" style="font-size: 0.7rem; padding: 0.25rem 0.6rem;">★ Founding Pilot</span>` : venue.isRegistered ? `<span class="glow-badge" style="font-size: 0.7rem; padding: 0.25rem 0.6rem; border-color: var(--accent-cyan); color: var(--accent-cyan);">✓ Community Registered</span>` : ''}
                  </div>
                  <div>
                    <span style="font-family: var(--font-mono); font-size: 0.75rem; color: var(--accent-cyan); text-transform: uppercase; font-weight: 700;">${venue.city} · ${venue.type}</span>
                    <h2 style="font-size: 1.5rem; font-weight: 800; color: #fff; margin-top: 0.15rem; text-shadow: 0 2px 6px rgba(0,0,0,0.8);">
                      <a href="${venueLink}" style="color: #fff; text-decoration: none; transition: color 0.2s ease;" onmouseover="this.style.color='var(--accent-green)'" onmouseout="this.style.color='#fff'">${venue.name}</a>
                    </h2>
                  </div>
                </div>

                <div style="padding: 1.5rem; display: flex; flex-direction: column; justify-content: space-between; flex: 1;">
                  <div>
                    <div style="font-size: 0.85rem; color: var(--text-dim); margin-bottom: 0.75rem; display: flex; align-items: center; gap: 0.4rem;">
                      <span>📍 ${venue.address}</span>
                    </div>

                    <p style="font-size: 0.9rem; color: var(--text-muted); line-height: 1.5; margin-bottom: 1.25rem;">
                      ${venue.description}
                    </p>

                    <div style="display: flex; gap: 1.5rem; padding: 0.85rem 0; border-top: 1px solid var(--border-subtle); border-bottom: 1px solid var(--border-subtle); margin-bottom: 1.25rem; font-size: 0.85rem; color: #cbd5e1;">
                      <div><strong>🪑 ${venue.tableCount}</strong> Tables</div>
                      <div><strong>📦 ${venue.gameCount}+</strong> Games</div>
                      <div><strong>🕒</strong> ${venue.hours}</div>
                    </div>

                    <div style="display: flex; flex-wrap: wrap; gap: 0.4rem; margin-bottom: 1.5rem;">
                      ${(venue.tags || []).map((tag) => `<span style="font-size: 0.75rem; background: rgba(30, 41, 59, 0.6); color: var(--text-muted); padding: 0.2rem 0.6rem; border-radius: 4px;">${tag}</span>`).join('')}
                    </div>
                  </div>

                  <div style="display: flex; gap: 0.75rem;">
                    <a href="${venueLink}" class="btn btn-primary btn-sm" style="flex: 1;">
                      Visit Venue Portal →
                    </a>
                    <a href="/v/${venue.slug}/t/t1" class="btn btn-secondary btn-sm">Table QR</a>
                  </div>
                </div>
              </div>
            `;
          }).join('')}
        </div>

        <!-- Add Your Venue Callout -->
        <div style="background: linear-gradient(135deg, #111726, #1e293b); border: 1px solid var(--border-active); border-radius: 16px; padding: 2.5rem; text-align: center; max-width: 800px; margin: 0 auto;">
          <div class="glow-badge" style="margin-bottom: 1rem;">Founding Venues Programme</div>
          <h3 style="font-size: 1.75rem; font-weight: 800; margin-bottom: 0.5rem;">Run a game store, board game café, or gaming club?</h3>
          <p style="color: var(--text-muted); font-size: 0.95rem; margin-bottom: 1.5rem; max-width: 600px; margin-left: auto; margin-right: auto;">
            Get your space listed with physical table layouts, game library inventory, and instant WhatsApp, Telegram, and Discord shareable game nights.
          </p>
          <a href="/register" class="btn btn-primary">Register Your Venue ($15/mo) →</a>
        </div>
      </div>
    </div>
    ${renderPublicFooterHtml()}
  `;
}
