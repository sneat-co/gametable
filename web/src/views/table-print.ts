// Printable Table Cards Generator for GameTable.space
// Route: /v/:venueSlug/print-tables

import { getVenueBySlug, getVenueTables } from '../venue-registry.ts';
import { INITIAL_TABLES } from '../data.ts';

export function renderTablePrintView(venueSlug: string): string {
  const venue = getVenueBySlug(venueSlug);
  const venueName = venue?.name || venueSlug.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  const tables = getVenueTables(venueSlug, false) || INITIAL_TABLES;

  return `
    <div class="print-page-wrapper">
      <div class="no-print" style="padding: 1.5rem; background: var(--bg-card); border-bottom: 1px solid var(--border-active); display: flex; justify-content: space-between; align-items: center; margin-bottom: 2rem;">
        <div>
          <h2 style="font-size: 1.25rem; font-weight: 700;">Printable Table Cards: ${venueName}</h2>
          <p style="font-size: 0.85rem; color: var(--text-muted);">Formatted for high-contrast tent cards. Fits 2 tables per printed A4 sheet.</p>
        </div>
        <div style="display: flex; gap: 1rem;">
          <a href="/manage/venue/${venueSlug}" class="btn btn-secondary btn-sm">← Back to Venue Management</a>
          <button class="btn btn-primary btn-sm" onclick="window.print()">🖨️ Print Table Cards</button>
        </div>
      </div>

      <div class="print-cards-grid">
        ${tables.map(
          (table) => `
          <div class="print-table-card">
            <div class="print-card-header">
              <div class="print-venue-name">${venueName}</div>
              <div class="print-room-tag">${table.room} · ${table.dimensions}</div>
            </div>

            <div class="print-table-number">${table.name}</div>

            <!-- Scalable SVG QR Code Representation -->
            <div class="print-qr-box">
              <svg viewBox="0 0 100 100" class="qr-svg">
                <!-- QR Finder Patterns -->
                <rect x="5" y="5" width="30" height="30" fill="#000" />
                <rect x="10" y="10" width="20" height="20" fill="#fff" />
                <rect x="15" y="15" width="10" height="10" fill="#000" />

                <rect x="65" y="5" width="30" height="30" fill="#000" />
                <rect x="70" y="10" width="20" height="20" fill="#fff" />
                <rect x="75" y="15" width="10" height="10" fill="#000" />

                <rect x="5" y="65" width="30" height="30" fill="#000" />
                <rect x="10" y="70" width="20" height="20" fill="#fff" />
                <rect x="15" y="75" width="10" height="10" fill="#000" />

                <!-- Mock QR Data Matrix Dots -->
                <rect x="42" y="10" width="6" height="6" fill="#000" />
                <rect x="52" y="18" width="6" height="6" fill="#000" />
                <rect x="42" y="26" width="6" height="6" fill="#000" />
                <rect x="10" y="42" width="6" height="6" fill="#000" />
                <rect x="22" y="48" width="6" height="6" fill="#000" />
                <rect x="45" y="45" width="10" height="10" fill="#000" />
                <rect x="65" y="42" width="6" height="6" fill="#000" />
                <rect x="80" y="48" width="6" height="6" fill="#000" />
                <rect x="42" y="68" width="6" height="6" fill="#000" />
                <rect x="55" y="78" width="6" height="6" fill="#000" />
                <rect x="75" y="68" width="6" height="6" fill="#000" />
              </svg>
            </div>

            <div class="print-instructions">
              Scan to view current game session, browse store library, or call staff for rules help.
            </div>

            <div class="print-url-footer">
              gametable.space/venue/${venueSlug}/t/${table.id}
            </div>
          </div>
        `
        ).join('')}
      </div>
    </div>
  `;
}
