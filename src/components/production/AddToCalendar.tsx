import { googleCalendarLink, packShifts, type CalendarShift } from "@/lib/shift-calendar";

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
 * The two ways to put shifts on a calendar, side by side: apple calendar or outlook take every shift
 * at once; google takes one at a time, so each day is its own small button. Shared by a member's
 * schedule and the page a schedule email links to.
 */
export function ShiftButtons({ shifts }: { shifts: CalendarShift[] }) {
  if (!shifts.length) return null;
  const many = shifts.length > 1;
  return (
    <div className="cal-choices">
      <div className="cal-choice">
        <p className="cal-choice-name">
          apple calendar <span>·</span> outlook
        </p>
        <a className="cal-choice-go" href={`/api/calendar/shifts?s=${packShifts(shifts)}`}>
          {many ? `add all ${shifts.length} shifts` : "add this shift"}
        </a>
      </div>
      <div className="cal-choice">
        <p className="cal-choice-name">
          google calendar
          {many ? <small>one shift at a time</small> : null}
        </p>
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
