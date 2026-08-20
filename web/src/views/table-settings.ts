// Dedicated Table Settings & Management View for GameTable.space Operators
// Route: /manage/venue/:venueSlug/table/:tableId

import { getVenueBySlug, getVenueTables, updateVenueTable, archiveVenueTable, restoreVenueTable } from '../venue-registry.ts';
import { isSneatAuthenticated, getSneatAuthUser, renderSneatLoginView, attachSneatLoginEvents } from '../auth.ts';
import { Table } from '../data.ts';
import { confirmEditWhilstUnpaid } from '../components/subscription-banner.ts';

function formatRemainingTime(untilStr: string): string {
  const diffMs = new Date(untilStr).getTime() - Date.now();
  if (diffMs <= 0) return '⚠️ Time Expired';
  const totalSecs = Math.floor(diffMs / 1000);
  const hours = Math.floor(totalSecs / 3600);
  const mins = Math.floor((totalSecs % 3600) / 60);
  const secs = totalSecs % 60;
  if (hours > 0) {
    return `⏳ ${hours}h ${mins}m ${secs}s left`;
  }
  return `⏳ ${mins}m ${secs}s left`;
}

function showToast(msg: string): void {
  let toast = document.getElementById('app-toast');
  if (!toast) {
    toast = document.createElement('div');
    toast.id = 'app-toast';
    toast.className = 'toast';
    document.body.appendChild(toast);
  }
  toast.textContent = msg;
  toast.classList.add('show');
  setTimeout(() => toast?.classList.remove('show'), 3500);
}

