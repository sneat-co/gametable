// Public venue directory for GameTable.space.
// Route: /venues

import { getAllVenues, type VenueRecord } from '../venue-registry.ts';
import { renderPublicHeaderHtml, renderPublicFooterHtml } from '../components/layout.ts';
import { icon, iconLabel } from '../components/icons.ts';
import { venueFloorplanBanner, type VenueArchetype } from '../components/illustrations.ts';
import { DEMO_PREVIEW_SLUGS } from './venue-portal.ts';

/** How many venues the founder will personally set up. Stated publicly. */
const PERSONAL_SETUP_PLACES = 25;

/**
 * Which room this venue draws as. Read off the venue's own type and tags
 * rather than stored separately, so a new venue picks up the right one
 * without another field to keep in sync.
 */
function archetypeFor(venue: VenueRecord): VenueArchetype {
  const haystack = `${venue.type} ${(venue.tags || []).join(' ')}`.toLowerCase();
  if (/wargam|miniature|40k|sigmar|legion/.test(haystack)) return 'wargaming';
  if (/tcg|card|magic|pok[eé]mon|lorcana|yu-gi-oh/.test(haystack)) return 'tcg';
  if (/rpg|d&d|dungeon|pathfinder/.test(haystack)) return 'rpg';
  return 'cafe';
}

export function renderVenuesListView(): string {
  const venues = getAllVenues();

  return `
    ${renderPublicHeaderHtml()}
    <div class="venues-page">
      <div class="container">
        <header class="venues-header">
          <div class="glow-badge">${venues.length} spaces</div>
          <h1>Find a table near you</h1>
          <p>
            Friendly local game stores, board game cafés, wargaming clubs, and tabletop communities
            running on GameTable.space. Open any one to see what's on this week and what's free tonight.
          </p>
          <a href="/register" class="btn btn-primary">${icon('building')}<span>List your venue</span></a>
        </header>

        <div class="venue-dir-grid">
          ${venues.map((venue) => renderVenueCard(venue)).join('')}
        </div>

        <aside class="venues-cta">
          <div class="glow-badge">Early access</div>
          <h2>Run a game store, café, or club?</h2>
          <p>
            I'll set up your first game night with you — personally, for the next ${PERSONAL_SETUP_PLACES} venues.
            Your table layout, your game library, and a link you can paste straight into the group chat.
          </p>
          <div class="venues-cta-actions">
            <a href="/register" class="btn btn-primary">${icon('arrow-right')}<span>Set up my venue — $15/month</span></a>
            <a href="mailto:alex@sneat.co?subject=GameTable%20setup" class="btn btn-secondary">${icon('mail')}<span>Ask me first</span></a>
          </div>
        </aside>
      </div>
    </div>
    ${renderPublicFooterHtml()}
  `;
}

function renderVenueCard(venue: VenueRecord): string {
  const venueLink = `/venue/${venue.slug}`;
  const isDemoPreview = DEMO_PREVIEW_SLUGS.has(venue.slug);

  const badge = isDemoPreview
    ? `<span class="venue-badge-tag is-demo">${icon('search')}<span>Preview</span></span>`
    : venue.isRegistered
    ? `<span class="venue-badge-tag is-registered">${icon('check')}<span>Registered</span></span>`
    : '';

  return `
    <article class="venue-dir-card${venue.featured ? ' is-featured' : ''}">
      <a class="venue-dir-figure" href="${venueLink}" aria-label="${venue.name}">
        ${venueFloorplanBanner(venue.slug, archetypeFor(venue))}
        <div class="venue-dir-figure-top">
          <span class="status-pill status-available">${venue.tableCount} tables</span>
          ${badge}
        </div>
      </a>

      <div class="venue-dir-body">
        <div class="venue-dir-eyebrow">${venue.city} · ${venue.type}</div>
        <h2 class="venue-dir-name"><a href="${venueLink}">${venue.name}</a></h2>
        <div class="venue-dir-address">${iconLabel('pin', venue.address)}</div>
        <p class="venue-dir-desc">${venue.description}</p>

        <div class="venue-dir-stats">
          ${iconLabel('table', `<strong>${venue.tableCount}</strong> tables`)}
          ${iconLabel('game-box', `<strong>${venue.gameCount}+</strong> games`)}
          ${iconLabel('clock', venue.hours.replace(/^Open\s+/i, ''))}
        </div>

        ${
          (venue.tags || []).length
            ? `<div class="venue-dir-tags">${venue.tags
                .map((tag) => `<span class="venue-tag">${tag}</span>`)
                .join('')}</div>`
            : ''
        }

        <div class="venue-dir-actions">
          <a href="${venueLink}" class="btn btn-primary btn-sm">${icon('arrow-right')}<span>What's on</span></a>
          <a href="/venue/${venue.slug}/t/t1" class="btn btn-secondary btn-sm">${icon('qr')}<span>Table QR</span></a>
        </div>
      </div>
    </article>
  `;
}
