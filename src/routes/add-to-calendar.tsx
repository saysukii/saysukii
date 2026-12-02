import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

import { Wordmark } from "@/components/portal/bits";
import { ShiftButtons } from "@/components/production/AddToCalendar";
import { unpackShifts } from "@/lib/shift-calendar";

// add your shifts to your own calendar: the link in a schedule email opens here. apple calendar
// and outlook take every shift at once; google takes them one at a time. everything shown comes
// from the link itself.
export const Route = createFileRoute("/add-to-calendar")({
  validateSearch: z.object({ s: z.string().optional() }),
  head: () => ({
    meta: [
      { title: "add to your calendar · say sukii" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: AddToCalendar,
});

function AddToCalendar() {
  const { s } = Route.useSearch();
  const shifts = unpackShifts(s);
  return (
    <main className="calendar-add">
      <Wordmark tone="ink" className="calendar-add-mark" />
      <h1>add to your calendar</h1>
      {shifts.length ? (
        <>
          <p className="calendar-add-lede">
            {shifts.length === 1 ? "your shift" : `your ${shifts.length} shifts`} for{" "}
            <em>{shifts[0]!.title.replace(/^Say Sukii x /, "")}</em>
          </p>
          <ShiftButtons shifts={shifts} />
        </>
      ) : (
        <p className="calendar-add-lede">this link doesn&apos;t have any shifts in it.</p>
      )}
    </main>
  );
}
