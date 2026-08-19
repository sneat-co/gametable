import { describe, it, expect } from 'vitest';
import { publicNightURL, nowInVenueTimezone, publicNightDates, publicNightChoices } from './togethered-link.ts';

describe('togethered-link (mirrors sneat-bots cmds4togd/public_night_link.go)', () => {
  it('builds the exact channel-neutral public night URL contract', () => {
    const url = publicNightURL('spot-gathering-limerick', new Date(2026, 7, 24)); // 24 Aug 2026
    expect(url).toBe('https://togethered.app/nights/spot-gathering-limerick/2026-08-24');
  });

  it('URL-escapes the spotID', () => {
    const url = publicNightURL('spot with space', new Date(2026, 0, 1));
    expect(url).toBe('https://togethered.app/nights/spot%20with%20space/2026-01-01');
  });

  it('derives "today" in the venue IANA timezone rather than the caller local time', () => {
    // 2026-08-24T23:30:00Z is already 2026-08-25 00:30 in Europe/Dublin during BST (UTC+1)
    const utcLateNight = new Date(Date.UTC(2026, 7, 24, 23, 30, 0));
    const dublinToday = nowInVenueTimezone(utcLateNight, 'Europe/Dublin');
    expect(dublinToday.getFullYear()).toBe(2026);
    expect(dublinToday.getMonth()).toBe(7); // August
    expect(dublinToday.getDate()).toBe(25);
  });

  it('falls back to UTC for a legacy spot with no usable timezone, matching the Go fallback', () => {
    const now = new Date(Date.UTC(2026, 7, 24, 23, 30, 0));
    const noTzToday = nowInVenueTimezone(now, undefined);
    // nowInVenueTimezone returns a local-getter-safe calendar-date container
    // (see formatDateOnly) — read it back with local getters, not UTC ones.
    expect(noTzToday.getFullYear()).toBe(2026);
    expect(noTzToday.getMonth()).toBe(7);
    expect(noTzToday.getDate()).toBe(24);
  });

  it('falls back to UTC for an unrecognised IANA name instead of throwing', () => {
    const now = new Date(Date.UTC(2026, 7, 24, 12, 0, 0));
    expect(() => nowInVenueTimezone(now, 'Not/ARealZone')).not.toThrow();
  });

  it('derives today/tomorrow one calendar day apart', () => {
    const { today, tomorrow } = publicNightDates(new Date(2026, 7, 24, 10, 0, 0), 'Europe/Dublin');
    const diffDays = (tomorrow.getTime() - today.getTime()) / (1000 * 60 * 60 * 24);
    expect(diffDays).toBe(1);
  });

  it('builds today/tomorrow share choices with working URLs', () => {
    const choices = publicNightChoices('spot-gathering-limerick', new Date(2026, 7, 24, 10, 0, 0), 'Europe/Dublin');
    expect(choices).toHaveLength(2);
    expect(choices[0].url).toContain('/nights/spot-gathering-limerick/');
    expect(choices[1].url).not.toBe(choices[0].url);
  });
});
