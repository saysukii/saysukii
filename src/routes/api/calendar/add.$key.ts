import { createFileRoute } from "@tanstack/react-router";

import { calendarAddLink } from "@/lib/shift-calendar";

// "add to your calendar" in a schedule email lands here, on whatever device opened it, and goes on
// to that device's own calendar (an iphone, ipad, or mac) or to google calendar's page on the web.
// either way it's their own calendar of shifts, which keeps itself up to date.
export const Route = createFileRoute("/api/calendar/add/$key")({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        const { feedOwner } = await import("@/lib/os/calendar-feed.server");
        if (!feedOwner(params.key)) return new Response("not a calendar", { status: 404 });
        const feed = `${new URL(request.url).origin}/api/calendar/feed/${params.key}.ics`;
        const { href } = calendarAddLink(feed, request.headers.get("user-agent") ?? "");
        return new Response(null, {
          status: 302,
          headers: { Location: href, "Cache-Control": "no-store" },
        });
      },
    },
  },
});
