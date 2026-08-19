// ToGethered public night link — GameTable does NOT build a second RSVP
// mechanism (founder decision, spec/plans/the-gathering-pilot.md task-6).
// ToGethered owns the RSVP engine; this module only knows how to construct
// the same public URL ToGethered's own Telegram bot hands out.
//
// Mirrors the exact semantics of the canonical Go implementation at
// sneat-bots/extensions/togethered/cmds4togd/public_night_link.go:
//   publicNightURL(spotID, date)      -> https://togethered.app/nights/{spotID}/{date}
//   publicNightDates(now, spot)       -> today/tomorrow derived in the venue's
//                                        IANA timezone, falling back to UTC
//                                        when the spot has no usable timezone.
//
// IMPORTANT: there is currently no HTTP API to provision a ToGethered "spot" —
// `facade4togd.CreateSpot` is only ever invoked from the Telegram bot layer
// (sneat-co/togethered backend/bot4togd/service.go). GameTable's web app
// cannot mint a real spotID on its own; see venue-registry.ts for how the
// operator console surfaces that gap instead of fabricating one.

/** Formats a Date as YYYY-MM-DD, matching Go's time.DateOnly layout. */
function formatDateOnly(d: Date): string {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

/**
 * Builds the channel-neutral public night URL for a given ToGethered spot and
 * date. Telegram, WhatsApp, Discord, and a plain browser all resolve the same
 * journey at this URL.
 */
export function publicNightURL(spotID: string, date: Date): string {
  return `https://togethered.app/nights/${encodeURIComponent(spotID)}/${formatDateOnly(date)}`;
}

/**
 * Returns the wall-clock "today" for a given instant in an IANA timezone.
 * Falls back to UTC if the timezone is missing or unrecognised by the
 * runtime's Intl implementation — matching the Go fallback for legacy spots
 * without a usable timezone.
 */
export function nowInVenueTimezone(now: Date, ianaTimezone?: string): Date {
  const zone = ianaTimezone && ianaTimezone.trim() ? ianaTimezone.trim() : 'UTC';
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: zone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(now);
    const get = (type: string) => parts.find((p) => p.type === type)?.value || '01';
    return new Date(Number(get('year')), Number(get('month')) - 1, Number(get('day')));
  } catch {
    // Unknown/invalid IANA name — behave like the Go fallback to UTC. The
    // returned Date is a local-getter-safe calendar-date container (see
    // formatDateOnly), so build it from the UTC calendar fields via the
    // local constructor, matching the try-branch's convention.
    return new Date(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  }
}

/** Derives today/tomorrow (venue-local, midnight) for the share-link choices. */
export function publicNightDates(now: Date, ianaTimezone?: string): { today: Date; tomorrow: Date } {
  const today = nowInVenueTimezone(now, ianaTimezone);
  const tomorrow = new Date(today);
  tomorrow.setDate(tomorrow.getDate() + 1);
  return { today, tomorrow };
}

export interface NightLinkChoice {
  label: string;
  date: Date;
  url: string;
}

/**
 * Builds the "share today" / "share tomorrow" link choices for a spot,
 * mirroring cmds4togd.publicNightChoiceButtons.
 */
export function publicNightChoices(spotID: string, now: Date, ianaTimezone?: string): NightLinkChoice[] {
  const { today, tomorrow } = publicNightDates(now, ianaTimezone);
  const fmt = (d: Date) => d.toLocaleDateString('en-IE', { weekday: 'short', day: 'numeric', month: 'short' });
  return [
    { label: `Share today · ${fmt(today)}`, date: today, url: publicNightURL(spotID, today) },
    { label: `Share tomorrow · ${fmt(tomorrow)}`, date: tomorrow, url: publicNightURL(spotID, tomorrow) },
  ];
}