export function renderTableSettingsView(venueSlug: string, tableId: string): string {
  if (!isSneatAuthenticated()) {
    return renderSneatLoginView(`/manage/venue/${venueSlug}/table/${tableId}`);
  }

  const authUser = getSneatAuthUser();
  const venue = getVenueBySlug(venueSlug);

  if (!venue) {
    return `
      <div style="max-width: 600px; margin: 4rem auto; padding: 2.5rem; background: var(--bg-card); border: 1px solid var(--border-active); border-radius: 16px; text-align: center;">
        <div style="font-size: 2.5rem; margin-bottom: 1rem;">🎲</div>
        <h2 style="font-size: 1.75rem; font-weight: 800; color: #fff; margin-bottom: 0.5rem;">Venue Not Found</h2>
        <p style="color: var(--text-muted); font-size: 0.95rem; margin-bottom: 1.5rem;">The requested venue could not be found.</p>
        <a href="/manage/venue/the-gathering" class="btn btn-primary">Return to Console →</a>
      </div>
    `;
  }

  const allTables = getVenueTables(venueSlug, true);
  const table = allTables.find((t) => t.id === tableId || t.assetId === tableId || t.name.toLowerCase().replace(/\s+/g, '') === tableId.toLowerCase().replace(/\s+/g, '')) || allTables[0];

  if (!table) {
    return `
      <div style="max-width: 600px; margin: 4rem auto; padding: 2.5rem; background: var(--bg-card); border: 1px solid var(--border-active); border-radius: 16px; text-align: center;">
        <div style="font-size: 2.5rem; margin-bottom: 1rem;">🪑</div>
        <h2 style="font-size: 1.75rem; font-weight: 800; color: #fff; margin-bottom: 0.5rem;">Table Asset Not Found</h2>
        <p style="color: var(--text-muted); font-size: 0.95rem; margin-bottom: 1.5rem;">Table <code>${tableId}</code> does not exist in ${venue.name}.</p>
        <a href="/manage/venue/${venueSlug}/tables" class="btn btn-primary">← Back to Tables</a>
      </div>
    `;
  }

  return `
    <div class="sneat-ionic-app" style="background: var(--bg-dark); min-height: 100vh; display: flex; flex-direction: column;">
      <!-- Header -->
      <header class="ion-header ion-no-border" style="position: sticky; top: 0; z-index: 100; background: #090d16; border-bottom: 1px solid var(--border-active); box-shadow: 0 4px 20px rgba(0,0,0,0.4);">
        <div class="ion-toolbar" style="padding: 0.75rem 1.5rem; display: flex; justify-content: space-between; align-items: center; gap: 1rem; flex-wrap: wrap;">
          <div style="display: flex; align-items: center; gap: 1rem;">
            <a href="/manage/venue/${venue.slug}/tables" class="btn btn-secondary btn-sm" style="display: flex; align-items: center; gap: 0.4rem; font-size: 0.8rem;">
              <span>← Back to Tables</span>
            </a>
            <div style="height: 20px; width: 1px; background: var(--border-active);"></div>
            <div style="font-weight: 800; font-size: 1.1rem; color: #fff;">
              ${venue.name} <span style="color: var(--text-dim); font-weight: 400;">/</span> ${table.name}
            </div>
            ${
              table.isArchived
                ? `<span class="glow-badge" style="background: rgba(239, 68, 68, 0.15); border-color: rgba(239, 68, 68, 0.4); color: #f87171; font-size: 0.7rem;">Archived</span>`
                : `<span class="status-pill status-${table.status}">${table.status.toUpperCase().replace('_', ' ')}</span>`
            }
          </div>

          <div style="display: flex; align-items: center; gap: 0.75rem;">
            <a href="/venue/${venue.slug}/t/${table.id}" target="_blank" class="btn btn-secondary btn-sm" style="font-size: 0.8rem; display: flex; align-items: center; gap: 0.4rem;">
              <span>📱 Player QR Companion</span>
            </a>
            <div style="background: rgba(30, 41, 59, 0.6); padding: 0.35rem 0.75rem; border-radius: 9999px; border: 1px solid var(--border-subtle); font-size: 0.8rem; color: #cbd5e1; display: flex; align-items: center; gap: 0.4rem;">
              <span>👤</span>
              <span style="font-weight: 600;">${authUser?.displayName || 'Operator'}</span>
            </div>
          </div>
        </div>
      </header>

      <!-- Main Settings Content -->
      <main class="ion-content" style="flex: 1; padding: 2rem 1.5rem; width: 100%;">
        <div style="margin-bottom: 2rem;">
          <h1 style="font-size: 1.75rem; font-weight: 900; color: #fff; margin-bottom: 0.35rem;">
            ⚙️ ${table.name} Settings & Asset Management
          </h1>
          <p style="font-size: 0.9rem; color: var(--text-muted);">
            Manage physical specifications, live play sessions, QR companion stands, and lifecycle status for this space asset.
          </p>
        </div>

        <ion-grid class="ion-no-padding">
          <ion-row>
            <!-- Left Column: Asset Properties Edit Form -->
            <ion-col size="12" size-lg="7">
              <ion-card class="table-ion-card" style="padding: 1.5rem; margin-bottom: 1.5rem;">
                <ion-card-header style="padding: 0 0 1rem;">
                  <ion-card-title style="font-size: 1.2rem; color: #fff;">🪑 Physical Asset Properties</ion-card-title>
                  <ion-card-subtitle style="font-size: 0.8rem; color: var(--text-dim);">${venue.name} · Physical Table Asset</ion-card-subtitle>
                </ion-card-header>

                <form id="table-settings-form">
                  <div style="display: flex; flex-direction: column; gap: 1.1rem;">
                    <div>
                      <label style="display: block; font-size: 0.8rem; font-weight: 600; color: #cbd5e1; margin-bottom: 0.35rem;">Table Display Name *</label>
                      <input type="text" id="edit-table-name" value="${table.name}" required style="width: 100%; background: #090d16; border: 1px solid var(--border-active); color: #fff; padding: 0.65rem 0.85rem; border-radius: 8px; font-size: 0.95rem;" />
                    </div>

                    <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 1rem;">
                      <div>
                        <label style="display: block; font-size: 0.8rem; font-weight: 600; color: #cbd5e1; margin-bottom: 0.35rem;">Room / Floor Area</label>
                        <input type="text" id="edit-table-room" value="${table.room}" placeholder="e.g. Main Hall" style="width: 100%; background: #090d16; border: 1px solid var(--border-active); color: #fff; padding: 0.65rem 0.85rem; border-radius: 8px; font-size: 0.95rem;" />
                      </div>
                      <div>
                        <label style="display: block; font-size: 0.8rem; font-weight: 600; color: #cbd5e1; margin-bottom: 0.35rem;">Table Configuration Type</label>
                        <select id="edit-table-type" style="width: 100%; background: #090d16; border: 1px solid var(--border-active); color: #fff; padding: 0.65rem 0.85rem; border-radius: 8px; font-size: 0.95rem;">
                          <option value="standard_4x4" ${table.type === 'standard_4x4' ? 'selected' : ''}>Standard Board Game (4x4)</option>
                          <option value="wargame_6x4" ${table.type === 'wargame_6x4' ? 'selected' : ''}>Wargaming Terrain (6x4)</option>
                          <option value="rpg_round" ${table.type === 'rpg_round' ? 'selected' : ''}>RPG Round (5ft)</option>
                          <option value="booth_6top" ${table.type === 'booth_6top' ? 'selected' : ''}>Booth 6-Top</option>
                        </select>
                      </div>
                    </div>

                    <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 1rem;">
                      <div>
                        <label style="display: block; font-size: 0.8rem; font-weight: 600; color: #cbd5e1; margin-bottom: 0.35rem;">Dimensions</label>
                        <input type="text" id="edit-table-dims" value="${table.dimensions}" style="width: 100%; background: #090d16; border: 1px solid var(--border-active); color: #fff; padding: 0.65rem 0.85rem; border-radius: 8px; font-size: 0.95rem;" />
                      </div>
                      <div>
                        <label style="display: block; font-size: 0.8rem; font-weight: 600; color: #cbd5e1; margin-bottom: 0.35rem;">Max Seating Capacity</label>
                        <input type="number" id="edit-table-capacity" value="${table.capacity}" min="1" max="30" style="width: 100%; background: #090d16; border: 1px solid var(--border-active); color: #fff; padding: 0.65rem 0.85rem; border-radius: 8px; font-size: 0.95rem;" />
                      </div>
                    </div>

                    <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 1rem;">
                      <div>
                        <label style="display: block; font-size: 0.8rem; font-weight: 600; color: #cbd5e1; margin-bottom: 0.35rem;">Physical Condition</label>
                        <select id="edit-table-condition" style="width: 100%; background: #090d16; border: 1px solid var(--border-active); color: #fff; padding: 0.65rem 0.85rem; border-radius: 8px; font-size: 0.95rem;">
                          <option value="Mint" ${table.condition === 'Mint' ? 'selected' : ''}>Mint (Like New)</option>
                          <option value="Good" ${table.condition === 'Good' ? 'selected' : ''}>Good (Minor Wear)</option>
                          <option value="Worn" ${table.condition === 'Worn' ? 'selected' : ''}>Worn (Well Played)</option>
                        </select>
                      </div>
                      <div>
                        <label style="display: block; font-size: 0.8rem; font-weight: 600; color: #cbd5e1; margin-bottom: 0.35rem;">Table Photo URL</label>
                        <input type="url" id="edit-table-image" value="${table.imageUrl || ''}" placeholder="https://..." style="width: 100%; background: #090d16; border: 1px solid var(--border-active); color: #fff; padding: 0.65rem 0.85rem; border-radius: 8px; font-size: 0.95rem;" />
                      </div>
                    </div>

                    <div style="display: flex; justify-content: flex-end; gap: 0.75rem; margin-top: 0.5rem;">
                      <button type="submit" class="btn btn-primary" id="btn-save-table-settings" style="padding: 0.65rem 1.25rem;">
                        💾 Save Table Settings
                      </button>
                    </div>
                  </div>
                </form>
              </ion-card>
            </ion-col>

            <!-- Right Column: Operational Controls & Danger Zone -->
            <ion-col size="12" size-lg="5">
              <!-- Live Session / Operational Status -->
              <ion-card class="table-ion-card" style="padding: 1.5rem; margin-bottom: 1.5rem;">
                <ion-card-header style="padding: 0 0 1rem;">
                  <ion-card-title style="font-size: 1.2rem; color: #fff;">⏱️ Live Session State</ion-card-title>
                  <ion-card-subtitle style="font-size: 0.8rem; color: var(--text-dim);">Current occupancy and operational status</ion-card-subtitle>
                </ion-card-header>

                <div style="background: rgba(15, 23, 42, 0.4); padding: 1rem; border-radius: 8px; border: 1px solid var(--border-subtle); margin-bottom: 1.25rem;">
                  <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.5rem;">
                    <span style="font-size: 0.8rem; color: var(--text-dim); font-weight: 700; text-transform: uppercase;">Status:</span>
                    <span class="status-pill status-${table.status}">
                      ${table.status === 'in_play' ? '🟢 In Play' : table.status === 'reserved' ? '🟡 Reserved' : table.status === 'maintenance' ? '🔴 Maintenance' : '⚪ Available'}
                    </span>
                  </div>

                  ${
                    table.status === 'in_play'
                      ? `
                        <div style="font-weight: 700; color: #fff; margin-bottom: 0.25rem;">🎲 ${table.currentGame || 'Board Game'}</div>
                        <div style="font-size: 0.8rem; color: var(--accent-cyan); margin-bottom: 0.5rem;">👥 ${table.playersSeated || table.capacity} players seated</div>
                        ${
                          table.sessionUntil
                            ? `<div class="session-timer-pill" data-until="${table.sessionUntil}" style="font-family: var(--font-mono); font-size: 0.85rem; font-weight: 700; color: var(--accent-green); background: rgba(16, 185, 129, 0.1); padding: 0.35rem 0.6rem; border-radius: 6px; border: 1px solid rgba(16, 185, 129, 0.3); text-align: center; margin-bottom: 0.75rem;">
                                 ${formatRemainingTime(table.sessionUntil)}
                               </div>`
                            : ''
                        }
                        <div style="display: flex; gap: 0.5rem;">
                          <button class="btn btn-secondary btn-sm" id="btn-settings-extend" style="flex: 1; color: var(--accent-cyan);">⏱️ +30 Mins</button>
                          <button class="btn btn-secondary btn-sm" id="btn-settings-free" style="flex: 1; color: #f87171;">⏹️ Free Table</button>
                        </div>
                      `
                      : table.status === 'reserved'
                      ? `
                        <div style="font-weight: 700; color: #fff; margin-bottom: 0.25rem;">📅 ${table.reservedFor || 'Reserved Group'}</div>
                        <div style="font-size: 0.8rem; color: var(--accent-amber); margin-bottom: 0.75rem;">
                          🕒 ${table.reservedDate || 'Today'} ${table.reservedTime ? `at ${table.reservedTime}` : ''} · 👥 ${table.playersSeated || table.capacity}p
                        </div>
                        <div style="display: flex; gap: 0.5rem;">
                          <button class="btn btn-primary btn-sm" id="btn-settings-checkin" style="flex: 1;">✅ Check In</button>
                          <button class="btn btn-secondary btn-sm" id="btn-settings-free" style="flex: 1; color: #f87171;">❌ Cancel</button>
                        </div>
                      `
                      : `
                        <div style="color: var(--text-dim); font-size: 0.85rem; margin-bottom: 0.75rem;">
                          🟢 Table is currently available for walk-in players or reservations.
                        </div>
                        <div style="display: flex; gap: 0.5rem;">
                          <button class="btn btn-primary btn-sm" id="btn-settings-quick-occupy" style="flex: 1;">👥 Fast Occupy</button>
                          <button class="btn btn-secondary btn-sm" id="btn-settings-maintenance" style="font-size: 0.75rem;">🔧 Maintenance</button>
                        </div>
                      `
                  }
                </div>

                <div style="display: flex; flex-direction: column; gap: 0.5rem;">
                  <a href="/venue/${venue.slug}/t/${table.id}" target="_blank" class="btn btn-secondary btn-sm" style="text-align: center; justify-content: center;">
                    📱 View Live QR Table Stand
                  </a>
                  <a href="/venue/${venue.slug}/print-tables" class="btn btn-secondary btn-sm" style="text-align: center; justify-content: center;">
                    🖨️ Print QR Table Stands Sheet
                  </a>
                </div>
              </ion-card>

              <!-- Danger Zone / Table Archival -->
              <ion-card class="table-ion-card" style="padding: 1.5rem; border-color: rgba(239, 68, 68, 0.3); background: rgba(239, 68, 68, 0.03);">
                <ion-card-header style="padding: 0 0 0.75rem;">
                  <ion-card-title style="font-size: 1.1rem; color: #f87171;">⚠️ Danger Zone & Lifecycle</ion-card-title>
                  <ion-card-subtitle style="font-size: 0.8rem; color: var(--text-dim);">Archive or restore this physical table asset</ion-card-subtitle>
                </ion-card-header>

                <p style="font-size: 0.85rem; color: var(--text-muted); margin-bottom: 1rem; line-height: 1.4;">
                  ${
                    table.isArchived
                      ? 'This table is currently archived. Restoring it will make it visible again on the active floorplan, public catalog, and booking lists.'
                      : 'Archiving hides this table from active floorplan and player booking lists. All history is retained and the table can be restored at any time.'
                  }
                </p>

                ${
                  table.isArchived
                    ? `
                      <button id="btn-restore-table-asset" class="btn btn-secondary" style="width: 100%; color: var(--accent-green); border-color: rgba(16, 185, 129, 0.4); justify-content: center; font-weight: 700;">
                        ♻️ Restore Table Asset to Active Floorplan
                      </button>
                    `
                    : `
                      <button id="btn-archive-table-asset" class="btn btn-secondary" style="width: 100%; color: #f87171; border-color: rgba(239, 68, 68, 0.4); justify-content: center; font-weight: 700;">
                        📦 Archive Table Asset
                      </button>
                    `
                }
              </ion-card>
            </ion-col>
          </ion-row>
        </ion-grid>
      </main>
    </div>
  `;
}

