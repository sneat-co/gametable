import { describe, it, expect } from 'vitest';
import { icon, iconLabel, allIconNames, type IconName } from './icons.ts';

describe('icon set', () => {
  it('draws every declared name without throwing', () => {
    for (const name of allIconNames()) {
      expect(icon(name), name).toContain('<svg');
    }
  });

  it('fails loudly on an unknown name instead of rendering nothing', () => {
    expect(() => icon('not-an-icon' as IconName)).toThrow(/unknown icon name/);
  });

  it('inherits colour so icons theme with their container', () => {
    expect(icon('pin')).toContain('stroke="currentColor"');
    expect(icon('whatsapp')).toContain('fill="currentColor"');
  });

  it('scales with text by default', () => {
    expect(icon('trophy')).toContain('width="1em"');
  });

  it('accepts an explicit pixel size', () => {
    expect(icon('trophy', { size: 20 })).toContain('width="20"');
  });

  it('hides decorative icons from screen readers', () => {
    const svg = icon('calendar');
    expect(svg).toContain('aria-hidden="true"');
    expect(svg).not.toContain('role="img"');
  });

  it('labels an icon when it carries meaning of its own', () => {
    const svg = icon('trophy', { title: 'Tournament' });
    expect(svg).toContain('role="img"');
    expect(svg).toContain('aria-label="Tournament"');
    expect(svg).not.toContain('aria-hidden');
  });

  it('escapes a title so it cannot break out of the attribute', () => {
    expect(icon('pin', { title: 'a "b" <c>' })).toContain('aria-label="a &quot;b&quot; &lt;c&gt;"');
  });

  it('owns the gap between icon and label instead of leaving it to a space', () => {
    const html = iconLabel('pin', '13 Thomas St');
    expect(html).toContain('gt-icon-label');
    expect(html).toContain('<span>13 Thomas St</span>');
    // The old "📍13 Thomas St" bug: glyph welded to the text with no gap.
    expect(html).not.toMatch(/<\/svg>[^<\s]/);
  });

  it('covers every emoji the public pages used as an icon', () => {
    const names = allIconNames();
    for (const required of [
      'pin', 'players', 'trophy', 'table', 'dice', 'game-box', 'calendar',
      'clock', 'phone', 'mail', 'printer', 'clipboard', 'settings', 'tag',
      'card', 'timer', 'building', 'room', 'bolt', 'megaphone',
      'sparkle', 'alert', 'link', 'external', 'search', 'check', 'star',
      'mobile', 'globe', 'qr', 'coffee', 'swords', 'tcg', 'player', 'shield',
      'whatsapp', 'telegram', 'discord', 'arrow-right', 'arrow-left',
    ] as IconName[]) {
      expect(names, `missing icon: ${required}`).toContain(required);
    }
  });
});
