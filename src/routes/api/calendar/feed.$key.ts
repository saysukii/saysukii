import { createFileRoute } from "@tanstack/react-router";

// someone's own calendar of shifts, which google calendar subscribes to and checks again on its
// own. the link carries their id and the studio's signature; anything else is turned away.
export const Route = createFileRoute("/api/calendar/feed/$key")({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        const { feedOwner, memberCalendar } = await import("@/lib/os/calendar-feed.server");
        const profileId = feedOwner(params.key);
        if (!profileId) return new Response("not a calendar", { status: 404 });
        try {
          const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
          const profile = await supabaseAdmin
            .from("profiles")
            .select("active")
            .eq("id", profileId)
            .maybeSingle();
          // someone turned off keeps an empty calendar until they're turned back on
          if (!profile.data) return new Response("not a calendar", { status: 404 });
          const ics = profile.data.active
            ? await memberCalendar(supabaseAdmin, profileId, new URL(request.url).origin)
            : await memberCalendarEmpty();
          return new Response(ics, {
            headers: {
              "Content-Type": "text/calendar; charset=utf-8",
              "Content-Disposition": 'inline; filename="say-sukii-shifts.ics"',
              "Cache-Control": "no-store",
            },
          });
        } catch (error) {
          console.error("calendar feed didn't load:", error);
          return new Response("try again soon", { status: 503 });
        }
      },
    },
  },
});

async function memberCalendarEmpty() {
  const { icsFile } = await import("@/lib/shift-calendar");
  return icsFile([], new Date(), "say sukii shifts");
}
