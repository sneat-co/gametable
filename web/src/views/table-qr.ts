// Dedicated Table QR View for GameTable.space
// Route: /v/:venueSlug/t/:tableId

import { getVenueBySlug, getVenueTables } from '../venue-registry.ts';
import { INITIAL_GAMES, INITIAL_EVENTS } from '../data.ts';

export function renderTableQRView(venueSlug: string, tableId: string): string {
  const venue = getVenueBySlug(venueSlug);

  if (!venue) {
    return `
      <div class="venue-not-found-container" style="max-width: 600px; margin: 4rem auto; padding: 2.5rem; background: var(--bg-card); border: 1px solid var(--border-active); border-radius: 16px; text-align: center;">
        <div style="font-size: 2.5rem; margin-bottom: 1rem;">🎲</div>
        <h2 style="font-size: 1.75rem; font-weight: 800; color: #fff; margin-bottom: 0.5rem;">Venue Space Not Found</h2>
        <p style="color: var(--text-muted); font-size: 0.95rem; margin-bottom: 1.5rem;">
          The venue <code>gametable.space/venue/${venueSlug}</code> has not been registered yet.
        </p>
        <a href="/register?slug=${encodeURIComponent(venueSlug)}" class="btn btn-primary">Register This Venue Space →</a>
      </div>
    `;
  }

  const tables = getVenueTables(venue.slug, false);
  const table = tables.find(
    (t) => t.id === tableId || t.name.toLowerCase().replace(/\s+/g, '') === tableId.toLowerCase().replace(/\s+/g, '')
  ) || tables[0] || {
    id: tableId,
    name: `Table ${tableId.toUpperCase()}`,
    type: 'standard_4x4',
    dimensions: '4ft x 4ft',
    capacity: 4,
    room: 'Main Hall',
    status: 'available',
    condition: 'Mint',
    imageUrl: 'https://images.unsplash.com/photo-1610890716171-6b1bb98ffd09?auto=format&fit=crop&w=600&q=80',
  };

  const games = venue.games || INITIAL_GAMES;
  const happenings = venue.happenings || INITIAL_EVENTS;

  return `
    <div class="table-qr-container">
      <div class="qr-header-card" style="background-image: linear-gradient(180deg, rgba(9, 13, 22, 0.6) 0%, rgba(17, 23, 38, 0.95) 100%), url('${table.imageUrl}'); background-size: cover; background-position: center;">
        <div class="qr-badge">📍 Tabletop Companion</div>
        <h1 class="qr-table-title">${table.name}</h1>
        <p class="qr-venue-meta"><strong>${venue.name}</strong> · ${table.room} (${table.dimensions})</p>
        <div style="margin-top: 0.75rem;">
          <span class="status-pill status-${table.status}">
            ${table.status.replace('_', ' ').toUpperCase()}
          </span>
          <span style="font-size: 0.8rem; color: #fff; margin-left: 0.5rem; background: rgba(0,0,0,0.5); padding: 0.2rem 0.6rem; border-radius: 9999px;">
            Seats ${table.capacity} players · Cond: ${table.condition}
          </span>
        </div>
      </div>

      <!-- Current Table Activity -->
      <div class="qr-section-card">
        <h3 style="font-size: 1.05rem; font-weight: 700; margin-bottom: 0.5rem;">🎮 Playing on this Table</h3>
        ${
          table.status === 'in_play'
            ? `<div style="background: var(--bg-surface); padding: 1rem; border-radius: 8px; border-left: 4px solid var(--accent-cyan);">
                <div style="font-weight: 700; font-size: 1rem; color: var(--text-main);">${table.currentGame}</div>
                <div style="font-size: 0.8rem; color: var(--text-dim); margin-top: 0.25rem;">Active session · ${table.playersSeated || table.capacity} players seated</div>
              </div>`
            : table.status === 'reserved'
            ? `<div style="background: var(--bg-surface); padding: 1rem; border-radius: 8px; border-left: 4px solid var(--accent-amber);">
                <div style="font-weight: 700; font-size: 1rem; color: var(--text-main);">${table.reservedFor}</div>
                <div style="font-size: 0.8rem; color: var(--text-dim); margin-top: 0.25rem;">Reserved for scheduled session</div>
              </div>`
            : `<div style="background: var(--bg-surface); padding: 1rem; border-radius: 8px; border-left: 4px solid var(--accent-green);">
                <div style="font-weight: 700; font-size: 1rem; color: var(--accent-green);">Open Table</div>
                <div style="font-size: 0.8rem; color: var(--text-dim); margin-top: 0.25rem;">Ready for your game! Browse the library below.</div>
              </div>`
        }
      </div>

      <!-- Table Quick Actions -->
      <div class="qr-action-grid">
        <button class="btn btn-primary" id="qr-help-btn" style="width: 100%;">
          🙋 Ask Staff for Rules Help
        </button>
        ${venue.discordUrl ? `<a href="${venue.discordUrl}" target="_blank" rel="noopener" class="btn btn-secondary" id="qr-discord-btn" style="width: 100%; text-align: center; text-decoration: none;">
          💬 Join Venue Discord
        </a>` : ''}
      </div>

      <!-- Browse Available Games for this Table -->
      <div class="qr-section-card">
        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 1rem;">
          <h3 style="font-size: 1.05rem; font-weight: 700;">📦 Recommended for this Table</h3>
          <span style="font-size: 0.75rem; color: var(--text-dim);">${games.length} Games in Store</span>
        </div>
        <div style="display: flex; flex-direction: column; gap: 0.75rem;">
          ${games.slice(0, 4)
            .map(
              (g) => `
            <div style="background: var(--bg-surface); padding: 0.85rem; border-radius: 8px; display: flex; justify-content: space-between; align-items: center; gap: 1rem;">
              <div style="display: flex; gap: 0.75rem; align-items: center;">
                <img src="${g.imageUrl}" alt="${g.title}" style="width: 44px; height: 44px; object-fit: cover; border-radius: 6px;" />
                <div>
                  <div style="font-weight: 700; font-size: 0.95rem;">${g.title}</div>
                  <div style="font-size: 0.75rem; color: var(--text-dim);">👥 ${g.minPlayers}–${g.maxPlayers}p · ⏱️ ${g.playTimeMinutes}m · 📍 Shelf ${g.shelf}</div>
                </div>
              </div>
              <span class="status-pill ${g.availableCopies > 0 ? 'status-available' : 'status-in_play'}">
                ${g.availableCopies > 0 ? 'Available' : 'In Use'}
              </span>
            </div>
          `
            )
            .join('')}
        </div>
      </div>

      <!-- Upcoming Events at this Venue -->
      <div class="qr-section-card">
        <h3 style="font-size: 1.05rem; font-weight: 700; margin-bottom: 0.75rem;">📅 Upcoming Game Nights</h3>
        <div style="display: flex; flex-direction: column; gap: 0.75rem;">
          ${happenings.slice(0, 2)
            .map(
              (ev) => `
            <div style="background: var(--bg-surface); padding: 0.85rem; border-radius: 8px; display: flex; gap: 1rem; align-items: center;">
              <img src="${ev.imageUrl}" alt="${ev.title}" style="width: 48px; height: 48px; object-fit: cover; border-radius: 6px;" />
              <div>
                <div style="font-weight: 700; font-size: 0.9rem; color: var(--accent-green);">${ev.dayOfWeek} · ${ev.time}</div>
                <div style="font-weight: 600; font-size: 0.95rem; margin-top: 0.1rem;">${ev.title}</div>
                <div style="font-size: 0.8rem; color: var(--text-dim); margin-top: 0.15rem;">${ev.currentRsvpCount}/${ev.maxSeats} Confirmed · ${ev.entryFee}</div>
              </div>
            </div>
          `
            )
            .join('')}
        </div>
      </div>

      <div style="text-align: center; margin-top: 2rem; padding-bottom: 2rem;">
        <a href="/venue/${venue.slug}" class="btn btn-secondary btn-sm">← Back to ${venue.name} Portal</a>
      </div>
    </div>
  `;
}
