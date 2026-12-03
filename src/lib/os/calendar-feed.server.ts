import { createHmac, timingSafeEqual } from "node:crypto";

import { shiftAddress } from "@/lib/os/production";
import { calendarShift, icsFile } from "@/lib/shift-calendar";

import type { supabaseAdmin } from "@/integrations/supabase/client.server";

type Db = typeof supabaseAdmin;

/**
 * Each person's own calendar of their shifts, at a private link: their id and a signature only the
 * studio can make, so the link can't be guessed or changed to someone else's. Google Calendar adds it
 * as a calendar of its own and looks at it again every so often, so shifts added, moved, or taken off
 * later show up there without them doing anything.
 */
function secret() {
  const key = process.env["CALENDAR_FEED_SECRET"] ?? process.env["SUPABASE_SERVICE_ROLE_KEY"];
  if (!key) throw new Error("no secret to sign calendar links with");
  return key;
}

function sign(profileId: string) {
  return createHmac("sha256", secret())
    .update(`calendar-feed:${profileId}`)
    .digest("base64url")
    .slice(0, 32);
}

/** the private part of someone's calendar link */
export function feedKey(profileId: string) {
  return `${profileId}.${sign(profileId)}`;
}

/** whose calendar a link is, or null when it isn't one the studio made */
export function feedOwner(key: string) {
  const [profileId, signature] = key.replace(/\.ics$/, "").split(".");
  if (!profileId || !signature || !/^[0-9a-f-]{36}$/i.test(profileId)) return null;
  const expected = Buffer.from(sign(profileId));
  const given = Buffer.from(signature);
  return expected.length === given.length && timingSafeEqual(expected, given) ? profileId : null;
}

/** someone's calendar feed itself */
export function feedUrl(origin: string, profileId: string) {
  return `${origin.replace(/\/$/, "")}/api/calendar/feed/${feedKey(profileId)}.ics`;
}

/**
 * "add to calendar" in an email: the studio sees which device opened it, then sends it on to that
 * device's own calendar, or to google calendar on the web
 */
export function calendarAddUrl(origin: string, profileId: string) {
  return `${origin.replace(/\/$/, "")}/api/calendar/add/${feedKey(profileId)}`;
}

/**
 * Everything on someone's calendar: their shifts on every production they can see, from a month
 * back on, each named for its production and set at its address.
 */
export async function memberCalendar(admin: Db, profileId: string, origin: string) {
  const { memberProductions } = await import("@/lib/os/production.server");
  const productions = await memberProductions(admin, profileId);
  const since = new Date(Date.now() - 31 * 86_400_000).toISOString().slice(0, 10);
  const events = productions.flatMap((production) =>
    production.shifts
      .filter((shift) => shift.day >= since)
      .flatMap((shift) => {
        const event = calendarShift({
          projectName: production.project_name,
          shift,
          address: shiftAddress(shift.location, {
            studioAddress: production.studio_address,
            venue: production.venue,
            venueAddress: production.address,
          }),
          url: `${origin.replace(/\/$/, "")}${production.path}`,
        });
        return event ? [event] : [];
      }),
  );
  return icsFile(events, new Date(), "say sukii shifts");
}
