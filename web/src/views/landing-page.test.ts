import { describe, it, expect } from 'vitest';
import { renderLandingPageView } from './landing-page.ts';

const html = renderLandingPageView();

/** Just the demo's floor-plan tab — the panel that sits under the venue name. */
function floorplanView(): string {
  const start = html.indexOf('id="view-floorplan"');
  const end = html.indexOf('id="view-games"');
  expect(start).toBeGreaterThan(-1);
  expect(end).toBeGreaterThan(start);
  return html.slice(start, end);
}

describe('the capability switches', () => {
  it('renders one switch per capability', () => {
    expect((html.match(/class="module-toggle-item/g) ?? []).length).toBe(4);
  });

  it('makes the row itself the switch, so it is reachable by keyboard', () => {
    const rows = html.match(/<div class="module-toggle-item[^>]*>/g) ?? [];
    expect(rows).toHaveLength(4);
    for (const row of rows) {
      expect(row).toContain('role="switch"');
      expect(row).toContain('aria-checked=');
      expect(row).toContain('tabindex="0"');
      expect(row).toContain('aria-labelledby=');
    }
  });

  it('leaves the pill decorative rather than claiming a second switch role', () => {
    const pills = html.match(/<div class="toggle-switch[^>]*>/g) ?? [];
    expect(pills).toHaveLength(4);
    for (const pill of pills) {
      expect(pill).toContain('aria-hidden="true"');
      expect(pill).not.toContain('role="switch"');
    }
  });

  it('does not depend on a knob element the markup has to remember to include', () => {
    // The switch shipped as a plain green pill because the CSS expected a
    // .toggle-knob child that the markup never rendered. The knob is drawn by
    // the stylesheet now, so no markup can omit it.
    expect(html).not.toContain('toggle-knob');
  });

  it('labels each switch with the heading it belongs to', () => {
    for (const id of ['mod-tables-and-rooms', 'mod-game-library', 'mod-nights-and-rsvp', 'mod-tournaments']) {
      expect(html, id).toContain(`aria-labelledby="${id}"`);
      expect(html, id).toContain(`id="${id}"`);
    }
  });
});

describe('what the landing page claims', () => {
  it('labels the demo venue as a demo rather than as live', () => {
    expect(html).toContain('demo-tag');
    expect(html).not.toMatch(/LIVE AT THE GATHERING/i);
  });

  it('does not present the sample floor as a named venue’s live occupancy', () => {
    // The demo frame names a real Limerick business and gives its street
    // address. A heading of "The floor right now" over a per-table occupancy
    // count, right under that name, is a claim about that shop's actual floor —
    // and it was never true: the tables come from data.ts and their statuses
    // change when a visitor clicks around this page in their own browser.
    expect(html).not.toMatch(/the floor right now/i);
    expect(floorplanView()).not.toMatch(/tables active/i);
  });

  it('says the floor view is an example, in the same words the live update uses', () => {
    // The click handler rewrites #occupancy-stat. If the two wordings drift,
    // the first interaction on the page puts the live-floor claim back.
    expect(floorplanView()).toMatch(/tables busy in this example/);
    expect(floorplanView()).toMatch(/not a live view of any venue/i);
  });

  it('marks the staff-screen mock as an example too', () => {
    // Same sample numbers, in a panel that illustrates the operator console
    // rather than any venue. It is framed by "Behind the counter", but the tag
    // is what makes that unmissable next to a status pill.
    expect(html).toMatch(/<h4>Tonight <span class="demo-tag">Example<\/span><\/h4>/);
  });

  it('keeps the framework we built it in out of the customer-facing copy', () => {
    expect(html).not.toContain('Ionic');
  });

  it('carries no stock photography or other remote assets', () => {
    expect(html).not.toContain('unsplash');
  });
});
