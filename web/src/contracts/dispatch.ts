// Dispatch Contract Utilities for GameTable
// Generates channel-ready links and cards for WhatsApp, Discord, and Google Calendar.

export interface EventSharePayload {
  venueName: string;
  eventTitle: string;
  dayAndTime: string;
  location: string;
  eventUrl: string;
  confirmedCount: number;
  maxSeats: number;
}

export function formatWhatsAppShareText(payload: EventSharePayload): string {
  return `🎲 *${payload.eventTitle}* at *${payload.venueName}*\n` +
    `📅 ${payload.dayAndTime}\n` +
    `📍 ${payload.location}\n` +
    `👥 ${payload.confirmedCount}/${payload.maxSeats} Players Confirmed\n\n` +
    `👉 RSVP & Check Tables: ${payload.eventUrl}`;
}

export function formatDiscordShareMarkdown(payload: EventSharePayload): string {
  return `**🎲 ${payload.eventTitle}**\n` +
    `Hosted at **${payload.venueName}** (${payload.location})\n` +
    `⏰ **When:** ${payload.dayAndTime}\n` +
    `👥 **Seats:** ${payload.confirmedCount}/${payload.maxSeats} Confirmed\n` +
    `🔗 **RSVP & Game Menu:** <${payload.eventUrl}>`;
}

export function generateGoogleCalendarUrl(
  title: string,
  details: string,
  location: string,
  startDateISO: string,
  endDateISO: string
): string {
  const formatTime = (iso: string) => iso.replace(/[-:]/g, '').split('.')[0] + 'Z';
  const start = formatTime(startDateISO);
  const end = formatTime(endDateISO);

  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: title,
    details: details,
    location: location,
    dates: `${start}/${end}`,
  });

  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}