export function attachTableSettingsEvents(venueSlug: string, tableId: string): void {
  if (!isSneatAuthenticated()) {
    attachSneatLoginEvents(() => {
      const appRoot = document.getElementById('app-root');
      if (appRoot) {
        appRoot.innerHTML = renderTableSettingsView(venueSlug, tableId);
        attachTableSettingsEvents(venueSlug, tableId);
      }
    });
    return;
  }

  // Real-time countdown timer ticker
  const tick = () => {
    document.querySelectorAll<HTMLElement>('.session-timer-pill[data-until]').forEach((el) => {
      const until = el.getAttribute('data-until');
      if (until) {
        el.textContent = formatRemainingTime(until);
      }
    });
  };
  const timerInterval = setInterval(tick, 1000);
  window.addEventListener('popstate', () => clearInterval(timerInterval), { once: true });

  // Save Settings Form
  const form = document.getElementById('table-settings-form');
  form?.addEventListener('submit', (e) => {
    e.preventDefault();
    const name = (document.getElementById('edit-table-name') as HTMLInputElement)?.value.trim();
    const room = (document.getElementById('edit-table-room') as HTMLInputElement)?.value.trim();
    const type = (document.getElementById('edit-table-type') as HTMLSelectElement)?.value as Table['type'];
    const dimensions = (document.getElementById('edit-table-dims') as HTMLInputElement)?.value.trim();
    const capacity = parseInt((document.getElementById('edit-table-capacity') as HTMLInputElement)?.value || '4', 10);
    const condition = (document.getElementById('edit-table-condition') as HTMLSelectElement)?.value as Table['condition'];
    const imageUrl = (document.getElementById('edit-table-image') as HTMLInputElement)?.value.trim();

    if (!name) {
      alert('Table name is required');
      return;
    }

    if (!confirmEditWhilstUnpaid(venueForBilling(venueSlug), `Save changes to "${name}"`)) return;

    updateVenueTable(venueSlug, tableId, {
      name,
      room,
      type,
      dimensions,
      capacity,
      condition,
      imageUrl: imageUrl || undefined,
    });

    showToast(`✅ Saved settings for ${name}`);
    const appRoot = document.getElementById('app-root');
    if (appRoot) {
      appRoot.innerHTML = renderTableSettingsView(venueSlug, tableId);
      attachTableSettingsEvents(venueSlug, tableId);
    }
  });

  // Archive Table Action
  document.getElementById('btn-archive-table-asset')?.addEventListener('click', () => {
    if (confirm(`Are you sure you want to archive this table? It can be restored anytime from the Tables tab.`)) {
      archiveVenueTable(venueSlug, tableId);
      showToast('📦 Table asset archived');
      window.history.pushState({}, '', `/manage/venue/${venueSlug}/tables`);
      const event = new PopStateEvent('popstate');
      window.dispatchEvent(event);
    }
  });

  // Restore Table Action
  document.getElementById('btn-restore-table-asset')?.addEventListener('click', () => {
    restoreVenueTable(venueSlug, tableId);
    showToast('♻️ Table asset restored to active floorplan');
    const appRoot = document.getElementById('app-root');
    if (appRoot) {
      appRoot.innerHTML = renderTableSettingsView(venueSlug, tableId);
      attachTableSettingsEvents(venueSlug, tableId);
    }
  });

  // Free Table
  document.getElementById('btn-settings-free')?.addEventListener('click', () => {
    updateVenueTable(venueSlug, tableId, {
      status: 'available',
      currentGame: undefined,
      sessionStartedAt: undefined,
      sessionUntil: undefined,
      playersSeated: undefined,
      reservedFor: undefined,
      reservedDate: undefined,
      reservedTime: undefined,
    });
    showToast('Table marked available');
    const appRoot = document.getElementById('app-root');
    if (appRoot) {
      appRoot.innerHTML = renderTableSettingsView(venueSlug, tableId);
      attachTableSettingsEvents(venueSlug, tableId);
    }
  });

  // Extend Table Session (+30m)
  document.getElementById('btn-settings-extend')?.addEventListener('click', () => {
    const allTables = getVenueTables(venueSlug, true);
    const table = allTables.find((t) => t.id === tableId || t.assetId === tableId);
    if (!table) return;
    const currentEnd = table.sessionUntil ? new Date(table.sessionUntil).getTime() : Date.now();
    const newEnd = new Date(currentEnd + 30 * 60000).toISOString();
    updateVenueTable(venueSlug, tableId, { sessionUntil: newEnd });
    showToast('⏱️ Session extended by 30 minutes');
    const appRoot = document.getElementById('app-root');
    if (appRoot) {
      appRoot.innerHTML = renderTableSettingsView(venueSlug, tableId);
      attachTableSettingsEvents(venueSlug, tableId);
    }
  });

  // Quick Check In
  document.getElementById('btn-settings-checkin')?.addEventListener('click', () => {
    updateVenueTable(venueSlug, tableId, {
      status: 'in_play',
      currentGame: 'Reserved Group Session',
      sessionStartedAt: new Date().toISOString(),
      sessionUntil: new Date(Date.now() + 2 * 3600000).toISOString(),
    });
    showToast('✅ Checked in session');
    const appRoot = document.getElementById('app-root');
    if (appRoot) {
      appRoot.innerHTML = renderTableSettingsView(venueSlug, tableId);
      attachTableSettingsEvents(venueSlug, tableId);
    }
  });

  // Quick Occupy
  document.getElementById('btn-settings-quick-occupy')?.addEventListener('click', () => {
    updateVenueTable(venueSlug, tableId, {
      status: 'in_play',
      currentGame: 'Walk-in Board Game',
      playersSeated: 4,
      sessionStartedAt: new Date().toISOString(),
      sessionUntil: new Date(Date.now() + 2 * 3600000).toISOString(),
    });
    showToast('👥 Table occupied');
    const appRoot = document.getElementById('app-root');
    if (appRoot) {
      appRoot.innerHTML = renderTableSettingsView(venueSlug, tableId);
      attachTableSettingsEvents(venueSlug, tableId);
    }
  });

  // Maintenance Toggle
  document.getElementById('btn-settings-maintenance')?.addEventListener('click', () => {
    updateVenueTable(venueSlug, tableId, { status: 'maintenance' });
    showToast('🔧 Table marked for maintenance');
    const appRoot = document.getElementById('app-root');
    if (appRoot) {
      appRoot.innerHTML = renderTableSettingsView(venueSlug, tableId);
      attachTableSettingsEvents(venueSlug, tableId);
    }
  });
}

/** Billing facts for the venue being edited, for the unpaid-edit warning. */
function venueForBilling(venueSlug: string) {
  const record = getVenueBySlug(venueSlug);
  return { slug: venueSlug, plan: record?.plan, subscription: record?.subscription };
}
