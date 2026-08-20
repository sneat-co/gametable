// Game Profile Settings & Add Game View for GameTable Operator Console

import { getVenueBySlug, getVenueBySpaceId, getVenueGames, addVenueGame, updateVenueGame } from '../venue-registry.ts';
import { GameItem } from '../data.ts';
import { getSneatAuthUser } from '../auth.ts';
import { confirmEditWhilstUnpaid } from '../components/subscription-banner.ts';

export function renderGameSettingsView(venueSlug: string, gameId?: string): string {
  const venue = getVenueBySlug(venueSlug) || getVenueBySpaceId(venueSlug);
  if (!venue) {
    return `
      <div style="padding: 3rem; text-align: center; color: #fff;">
        <h2>Venue not found</h2>
        <a href="/manage" class="btn btn-primary" style="margin-top: 1rem;">Back to Console</a>
      </div>
    `;
  }

  const isEditing = Boolean(gameId && gameId !== 'new');
  const games = getVenueGames(venueSlug);
  const game: GameItem = isEditing
    ? games.find((g) => g.id === gameId) || {
        id: '',
        title: '',
        category: 'Board Game',
        shelf: 'A1',
        copies: 1,
        availableCopies: 1,
        minPlayers: 1,
        maxPlayers: 4,
        playTimeMinutes: 45,
        complexity: 'Medium / Strategy',
        condition: 'Mint',
        description: '',
        imageUrl: 'https://images.unsplash.com/photo-1610890716171-6b1bb98ffd09?auto=format&fit=crop&w=600&q=80',
      }
    : {
        id: '',
        title: '',
        category: 'Board Game',
        shelf: 'A1',
        copies: 1,
        availableCopies: 1,
        minPlayers: 1,
        maxPlayers: 4,
        playTimeMinutes: 45,
        complexity: 'Medium / Strategy',
        condition: 'Mint',
        description: '',
        imageUrl: 'https://images.unsplash.com/photo-1610890716171-6b1bb98ffd09?auto=format&fit=crop&w=600&q=80',
      };

  const authUser = getSneatAuthUser();

  return `
    <div style="min-height: 100vh; background: #07090e; display: flex; flex-direction: column; color: var(--text-main);">
      <!-- Top Navigation Bar -->
      <header style="background: var(--bg-card); border-bottom: 1px solid var(--border-subtle); position: sticky; top: 0; z-index: 100;">
        <div style="padding: 0.85rem 1.5rem; display: flex; justify-content: space-between; align-items: center; gap: 1rem; flex-wrap: wrap;">
          <div style="display: flex; align-items: center; gap: 1rem;">
            <a href="/manage/venue/${venue.slug}/library" class="btn btn-secondary btn-sm" style="display: flex; align-items: center; gap: 0.4rem; font-size: 0.8rem;">
              <span>← Back to Library</span>
            </a>
            <div style="display: flex; align-items: center; gap: 0.5rem;">
              <span style="font-weight: 800; font-size: 1.15rem; color: #fff;">${venue.name}</span>
              <span style="color: var(--text-dim);">/</span>
              <span style="color: var(--accent-cyan); font-weight: 700;">${isEditing ? game.title : 'New Game Profile'}</span>
            </div>
          </div>

          <div style="display: flex; align-items: center; gap: 0.75rem;">
            <a href="/venue/${venue.slug}" target="_blank" class="btn btn-secondary btn-sm" style="font-size: 0.8rem;">
              🌐 Public Portal
            </a>
            <div style="background: rgba(30, 41, 59, 0.6); padding: 0.35rem 0.75rem; border-radius: 9999px; border: 1px solid var(--border-subtle); font-size: 0.8rem; color: #cbd5e1;">
              <span>👤 ${authUser?.displayName || 'Operator'}</span>
            </div>
          </div>
        </div>
      </header>

      <!-- Main Content (100% Wide) -->
      <main class="ion-content" style="flex: 1; padding: 2rem 1.5rem; width: 100%;">
        <div style="margin-bottom: 2rem;">
          <h1 style="font-size: 1.75rem; font-weight: 900; color: #fff; margin-bottom: 0.35rem;">
            ${isEditing ? `🎲 Edit Game: ${game.title}` : '➕ Add New Board Game Profile'}
          </h1>
          <p style="font-size: 0.9rem; color: var(--text-muted);">
            ${isEditing ? `Update shelf location, play details, and stock copies for ${venue.name}.` : `Catalog a new game in ${venue.name}'s library catalog with shelf location and player counts.`}
          </p>
        </div>

        <ion-grid class="ion-no-padding">
          <ion-row>
            <!-- Left Column: Game Profile Details Form -->
            <ion-col size="12" size-lg="8">
              <ion-card class="table-ion-card" style="padding: 1.5rem; margin-bottom: 1.5rem;">
                <ion-card-header style="padding: 0 0 1rem;">
                  <ion-card-title style="font-size: 1.2rem; color: #fff;">📦 Game Profile & Stock Information</ion-card-title>
                  <ion-card-subtitle style="font-size: 0.8rem; color: var(--text-dim);">${venue.name} · Asset Catalog</ion-card-subtitle>
                </ion-card-header>

                <form id="game-profile-form">
                  <div style="display: flex; flex-direction: column; gap: 1.2rem;">
                    <div>
                      <label style="display: block; font-size: 0.85rem; font-weight: 600; color: #cbd5e1; margin-bottom: 0.35rem;">Game Title *</label>
                      <input type="text" id="game-title-input" value="${game.title}" placeholder="e.g. Dune: Imperium, Wingspan, Catan" required style="width: 100%; background: #090d16; border: 1px solid var(--border-active); color: #fff; padding: 0.65rem 0.85rem; border-radius: 8px; font-size: 0.95rem;" />
                    </div>

                    <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 1rem;">
                      <div>
                        <label style="display: block; font-size: 0.85rem; font-weight: 600; color: #cbd5e1; margin-bottom: 0.35rem;">Category / System *</label>
                        <select id="game-category-select" style="width: 100%; background: #090d16; border: 1px solid var(--border-subtle); color: #fff; padding: 0.65rem 0.85rem; border-radius: 8px; font-size: 0.9rem;">
                          <option value="Board Game" ${game.category === 'Board Game' ? 'selected' : ''}>Board Game</option>
                          <option value="Strategy" ${game.category === 'Strategy' ? 'selected' : ''}>Strategy / Heavy Board Game</option>
                          <option value="Card Game" ${game.category === 'Card Game' ? 'selected' : ''}>Card Game / TCG</option>
                          <option value="Miniatures / Wargaming" ${game.category === 'Miniatures / Wargaming' ? 'selected' : ''}>Miniatures / Wargaming</option>
                          <option value="Party / Casual" ${game.category === 'Party / Casual' ? 'selected' : ''}>Party / Casual Game</option>
                          <option value="TTRPG" ${game.category === 'TTRPG' ? 'selected' : ''}>Roleplaying (TTRPG)</option>
                        </select>
                      </div>

                      <div>
                        <label style="display: block; font-size: 0.85rem; font-weight: 600; color: #cbd5e1; margin-bottom: 0.35rem;">Shelf / Location *</label>
                        <input type="text" id="game-shelf-input" value="${game.shelf}" placeholder="e.g. Shelf A1, Featured Bay" required style="width: 100%; background: #090d16; border: 1px solid var(--border-subtle); color: #fff; padding: 0.65rem 0.85rem; border-radius: 8px; font-size: 0.9rem;" />
                      </div>
                    </div>

                    <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(130px, 1fr)); gap: 1rem;">
                      <div>
                        <label style="display: block; font-size: 0.85rem; font-weight: 600; color: #cbd5e1; margin-bottom: 0.35rem;">Total Copies</label>
                        <input type="number" id="game-copies-input" min="1" max="50" value="${game.copies}" style="width: 100%; background: #090d16; border: 1px solid var(--border-subtle); color: #fff; padding: 0.65rem 0.85rem; border-radius: 8px; font-size: 0.9rem;" />
                      </div>

                      <div>
                        <label style="display: block; font-size: 0.85rem; font-weight: 600; color: #cbd5e1; margin-bottom: 0.35rem;">Available Now</label>
                        <input type="number" id="game-avail-copies-input" min="0" max="50" value="${game.availableCopies}" style="width: 100%; background: #090d16; border: 1px solid var(--border-subtle); color: #fff; padding: 0.65rem 0.85rem; border-radius: 8px; font-size: 0.9rem;" />
                      </div>

                      <div>
                        <label style="display: block; font-size: 0.85rem; font-weight: 600; color: #cbd5e1; margin-bottom: 0.35rem;">Condition</label>
                        <select id="game-condition-select" style="width: 100%; background: #090d16; border: 1px solid var(--border-subtle); color: #fff; padding: 0.65rem 0.85rem; border-radius: 8px; font-size: 0.9rem;">
                          <option value="Mint" ${game.condition === 'Mint' ? 'selected' : ''}>Mint / Like New</option>
                          <option value="Good" ${game.condition === 'Good' ? 'selected' : ''}>Good Condition</option>
                          <option value="Worn" ${game.condition === 'Worn' ? 'selected' : ''}>Worn / Play Copy</option>
                        </select>
                      </div>
                    </div>

                    <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(130px, 1fr)); gap: 1rem;">
                      <div>
                        <label style="display: block; font-size: 0.85rem; font-weight: 600; color: #cbd5e1; margin-bottom: 0.35rem;">Min Players</label>
                        <input type="number" id="game-min-players-input" min="1" max="30" value="${game.minPlayers}" style="width: 100%; background: #090d16; border: 1px solid var(--border-subtle); color: #fff; padding: 0.65rem 0.85rem; border-radius: 8px; font-size: 0.9rem;" />
                      </div>

                      <div>
                        <label style="display: block; font-size: 0.85rem; font-weight: 600; color: #cbd5e1; margin-bottom: 0.35rem;">Max Players</label>
                        <input type="number" id="game-max-players-input" min="1" max="30" value="${game.maxPlayers}" style="width: 100%; background: #090d16; border: 1px solid var(--border-subtle); color: #fff; padding: 0.65rem 0.85rem; border-radius: 8px; font-size: 0.9rem;" />
                      </div>

                      <div>
                        <label style="display: block; font-size: 0.85rem; font-weight: 600; color: #cbd5e1; margin-bottom: 0.35rem;">Play Time (Mins)</label>
                        <input type="number" id="game-playtime-input" min="5" max="600" step="5" value="${game.playTimeMinutes}" style="width: 100%; background: #090d16; border: 1px solid var(--border-subtle); color: #fff; padding: 0.65rem 0.85rem; border-radius: 8px; font-size: 0.9rem;" />
                      </div>

                      <div>
                        <label style="display: block; font-size: 0.85rem; font-weight: 600; color: #cbd5e1; margin-bottom: 0.35rem;">Complexity</label>
                        <select id="game-complexity-select" style="width: 100%; background: #090d16; border: 1px solid var(--border-subtle); color: #fff; padding: 0.65rem 0.85rem; border-radius: 8px; font-size: 0.9rem;">
                          <option value="Light / Party" ${game.complexity === 'Light / Party' ? 'selected' : ''}>Light / Party</option>
                          <option value="Medium / Strategy" ${game.complexity === 'Medium / Strategy' ? 'selected' : ''}>Medium / Strategy</option>
                          <option value="Heavy / Expert" ${game.complexity === 'Heavy / Expert' ? 'selected' : ''}>Heavy / Expert</option>
                        </select>
                      </div>
                    </div>

                    <div>
                      <label style="display: block; font-size: 0.85rem; font-weight: 600; color: #cbd5e1; margin-bottom: 0.35rem;">Cover Image URL</label>
                      <input type="url" id="game-image-input" value="${game.imageUrl || ''}" placeholder="https://..." style="width: 100%; background: #090d16; border: 1px solid var(--border-subtle); color: #fff; padding: 0.65rem 0.85rem; border-radius: 8px; font-size: 0.9rem;" />
                    </div>

                    <div>
                      <label style="display: block; font-size: 0.85rem; font-weight: 600; color: #cbd5e1; margin-bottom: 0.35rem;">Game Overview / Short Description</label>
                      <textarea id="game-desc-input" rows="3" placeholder="Brief summary of gameplay, theme, and appeal..." style="width: 100%; background: #090d16; border: 1px solid var(--border-subtle); color: #fff; padding: 0.65rem 0.85rem; border-radius: 8px; font-size: 0.9rem; resize: vertical;">${game.description || ''}</textarea>
                    </div>

                    <div id="game-save-feedback" style="display: none; padding: 0.75rem 1rem; border-radius: 8px; font-size: 0.85rem;"></div>

                    <div style="display: flex; gap: 1rem; justify-content: flex-end; align-items: center; margin-top: 0.5rem;">
                      <a href="/manage/venue/${venue.slug}/library" class="btn btn-secondary">Cancel</a>
                      <button type="submit" id="btn-save-game-profile" class="btn btn-primary">
                        💾 ${isEditing ? 'Save Game Profile' : 'Add Game to Library'}
                      </button>
                    </div>
                  </div>
                </form>
              </ion-card>
            </ion-col>

            <!-- Right Column: Live Card Preview -->
            <ion-col size="12" size-lg="4">
              <ion-card class="table-ion-card" style="padding: 1.5rem;">
                <ion-card-header style="padding: 0 0 0.75rem;">
                  <ion-card-title style="font-size: 1.1rem; color: #fff;">👀 Card Live Preview</ion-card-title>
                  <ion-card-subtitle style="font-size: 0.8rem; color: var(--text-dim);">How players see it in the library catalog</ion-card-subtitle>
                </ion-card-header>

                <div style="background: rgba(15, 23, 42, 0.5); border: 1px solid var(--border-subtle); border-radius: 12px; padding: 1.25rem;">
                  <div style="display: flex; gap: 1rem; align-items: flex-start;">
                    <img id="preview-game-img" src="${game.imageUrl || 'https://images.unsplash.com/photo-1610890716171-6b1bb98ffd09?auto=format&fit=crop&w=600&q=80'}" alt="${game.title}" style="width: 68px; height: 68px; object-fit: cover; border-radius: 8px; border: 1px solid var(--border-subtle);" onerror="this.src='https://images.unsplash.com/photo-1610890716171-6b1bb98ffd09?auto=format&fit=crop&w=600&q=80'" />
                    <div style="flex: 1; min-width: 0;">
                      <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 0.3rem;">
                        <h3 id="preview-game-title" style="font-size: 1.05rem; font-weight: 700; margin: 0; color: #fff; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">
                          ${game.title || 'Untitled Game'}
                        </h3>
                        <span id="preview-game-stock" class="status-pill status-available" style="font-size: 0.7rem; white-space: nowrap;">
                          ${game.availableCopies}/${game.copies} Ready
                        </span>
                      </div>
                      <div id="preview-game-shelf" style="font-size: 0.75rem; color: var(--accent-cyan); margin: 0.2rem 0;">📍 Shelf: ${game.shelf || 'A1'} · ✨ ${game.condition}</div>
                      <div id="preview-game-meta" style="font-size: 0.8rem; color: var(--text-dim);">👥 ${game.minPlayers}–${game.maxPlayers}p · ⏱️ ${game.playTimeMinutes}m · 🧠 ${game.complexity}</div>
                    </div>
                  </div>
                </div>
              </ion-card>
            </ion-col>
          </ion-row>
        </ion-grid>
      </main>
    </div>
  `;
}

export function attachGameSettingsEvents(venueSlug: string, gameId?: string): void {
  const form = document.getElementById('game-profile-form') as HTMLFormElement | null;
  const feedbackEl = document.getElementById('game-save-feedback');

  const titleInput = document.getElementById('game-title-input') as HTMLInputElement | null;
  const categorySelect = document.getElementById('game-category-select') as HTMLSelectElement | null;
  const shelfInput = document.getElementById('game-shelf-input') as HTMLInputElement | null;
  const copiesInput = document.getElementById('game-copies-input') as HTMLInputElement | null;
  const availCopiesInput = document.getElementById('game-avail-copies-input') as HTMLInputElement | null;
  const conditionSelect = document.getElementById('game-condition-select') as HTMLSelectElement | null;
  const minPlayersInput = document.getElementById('game-min-players-input') as HTMLInputElement | null;
  const maxPlayersInput = document.getElementById('game-max-players-input') as HTMLInputElement | null;
  const playTimeInput = document.getElementById('game-playtime-input') as HTMLInputElement | null;
  const complexitySelect = document.getElementById('game-complexity-select') as HTMLSelectElement | null;
  const imageInput = document.getElementById('game-image-input') as HTMLInputElement | null;
  const descInput = document.getElementById('game-desc-input') as HTMLTextAreaElement | null;

  // Live preview updates
  const updatePreview = () => {
    const previewTitle = document.getElementById('preview-game-title');
    const previewStock = document.getElementById('preview-game-stock');
    const previewShelf = document.getElementById('preview-game-shelf');
    const previewMeta = document.getElementById('preview-game-meta');
    const previewImg = document.getElementById('preview-game-img') as HTMLImageElement | null;

    if (previewTitle) previewTitle.textContent = titleInput?.value?.trim() || 'Untitled Game';
    if (previewStock) {
      const avail = availCopiesInput?.value || '1';
      const total = copiesInput?.value || '1';
      previewStock.textContent = `${avail}/${total} Ready`;
    }
    if (previewShelf) previewShelf.textContent = `📍 Shelf: ${shelfInput?.value?.trim() || 'A1'} · ✨ ${conditionSelect?.value || 'Mint'}`;
    if (previewMeta) {
      const minP = minPlayersInput?.value || '1';
      const maxP = maxPlayersInput?.value || '4';
      const time = playTimeInput?.value || '45';
      const comp = complexitySelect?.value || 'Medium / Strategy';
      previewMeta.textContent = `👥 ${minP}–${maxP}p · ⏱️ ${time}m · 🧠 ${comp}`;
    }
    if (previewImg && imageInput?.value?.trim()) {
      previewImg.src = imageInput.value.trim();
    }
  };

  titleInput?.addEventListener('input', updatePreview);
  shelfInput?.addEventListener('input', updatePreview);
  copiesInput?.addEventListener('input', updatePreview);
  availCopiesInput?.addEventListener('input', updatePreview);
  minPlayersInput?.addEventListener('input', updatePreview);
  maxPlayersInput?.addEventListener('input', updatePreview);
  playTimeInput?.addEventListener('input', updatePreview);
  complexitySelect?.addEventListener('change', updatePreview);
  conditionSelect?.addEventListener('change', updatePreview);
  imageInput?.addEventListener('input', updatePreview);

  form?.addEventListener('submit', (e) => {
    e.preventDefault();
    const title = titleInput?.value?.trim();
    if (!title) return;

    const gameData: Omit<GameItem, 'id'> = {
      title,
      category: categorySelect?.value || 'Board Game',
      shelf: shelfInput?.value?.trim() || 'A1',
      copies: Number(copiesInput?.value) || 1,
      availableCopies: Number(availCopiesInput?.value) || 1,
      condition: (conditionSelect?.value as GameItem['condition']) || 'Mint',
      minPlayers: Number(minPlayersInput?.value) || 1,
      maxPlayers: Number(maxPlayersInput?.value) || 4,
      playTimeMinutes: Number(playTimeInput?.value) || 45,
      complexity: (complexitySelect?.value as GameItem['complexity']) || 'Medium / Strategy',
      imageUrl: imageInput?.value?.trim() || 'https://images.unsplash.com/photo-1610890716171-6b1bb98ffd09?auto=format&fit=crop&w=600&q=80',
      description: descInput?.value?.trim() || '',
    };

    const isNew = !gameId || gameId === 'new';
    if (!confirmEditWhilstUnpaid(venueForBilling(venueSlug), `${isNew ? 'Add' : 'Save'} "${gameData.title}" in your game library`)) return;

    if (isNew) {
      addVenueGame(venueSlug, gameData);
    } else {
      updateVenueGame(venueSlug, gameId, gameData);
    }

    if (feedbackEl) {
      feedbackEl.style.display = 'block';
      feedbackEl.style.background = 'rgba(16, 185, 129, 0.15)';
      feedbackEl.style.border = '1px solid var(--accent-green)';
      feedbackEl.style.color = 'var(--accent-green)';
      feedbackEl.textContent = '✅ Game profile successfully saved!';
    }

    setTimeout(() => {
      window.location.href = `/manage/venue/${venueSlug}/library`;
    }, 400);
  });
}

/** Billing facts for the venue being edited, for the unpaid-edit warning. */
function venueForBilling(venueSlug: string) {
  const record = getVenueBySlug(venueSlug);
  return { slug: venueSlug, plan: record?.plan, subscription: record?.subscription };
}
