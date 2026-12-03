import { productionTitle, shiftSpan, taskInputInstant } from "@/lib/os/production";

/** a shift as it goes onto someone's own calendar */
export type CalendarShift = {
  /** "Say Sukii x Lumen Studio: Live + Labs", the name the production's link carries */
  title: string;
  /** instants, in utc */
  start: string;
  end: string;
  /** the address, or the place when there's no address */
  location: string;
  /** the hours and where, and the production's link */
  details: string;
  /** the shift's own id, so a feed that changes keeps each shift as one event */
  id?: string;
};

/** a shift, its production, and where it is, as a calendar event */
export function calendarShift(input: {
  projectName: string;
  shift: { id?: string; day: string; starts: string; ends: string; location: string };
  address?: string | null;
  url?: string | null;
}): CalendarShift | null {
  const { shift } = input;
  const start = taskInputInstant(`${shift.day}T${shift.starts}`);
  // a shift ending before it starts runs past midnight, into the next day
  const endDay =
    shift.ends > shift.starts
      ? shift.day
      : new Date(Date.parse(`${shift.day}T12:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
  const end = taskInputInstant(`${endDay}T${shift.ends}`);
  if (!start || !end) return null;
  const place = shift.location.trim();
  return {
    title: productionTitle(input.projectName),
    start,
    end,
    location: input.address?.trim() || place,
    details: [
      `${shiftSpan(shift.starts, shift.ends)}${place ? ` @ ${place}` : ""}`,
      input.url ?? "",
    ]
      .filter(Boolean)
      .join("\n"),
    ...(shift.id ? { id: shift.id } : {}),
  };
}

/** "20261206T190000Z", as calendars write a moment */
function stamp(iso: string) {
  return iso.replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}

/** one shift added to google calendar, a link at a time (google takes one event per link) */
export function googleCalendarLink(event: CalendarShift) {
  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: event.title,
    dates: `${stamp(event.start)}/${stamp(event.end)}`,
    location: event.location,
    details: event.details,
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

function icsText(value: string) {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/\n/g, "\\n")
    .replace(/([,;])/g, "\\$1");
}

/**
 * shifts as one calendar file. with a name, it's a calendar someone subscribes to: google adds it
 * as its own calendar and looks again on its own, so shifts added or changed later show up there
 */
export function icsFile(events: CalendarShift[], now = new Date(), name?: string) {
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Say Sukii//Studio//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    ...(name
      ? [
          `X-WR-CALNAME:${icsText(name)}`,
          // the studio's soft pink, as apple calendar first shows it; google picks its own
          "X-APPLE-CALENDAR-COLOR:#F3B0CD",
          "X-WR-TIMEZONE:America/New_York",
          "REFRESH-INTERVAL;VALUE=DURATION:PT1H",
          "X-PUBLISHED-TTL:PT1H",
        ]
      : []),
    ...events.flatMap((event) => [
      "BEGIN:VEVENT",
      // the same shift, added twice, stays one event
      `UID:${event.id ?? `${stamp(event.start)}-${event.title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`}@saysukii.com`,
      `DTSTAMP:${stamp(now.toISOString())}`,
      `DTSTART:${stamp(event.start)}`,
      `DTEND:${stamp(event.end)}`,
      `SUMMARY:${icsText(event.title)}`,
      `LOCATION:${icsText(event.location)}`,
      `DESCRIPTION:${icsText(event.details)}`,
      "END:VEVENT",
    ]),
    "END:VCALENDAR",
  ];
  return `${lines.join("\r\n")}\r\n`;
}

/** shifts carried in a link, so a page or a file can be made from them with nothing looked up */
export function packShifts(events: CalendarShift[]) {
  const json = JSON.stringify(
    events.map((event) => [event.title, event.start, event.end, event.location, event.details]),
  );
  const bytes = new TextEncoder().encode(json);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** shifts back out of a link; anything that doesn't read as shifts is left out */
export function unpackShifts(packed: string | null | undefined): CalendarShift[] {
  if (!packed || packed.length > 20_000) return [];
  try {
    const binary = atob(packed.replace(/-/g, "+").replace(/_/g, "/"));
    const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
    const rows = JSON.parse(new TextDecoder().decode(bytes)) as unknown;
    if (!Array.isArray(rows)) return [];
    return rows.slice(0, 60).flatMap((row) => {
      if (!Array.isArray(row) || row.length !== 5) return [];
      const [title, start, end, location, details] = row.map((part) =>
        typeof part === "string" ? part.slice(0, 500) : "",
      ) as [string, string, string, string, string];
      if (!title || Number.isNaN(Date.parse(start)) || Number.isNaN(Date.parse(end))) return [];
      return [{ title, start, end, location, details }];
    });
  } catch {
    return [];
  }
}

/**
 * google calendar's own "add this calendar" page, for someone's calendar feed: one tap adds every
 * shift, and google keeps it up to date from then on
 */
export function googleSubscribeLink(feedUrl: string) {
  const webcal = feedUrl.replace(/^https?:\/\//, "webcal://");
  return `https://calendar.google.com/calendar/r?cid=${encodeURIComponent(webcal)}`;
}

/**
 * whether this is an iphone, ipad, or mac, whose own calendar app takes a calendar link directly.
 * an ipad says it's a mac, and only a touch screen tells them apart, which doesn't matter here.
 */
export function onAppleDevice(userAgent: string) {
  return /iPhone|iPad|iPod|Macintosh/i.test(userAgent);
}

/**
 * where "add to calendar" goes for someone's calendar feed, on this device: on an apple device, its
 * own calendar app, which asks once and then keeps the shifts up to date; anywhere else, google
 * calendar's page for adding it, on the web
 */
export function calendarAddLink(feedUrl: string, userAgent: string) {
  return onAppleDevice(userAgent)
    ? { href: feedUrl.replace(/^https?:\/\//, "webcal://"), app: "apple" as const }
    : { href: googleSubscribeLink(feedUrl), app: "google" as const };
}

/** the page that adds these shifts to any calendar */
export function addToCalendarLink(origin: string, events: CalendarShift[]) {
  return `${origin.replace(/\/$/, "")}/add-to-calendar?s=${packShifts(events)}`;
}

/** the calendar file itself, for apple calendar and outlook */
export function icsLink(origin: string, events: CalendarShift[]) {
  return `${origin.replace(/\/$/, "")}/api/calendar/shifts?s=${packShifts(events)}`;
}
