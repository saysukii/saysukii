import { useEffect, useState } from "react";

import {
  googleCalendarLink,
  googleSubscribeLink,
  packShifts,
  type CalendarShift,
} from "@/lib/shift-calendar";

/** "sun 12/6", "10a–6p", in the studio's time */
function when(event: CalendarShift) {
  const zone = "America/New_York";
  const day = new Date(event.start)
    .toLocaleDateString("en-US", {
      timeZone: zone,
      weekday: "short",
      month: "numeric",
      day: "numeric",
    })
    .toLowerCase()
    .replace(",", "");
  const time = (iso: string) =>
    new Date(iso)
      .toLocaleTimeString("en-US", { timeZone: zone, hour: "numeric", minute: "2-digit" })
      .toLowerCase()
      .replace(":00", "")
      .replace(" am", "a")
      .replace(" pm", "p");
  return { day, hours: `${time(event.start)}–${time(event.end)}` };
}

/**
 * Shifts onto google calendar, for the page an earlier schedule email links to: every shift at once,
 * as a calendar google adds in one tap, or each day on its own.
 */
export function ShiftButtons({ shifts }: { shifts: CalendarShift[] }) {
  // google fetches the shifts from the studio itself, so it needs the studio's whole address
  const [origin, setOrigin] = useState("");
  useEffect(() => setOrigin(window.location.origin), []);
  if (!shifts.length) return null;
  const many = shifts.length > 1;
  return (
    <div className="cal-choices">
      <div className="cal-choice">
        <p className="cal-choice-name">google calendar</p>
        {origin ? (
          <a
            className="cal-choice-go"
            href={googleSubscribeLink(`${origin}/api/calendar/shifts?s=${packShifts(shifts)}`)}
            target="_blank"
            rel="noreferrer"
          >
            {many ? `add all ${shifts.length} shifts` : "add this shift"}
          </a>
        ) : null}
      </div>
      <div className="cal-choice">
        <p className="cal-choice-name">or one day at a time</p>
        <span className="cal-choice-days">
          {shifts.map((event) => {
            const { day, hours } = when(event);
            return (
              <a
                key={event.start}
                href={googleCalendarLink(event)}
                target="_blank"
                rel="noreferrer"
                title={`${day} · ${hours}`}
              >
                <b>{day}</b>
                <small>{hours}</small>
              </a>
            );
          })}
        </span>
      </div>
      <p className="cal-choices-note">
        each shift goes on as <b>{shifts[0]!.title}</b>, at its address.
      </p>
    </div>
  );
}
