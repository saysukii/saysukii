import { useEffect, useState } from "react";

import {
  googleCalendarLink,
  googleSubscribeLink,
  onAppleDevice,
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
 * Shifts onto a calendar, for the page an earlier schedule email links to: on an iphone, ipad, or
 * mac, every shift at once onto its own calendar; anywhere else, onto google calendar, all at once
 * or a day at a time.
 */
export function ShiftButtons({ shifts }: { shifts: CalendarShift[] }) {
  // known once the page is open: the studio's whole address, which google fetches the shifts from,
  // and whether this device has apple's calendar
  const [device, setDevice] = useState<{ origin: string; apple: boolean } | null>(null);
  useEffect(
    () => setDevice({ origin: window.location.origin, apple: onAppleDevice(navigator.userAgent) }),
    [],
  );
  if (!shifts.length) return null;
  const many = shifts.length > 1;
  const file = `/api/calendar/shifts?s=${packShifts(shifts)}`;
  const label = many ? `add all ${shifts.length} shifts` : "add this shift";
  if (device?.apple) {
    return (
      <div className="cal-choices">
        <div className="cal-choice">
          <p className="cal-choice-name">your calendar</p>
          {/* the calendar app opens with every shift, ready to add */}
          <a className="cal-choice-go" href={file}>
            {label}
          </a>
        </div>
        <p className="cal-choices-note">
          each shift goes on as <b>{shifts[0]!.title}</b>, at its address.
        </p>
      </div>
    );
  }
  return (
    <div className="cal-choices">
      <div className="cal-choice">
        <p className="cal-choice-name">google calendar</p>
        {device ? (
          <a
            className="cal-choice-go"
            href={googleSubscribeLink(`${device.origin}${file}`)}
            target="_blank"
            rel="noreferrer"
          >
            {label}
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
