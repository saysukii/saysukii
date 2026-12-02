import { createFileRoute } from "@tanstack/react-router";

import { icsFile, unpackShifts } from "@/lib/shift-calendar";

// the calendar file for "add to calendar": apple calendar and outlook add every shift in it at once.
// it's made from the shifts carried in the link itself, so nothing is looked up and nothing private
// is reachable from here.
export const Route = createFileRoute("/api/calendar/shifts")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const events = unpackShifts(new URL(request.url).searchParams.get("s"));
        if (!events.length) return new Response("no shifts here", { status: 404 });
        return new Response(icsFile(events), {
          headers: {
            "Content-Type": "text/calendar; charset=utf-8",
            "Content-Disposition": 'inline; filename="say-sukii-shifts.ics"',
            "Cache-Control": "no-store",
          },
        });
      },
    },
  },
});
