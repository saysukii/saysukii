import { createFileRoute, notFound } from "@tanstack/react-router";
import { Fragment, useState, type CSSProperties, type ReactNode } from "react";

import { CalendarDays, Clock, Layers, MapPin } from "lucide-react";

import { Wordmark } from "@/components/portal/bits";
import { clashingShiftIds, shiftsCollide } from "@/lib/os/production";
import { cn } from "@/lib/utils";

// a local-only page for choosing how the studio's production schedule is laid out, and its colors
export const Route = createFileRoute("/schedule-studies")({
  beforeLoad: () => {
    if (!import.meta.env.DEV) throw notFound();
  },
  head: () => ({
    meta: [{ title: "Schedule studies — Say Sukii" }, { name: "robots", content: "noindex" }],
  }),
  component: ScheduleStudies,
});

/* ------------------------------------------------------------------ the palette */

const PALETTE = [
  { name: "soft blush", hex: "#FFDBDB" },
  { name: "pastel pink", hex: "#FDC3D1" },
  { name: "baby pink", hex: "#FDA8BF" },
  { name: "bubblegum tint", hex: "#FB8CAC" },
  { name: "bubblegum pink", hex: "#FF5C89" },
];

type Scheme = {
  id: string;
  name: string;
  idea: string;
  vars: Record<string, string>;
};

/**
 * Every scheme sets the same tokens: the room, the card, a line, the three productions' fills and
 * their marks, today, and the clash. Pink words stay #ff4d94 in all of them.
 */
const SCHEMES: Scheme[] = [
  {
    id: "five",
    name: "five pinks",
    idea: "the room in soft blush. each production takes the next pink down, lightest to deepest, and a clash is the one solid bubblegum.",
    vars: {
      "--ss-room": "#FFDBDB",
      "--ss-card": "#FFF8F9",
      "--ss-line": "rgba(36, 34, 31, 0.08)",
      "--ss-head": "rgba(255, 219, 219, 0.55)",
      "--ss-p1": "#FDC3D1",
      "--ss-p2": "#FDA8BF",
      "--ss-p3": "#FB8CAC",
      "--ss-p1-mark": "#FB8CAC",
      "--ss-p2-mark": "#FF5C89",
      "--ss-p3-mark": "#e8457a",
      "--ss-chip-ink": "#24221F",
      "--ss-today": "#FF5C89",
      "--ss-clash": "#FF5C89",
      "--ss-clash-ink": "#FFFFFF",
      "--ss-head-ink": "rgba(36, 34, 31, 0.55)",
      "--ss-letter-ink": "#FFFFFF",
    },
  },
  {
    id: "paper",
    name: "blush paper",
    idea: "warm white paper, every shift on a soft blush square. productions are told apart by a stripe down the side, pastel to bubblegum tint.",
    vars: {
      "--ss-room": "#FFF8F9",
      "--ss-card": "#FFFFFF",
      "--ss-line": "rgba(36, 34, 31, 0.07)",
      "--ss-head": "#FFF4F6",
      "--ss-p1": "#FFF0F0",
      "--ss-p2": "#FFE6E9",
      "--ss-p3": "#FFDBDB",
      "--ss-p1-mark": "#FDC3D1",
      "--ss-p2-mark": "#FDA8BF",
      "--ss-p3-mark": "#FB8CAC",
      "--ss-chip-ink": "#24221F",
      "--ss-today": "#FB8CAC",
      "--ss-clash": "#FF5C89",
      "--ss-clash-ink": "#FFFFFF",
      "--ss-head-ink": "rgba(36, 34, 31, 0.55)",
      "--ss-letter-ink": "#24221F",
    },
  },
  {
    id: "bubblegum",
    name: "bubblegum",
    idea: "louder: a pastel room, blush cards, and the week's heading row in bubblegum tint. shifts sit on white so the pinks around them carry the page.",
    vars: {
      "--ss-room": "#FDC3D1",
      "--ss-card": "#FFDBDB",
      "--ss-line": "rgba(255, 92, 137, 0.18)",
      "--ss-head": "#FB8CAC",
      "--ss-p1": "#FFFFFF",
      "--ss-p2": "#FFF4F6",
      "--ss-p3": "#FFE9EE",
      "--ss-p1-mark": "#FDA8BF",
      "--ss-p2-mark": "#FB8CAC",
      "--ss-p3-mark": "#FF5C89",
      "--ss-chip-ink": "#24221F",
      "--ss-today": "#FFFFFF",
      "--ss-clash": "#FF5C89",
      "--ss-clash-ink": "#FFFFFF",
      "--ss-head-ink": "#24221F",
      "--ss-letter-ink": "#24221F",
    },
  },
];

/* ------------------------------------------------------------------ the sample week */

type Production = {
  id: string;
  name: string;
  short: string;
  letter: string;
  venue: string;
  tone: 1 | 2 | 3;
  days: Record<string, string>;
};

type Shift = {
  id: string;
  production: string;
  person: string;
  day: string;
  starts: string;
  ends: string;
  role: string;
};

const WEEK = [
  "2026-12-06",
  "2026-12-07",
  "2026-12-08",
  "2026-12-09",
  "2026-12-10",
  "2026-12-11",
  "2026-12-12",
];
const TODAY = "2026-12-07";

const PRODUCTIONS: Production[] = [
  {
    id: "lumen",
    name: "Lumen Studio: Live + Labs",
    short: "lumen studio",
    letter: "l",
    venue: "pérez art museum",
    tone: 1,
    days: {
      "2026-12-06": "10a – 10p",
      "2026-12-07": "9a – 1p · 7p – 11p",
      "2026-12-08": "10a – 7p",
      "2026-12-09": "10a – 10p",
      "2026-12-10": "7a – 1p · 6p – 11p",
    },
  },
  {
    id: "harbor",
    name: "Harbor House Winter Supper",
    short: "harbor house",
    letter: "h",
    venue: "the shelbourne",
    tone: 2,
    days: { "2026-12-07": "2p – 11p" },
  },
  {
    id: "noor",
    name: "Noor + Sami Engagement",
    short: "noor + sami",
    letter: "n",
    venue: "vizcaya",
    tone: 3,
    days: { "2026-12-10": "3p – 10p", "2026-12-11": "9a – 1p" },
  },
];

const PEOPLE = ["Cara", "Nina", "Maya", "Theo", "Sukii"];

let n = 0;
const shift = (
  production: string,
  person: string,
  day: string,
  starts: string,
  ends: string,
  role: string,
): Shift => ({ id: `s${(n += 1)}`, production, person, day, starts, ends, role });

const SHIFTS: Shift[] = [
  shift("lumen", "Cara", "2026-12-06", "10:00", "18:00", "production"),
  shift("lumen", "Nina", "2026-12-06", "14:00", "22:00", "production hands"),
  shift("lumen", "Cara", "2026-12-07", "09:00", "13:00", "production"),
  shift("lumen", "Nina", "2026-12-07", "19:00", "23:00", "production hands"),
  shift("harbor", "Cara", "2026-12-07", "14:00", "20:00", "lead"),
  shift("harbor", "Nina", "2026-12-07", "17:00", "22:00", "install"),
  shift("harbor", "Maya", "2026-12-07", "15:00", "21:00", "production hands"),
  shift("lumen", "Cara", "2026-12-08", "10:00", "19:00", "production"),
  shift("lumen", "Cara", "2026-12-09", "10:00", "22:00", "lead"),
  shift("lumen", "Maya", "2026-12-09", "16:00", "22:00", "production hands"),
  shift("lumen", "Theo", "2026-12-09", "16:00", "22:00", "production hands"),
  shift("lumen", "Cara", "2026-12-10", "07:00", "13:00", "install"),
  shift("lumen", "Nina", "2026-12-10", "07:00", "13:00", "install"),
  shift("lumen", "Nina", "2026-12-10", "18:00", "23:00", "breakdown"),
  shift("noor", "Maya", "2026-12-10", "15:00", "22:00", "lead"),
  shift("noor", "Theo", "2026-12-10", "16:00", "21:00", "install"),
  shift("noor", "Nina", "2026-12-10", "17:00", "21:00", "install"),
  shift("noor", "Maya", "2026-12-11", "09:00", "13:00", "breakdown"),
];

const CLASHING = clashingShiftIds(SHIFTS.map((row) => ({ ...row, profile_id: row.person })));
const byId = new Map(PRODUCTIONS.map((row) => [row.id, row]));

/* ------------------------------------------------------------------ small pieces */

const tiny = (clock: string) => {
  const [h = "0", m = "00"] = clock.split(":");
  const hour = Number(h) % 24;
  const twelve = hour % 12 || 12;
  return `${twelve}${m === "00" ? "" : `:${m}`}${hour < 12 ? "a" : "p"}`;
};
const span = (row: Shift) => `${tiny(row.starts)}–${tiny(row.ends)}`;
const minutes = (clock: string) => {
  const [h = "0", m = "0"] = clock.split(":");
  return Number(h) * 60 + Number(m);
};
const dayName = (day: string, style: "short" | "long" = "short") => {
  const date = new Date(`${day}T12:00:00Z`);
  const weekday = date
    .toLocaleDateString("en-US", { weekday: style, timeZone: "UTC" })
    .toLowerCase();
  return `${weekday} ${date.getUTCMonth() + 1}/${date.getUTCDate()}`;
};
const onDay = (day: string) => PRODUCTIONS.filter((row) => row.days[day]);
const shiftsOf = (filter: (row: Shift) => boolean) =>
  SHIFTS.filter(filter).sort((a, b) => a.starts.localeCompare(b.starts));
const tone = (production: string) =>
  ({
    "--ss-fill": `var(--ss-p${byId.get(production)?.tone ?? 1})`,
    "--ss-mark": `var(--ss-p${byId.get(production)?.tone ?? 1}-mark)`,
  }) as CSSProperties;
const clashWith = (row: Shift) =>
  SHIFTS.filter(
    (other) =>
      other.id !== row.id &&
      other.person === row.person &&
      other.production !== row.production &&
      shiftsCollide(row, other),
  );

/** the four-point star from the palette card, standing in for a clash */
function Spark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={cn("ss-spark", className)} aria-hidden="true">
      <path d="M12 0c.9 6.6 4.9 10.8 12 12-7.1 1.2-11.1 5.4-12 12-.9-6.6-4.9-10.8-12-12C7.1 10.8 11.1 6.6 12 0Z" />
    </svg>
  );
}

function Letter({ production }: { production: string }) {
  return (
    <span className="ss-letter" style={tone(production)} aria-hidden="true">
      {byId.get(production)?.letter}
    </span>
  );
}

function Chip({ row, show = "production" }: { row: Shift; show?: "production" | "person" }) {
  const clash = CLASHING.has(row.id);
  const others = clashWith(row);
  return (
    <span
      className={cn("ss-chip", clash && "is-clash")}
      style={tone(row.production)}
      title={
        others.length
          ? `${row.person} is also on ${others.map((o) => byId.get(o.production)?.name).join(", ")}`
          : row.role
      }
    >
      <b>
        {clash ? <Spark /> : null}
        {show === "production" ? byId.get(row.production)?.short : row.person.toLowerCase()}
      </b>
      <small>{span(row)}</small>
    </span>
  );
}

function Who({ name }: { name: string }) {
  return (
    <span className="ss-who">
      <i aria-hidden="true">{name.charAt(0).toLowerCase()}</i>
      {name}
    </span>
  );
}

function ClashLine() {
  const seen = new Map<string, Shift>();
  for (const row of SHIFTS) if (CLASHING.has(row.id)) seen.set(`${row.person}|${row.day}`, row);
  return (
    <p className="ss-clash-line">
      <Spark />
      {[...seen.values()]
        .map((row) => `${row.person.toLowerCase()} is double-booked ${dayName(row.day)}`)
        .join(" · ")}
    </p>
  );
}

function WeekHead({ children }: { children?: ReactNode }) {
  return (
    <div className="ss-week-head">
      <span className="ss-nav">‹</span>
      <h3>dec 6 – dec 12</h3>
      <span className="ss-nav">›</span>
      {children}
    </div>
  );
}

/* ------------------------------------------------------------------ the five layouts */

/** 1. people down the side, days across: who's where, as built now */
function Roster() {
  return (
    <div className="ss-card">
      <WeekHead />
      <ClashLine />
      <div className="ss-scroll">
        <table className="ss-table">
          <thead>
            <tr>
              <th>who</th>
              {WEEK.map((day) => (
                <th key={day} className={cn(day === TODAY && "is-today")}>
                  <span>{dayName(day)}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            <tr className="ss-band">
              <th>productions</th>
              {WEEK.map((day) => (
                <td key={day}>
                  {onDay(day).map((row) => (
                    <span key={row.id} className="ss-event" style={tone(row.id)}>
                      <b>{row.short}</b>
                      <small>{row.days[day]}</small>
                    </span>
                  ))}
                </td>
              ))}
            </tr>
            {PEOPLE.map((person) => (
              <tr key={person}>
                <th>
                  <Who name={person} />
                </th>
                {WEEK.map((day) => {
                  const theirs = shiftsOf((row) => row.person === person && row.day === day);
                  return (
                    <td key={day}>
                      {theirs.map((row) => (
                        <Chip key={row.id} row={row} />
                      ))}
                      {!theirs.length && onDay(day).length ? (
                        <span className="ss-add">+</span>
                      ) : null}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/** 2. productions down the side, days across: each event's crew on each of its days */
function Lanes() {
  return (
    <div className="ss-card">
      <WeekHead />
      <ClashLine />
      <div className="ss-scroll">
        <table className="ss-table is-lanes">
          <thead>
            <tr>
              <th>production</th>
              {WEEK.map((day) => (
                <th key={day} className={cn(day === TODAY && "is-today")}>
                  <span>{dayName(day)}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {PRODUCTIONS.map((production) => (
              <tr key={production.id}>
                <th>
                  <span className="ss-lane-name" style={tone(production.id)}>
                    <Letter production={production.id} />
                    <span>
                      <b>{production.name}</b>
                      <small>{production.venue}</small>
                    </span>
                  </span>
                </th>
                {WEEK.map((day) => {
                  const hours = production.days[day];
                  const crew = shiftsOf(
                    (row) => row.production === production.id && row.day === day,
                  );
                  return (
                    <td key={day} className={cn(hours && "is-on")} style={tone(production.id)}>
                      {hours ? (
                        <div className="ss-lane-day">
                          <small className="ss-lane-hours">{hours}</small>
                          {crew.map((row) => (
                            <Chip key={row.id} row={row} show="person" />
                          ))}
                          <span className="ss-add is-wide">+ someone</span>
                        </div>
                      ) : null}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/** 3. one day by the hour: bars that run into each other are a clash you can see */
function Timeline() {
  const [day, setDay] = useState(TODAY);
  const from = 6 * 60;
  const to = 24 * 60;
  const pct = (clock: string) =>
    ((Math.min(Math.max(minutes(clock), from), to) - from) / (to - from)) * 100;
  const hours = Array.from({ length: (to - from) / 60 / 2 + 1 }, (_, i) => from / 60 + i * 2);
  const windows = (text: string) =>
    text.split(" · ").map((part) => {
      const [a = "", b = ""] = part.split(" – ");
      const clock = (value: string) => {
        const match = /^(\d+)(?::(\d+))?([ap])$/.exec(value.trim());
        if (!match) return "00:00";
        let h = Number(match[1]) % 12;
        if (match[3] === "p") h += 12;
        return `${String(h).padStart(2, "0")}:${match[2] ?? "00"}`;
      };
      return [clock(a), clock(b)] as const;
    });
  return (
    <div className="ss-card">
      <div className="ss-day-tabs" role="tablist">
        {WEEK.map((item) => (
          <button
            key={item}
            type="button"
            role="tab"
            aria-selected={item === day}
            className={cn(item === day && "is-on", onDay(item).length === 0 && "is-quiet")}
            onClick={() => setDay(item)}
          >
            {dayName(item)}
            {SHIFTS.some((row) => row.day === item && CLASHING.has(row.id)) ? <Spark /> : null}
          </button>
        ))}
      </div>
      <div className="ss-scroll">
        <div className="ss-time">
          <div className="ss-time-axis">
            <span />
            <div>
              {hours.map((hour) => (
                <i key={hour} style={{ left: `${((hour * 60 - from) / (to - from)) * 100}%` }}>
                  {tiny(`${hour}:00`)}
                </i>
              ))}
            </div>
          </div>
          {onDay(day).map((production) => (
            <div key={production.id} className="ss-time-row is-event">
              <span className="ss-time-label">
                <Letter production={production.id} />
                {production.short}
              </span>
              <div className="ss-time-track">
                {windows(production.days[day]!).map(([a, b]) => (
                  <span
                    key={a}
                    className="ss-time-window"
                    style={{
                      ...tone(production.id),
                      left: `${pct(a)}%`,
                      width: `${pct(b) - pct(a)}%`,
                    }}
                  />
                ))}
              </div>
            </div>
          ))}
          {PEOPLE.map((person) => {
            const theirs = shiftsOf((row) => row.person === person && row.day === day);
            return (
              <div key={person} className="ss-time-row">
                <span className="ss-time-label">
                  <Who name={person} />
                </span>
                <div className={cn("ss-time-track", theirs.length > 1 && "is-stacked")}>
                  {theirs.map((row, index) => {
                    const clash = CLASHING.has(row.id);
                    return (
                      <span
                        key={row.id}
                        className={cn("ss-time-bar", clash && "is-clash")}
                        style={{
                          ...tone(row.production),
                          left: `${pct(row.starts)}%`,
                          width: `${pct(row.ends) - pct(row.starts)}%`,
                          top: clash && index % 2 ? "50%" : clash ? "0" : undefined,
                          height: clash ? "50%" : undefined,
                        }}
                        title={`${byId.get(row.production)?.name} · ${span(row)}`}
                      >
                        {clash ? <Spark /> : null}
                        {byId.get(row.production)?.short} · {span(row)}
                      </span>
                    );
                  })}
                  {!theirs.length ? <span className="ss-time-free">free</span> : null}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/** 4. the week as a list: each day, each production on it, and its crew as bubbles */
function Agenda() {
  return (
    <div className="ss-card">
      <WeekHead />
      <ClashLine />
      <div className="ss-agenda">
        {WEEK.filter((day) => onDay(day).length).map((day) => {
          const working = new Set(SHIFTS.filter((row) => row.day === day).map((row) => row.person));
          const free = PEOPLE.filter((person) => !working.has(person));
          return (
            <section key={day} className={cn("ss-agenda-day", day === TODAY && "is-today")}>
              <p className="ss-agenda-date">
                <b>{dayName(day, "long").split(" ")[0]}</b>
                <span>{dayName(day).split(" ")[1]}</span>
              </p>
              <div className="ss-agenda-events">
                {onDay(day).map((production) => (
                  <article
                    key={production.id}
                    className="ss-agenda-event"
                    style={tone(production.id)}
                  >
                    <header>
                      <Letter production={production.id} />
                      <b>{production.name}</b>
                      <small>
                        {production.venue} · {production.days[day]}
                      </small>
                    </header>
                    <div className="ss-agenda-crew">
                      {shiftsOf((row) => row.production === production.id && row.day === day).map(
                        (row) => (
                          <Chip key={row.id} row={row} show="person" />
                        ),
                      )}
                      <span className="ss-add is-wide">+ someone</span>
                    </div>
                  </article>
                ))}
                <p className="ss-free">
                  free: {free.map((p) => p.toLowerCase()).join(", ") || "no one"}
                </p>
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}

/** 5. the month: production days as bars, a spark where someone's double-booked */
function Month() {
  const first = new Date("2026-12-01T12:00:00Z");
  const pad = first.getUTCDay();
  const cells: Array<string | null> = [
    ...Array.from({ length: pad }, () => null),
    ...Array.from({ length: 31 }, (_, i) => `2026-12-${String(i + 1).padStart(2, "0")}`),
  ];
  while (cells.length % 7) cells.push(null);
  return (
    <div className="ss-card">
      <div className="ss-week-head">
        <span className="ss-nav">‹</span>
        <h3>december 2026</h3>
        <span className="ss-nav">›</span>
      </div>
      <ClashLine />
      <div className="ss-month">
        {["sun", "mon", "tue", "wed", "thu", "fri", "sat"].map((label) => (
          <span key={label} className="ss-month-week">
            {label}
          </span>
        ))}
        {cells.map((day, index) => {
          if (!day) return <span key={`pad-${index}`} />;
          const clash = SHIFTS.some((row) => row.day === day && CLASHING.has(row.id));
          return (
            <div key={day} className={cn("ss-month-day", day === TODAY && "is-today")}>
              <span className="ss-month-num">
                {Number(day.slice(8))}
                {clash ? <Spark /> : null}
              </span>
              {onDay(day).map((production) => {
                const crew = new Set(
                  SHIFTS.filter((row) => row.production === production.id && row.day === day).map(
                    (row) => row.person,
                  ),
                );
                return (
                  <span key={production.id} className="ss-month-bar" style={tone(production.id)}>
                    <b>{production.short}</b>
                    <small>
                      {[...crew].map((person) => person.charAt(0).toLowerCase()).join(" ")}
                    </small>
                  </span>
                );
              })}
            </div>
          );
        })}
      </div>
    </div>
  );
}

const LAYOUTS: Array<{ id: string; name: string; idea: string; render: () => ReactNode }> = [
  {
    id: "roster",
    name: "who's where",
    idea: "people down the side, days across, as it's built now. best for seeing one person's week at a glance and spotting who's free.",
    render: () => <Roster />,
  },
  {
    id: "lanes",
    name: "by production",
    idea: "each production gets a lane, and its crew sits in its days as bubbles. reads like the productions themselves; putting someone on an event is one tap in its square.",
    render: () => <Lanes />,
  },
  {
    id: "timeline",
    name: "by the hour",
    idea: "one day at a time, laid out by the clock. a clash is two bars running into each other on someone's line, so you see exactly how much they overlap.",
    render: () => <Timeline />,
  },
  {
    id: "agenda",
    name: "the week as a list",
    idea: "each day with a production, its events as cards, crew as bubbles, and who's free. the calmest to read, and the one that suits a phone best.",
    render: () => <Agenda />,
  },
  {
    id: "month",
    name: "the month",
    idea: "the whole month, matching the appointments tab: production days as bars with the crew's initials, and a spark on any day someone's double-booked.",
    render: () => <Month />,
  },
];

/* ------------------------------------------------------------------ round two: one calendar */

/** where each sample shift is: install and breakdown at the venue, the rest in the studio */
const placeOf = (row: Shift) => {
  const production = byId.get(row.production);
  if (row.production !== "lumen") return production?.venue ?? "";
  return /install|breakdown/.test(row.role) ? (production?.venue ?? "") : "studio";
};

/** each person's own pink, for the variation colored by person */
const PERSON_PINK: Record<string, { fill: string; mark: string }> = {
  Cara: { fill: "#FDC3D1", mark: "#FB8CAC" },
  Nina: { fill: "#FB8CAC", mark: "#E8457A" },
  Maya: { fill: "#FDA8BF", mark: "#FF5C89" },
  Theo: { fill: "#FFDBDB", mark: "#FDA8BF" },
  Sukii: { fill: "#FFE9EE", mark: "#FDC3D1" },
};

const CAL_FROM = 7 * 60;
const CAL_TO = 23 * 60;
const CAL_HOUR = 36;
const calAt = (value: number) => ((value - CAL_FROM) / 60) * CAL_HOUR;
const spanMinutes = (row: { starts: string; ends: string }) => {
  const from = minutes(row.starts);
  const to = minutes(row.ends);
  return [from, to > from ? to : to + 24 * 60] as const;
};
const hourName = (value: number) => {
  const hour = Math.floor(value / 60) % 24;
  return hour === 12 ? "noon" : `${hour % 12 || 12} ${hour < 12 ? "am" : "pm"}`;
};

/** "10a – 10p · 6p – 11p" as minute pairs */
function windowsOf(text: string) {
  return text.split(" · ").map((part) => {
    const [a = "", b = ""] = part.split(" – ");
    const clock = (value: string) => {
      const match = /^(\d+)(?::(\d+))?([ap])$/.exec(value.trim());
      if (!match) return 0;
      let hour = Number(match[1]) % 12;
      if (match[3] === "p") hour += 12;
      return hour * 60 + Number(match[2] ?? 0);
    };
    return [clock(a), clock(b)] as const;
  });
}

/** as the real tab lays out a busy day: later starts step over, shared starts sit side by side */
function layoutDay(rows: Shift[]) {
  const items = rows
    .map((row) => {
      const [from, to] = spanMinutes(row);
      return { row, from, to, depth: 0 };
    })
    .sort((a, b) => a.from - b.from || b.to - a.to);
  const overlaps = (a: { from: number; to: number }, b: { from: number; to: number }) =>
    a.from < b.to && b.from < a.to;
  for (const item of items) {
    const under = items.filter(
      (other) => other !== item && other.from <= item.from - 45 && overlaps(other, item),
    );
    item.depth = under.length ? Math.max(...under.map((other) => other.depth)) + 1 : 0;
  }
  return items.map((item) => {
    const together = items.filter(
      (other) =>
        other.depth === item.depth &&
        Math.abs(other.from - item.from) < 45 &&
        (other === item || overlaps(other, item)),
    );
    const indent = item.depth * Math.min(18, 54 / Math.max(item.depth, 1));
    const width = (100 - indent) / together.length;
    return { ...item, left: indent + together.indexOf(item) * width, width };
  });
}

type CalVariant = "built" | "people" | "lanes" | "quiet" | "hours";

function OneCalendar({ variant }: { variant: CalVariant }) {
  const hours = Array.from(
    { length: (CAL_TO - CAL_FROM) / 60 + 1 },
    (_, index) => CAL_FROM + index * 60,
  );
  const height = calAt(CAL_TO);
  return (
    <div className="ss-card">
      <WeekHead />
      {variant === "people" || variant === "lanes" ? (
        <div className="cs-key">
          {PEOPLE.map((person) => (
            <span
              key={person}
              className="cs-key-person"
              style={
                {
                  "--cs-fill": PERSON_PINK[person]!.fill,
                  "--cs-mark": PERSON_PINK[person]!.mark,
                } as CSSProperties
              }
            >
              <i aria-hidden="true">{person.charAt(0).toLowerCase()}</i>
              {person.toLowerCase()}
            </span>
          ))}
        </div>
      ) : (
        <div className="cs-key">
          <span className="cs-key-person is-all">everyone</span>
          {PEOPLE.map((person) => (
            <span key={person} className="cs-key-person">
              <i aria-hidden="true">{person.charAt(0).toLowerCase()}</i>
              {person.toLowerCase()}
            </span>
          ))}
        </div>
      )}
      <div className="ss-scroll">
        <div className="cs-cal" style={{ "--cs-hour": `${CAL_HOUR}px` } as CSSProperties}>
          <span />
          {WEEK.map((day) => (
            <p key={day} className={cn("cs-day", day === TODAY && "is-today")}>
              <span>{dayName(day)}</span>
              {variant === "lanes" ? (
                <small className="cs-lane-heads" aria-hidden="true">
                  {PEOPLE.map((person) => (
                    <i key={person}>{person.charAt(0).toLowerCase()}</i>
                  ))}
                </small>
              ) : null}
            </p>
          ))}
          <div className="cs-clock" style={{ height }}>
            {hours.map((value) => (
              <span key={value} style={{ top: calAt(value) }}>
                {hourName(value)}
              </span>
            ))}
          </div>
          {WEEK.map((day) => (
            <div
              key={day}
              className={cn(
                "cs-col",
                day === TODAY && "is-today",
                variant === "lanes" && "is-lanes",
              )}
              style={{ height }}
            >
              {variant === "hours"
                ? onDay(day).flatMap((production, index) =>
                    windowsOf(production.days[day]!).map(([from, to]) => (
                      <span
                        key={`${production.id}${from}`}
                        className="cs-window"
                        title={`${production.name} · ${production.days[day]}`}
                        style={{
                          ...tone(production.id),
                          top: calAt(from),
                          height: calAt(to) - calAt(from),
                          left: index * 8,
                          width: 6,
                        }}
                      />
                    )),
                  )
                : null}
              {variant === "lanes"
                ? PEOPLE.map((person, lane) => {
                    const theirs = shiftsOf((row) => row.day === day && row.person === person);
                    return theirs.map((row, index) => {
                      const [from, to] = spanMinutes(row);
                      const clash = CLASHING.has(row.id);
                      const shared = theirs.filter((other) => shiftsCollide(other, row));
                      const slot = shared.indexOf(row);
                      return (
                        <span
                          key={row.id}
                          className={cn("cs-lane-shift", clash && "is-clash")}
                          title={`${person} · ${byId.get(row.production)?.name} · ${span(row)} · ${row.role} · ${placeOf(row)}`}
                          style={
                            {
                              "--cs-fill": PERSON_PINK[person]!.fill,
                              "--cs-mark": PERSON_PINK[person]!.mark,
                              top: calAt(from) + 1,
                              height: calAt(to) - calAt(from) - 2,
                              left: `calc(${(lane / PEOPLE.length) * 100}% + ${(slot / shared.length) * (100 / PEOPLE.length)}%)`,
                              width: `calc(${100 / PEOPLE.length / shared.length}% - 2px)`,
                              zIndex: 1 + index,
                            } as CSSProperties
                          }
                        >
                          <b>{person.charAt(0).toLowerCase()}</b>
                          <small>{tiny(row.starts)}</small>
                          <small>{tiny(row.ends)}</small>
                        </span>
                      );
                    });
                  })
                : layoutDay(shiftsOf((row) => row.day === day)).map(
                    ({ row, from, to, left, width, depth }) => {
                      const clash = CLASHING.has(row.id);
                      const pink =
                        variant === "people"
                          ? ({
                              "--ss-fill": PERSON_PINK[row.person]!.fill,
                              "--ss-mark": PERSON_PINK[row.person]!.mark,
                            } as CSSProperties)
                          : tone(row.production);
                      // the event-hours strip runs down the left; shifts sit beside it
                      const inset = variant === "hours" ? onDay(day).length * 8 + 2 : 0;
                      return (
                        <span
                          key={row.id}
                          className={cn(
                            "cs-shift",
                            clash && "is-clash",
                            variant === "people" && "is-person",
                            variant === "quiet" && "is-quiet",
                          )}
                          title={`${row.person} · ${byId.get(row.production)?.name} · ${span(row)} · ${row.role} · ${placeOf(row)}`}
                          style={{
                            ...pink,
                            top: calAt(from) + 1,
                            height: calAt(to) - calAt(from) - 2,
                            left: `calc(${left}% + ${inset}px)`,
                            width: `calc(${width}% - ${3 + inset}px)`,
                            zIndex: 2 + depth,
                          }}
                        >
                          {variant === "quiet" ? (
                            <>
                              <b>
                                <i aria-hidden="true">{row.person.charAt(0).toLowerCase()}</i>
                                {row.person.toLowerCase()}
                              </b>
                              <small>{span(row)}</small>
                            </>
                          ) : (
                            <>
                              <b>{row.person.toLowerCase()}</b>
                              <small className="is-what">{byId.get(row.production)?.short}</small>
                              <small>{span(row)}</small>
                              {variant !== "hours" ? (
                                <>
                                  <small className="is-role">{row.role}</small>
                                  <small>{placeOf(row)}</small>
                                </>
                              ) : (
                                <small className="is-role">{row.role}</small>
                              )}
                            </>
                          )}
                        </span>
                      );
                    },
                  )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ round seven: how the count looks */

type CountLook = "solid" | "outline" | "blush" | "text" | "event" | "circle" | "quiet";

const COUNT_LOOKS: Array<{ id: CountLook; name: string; idea: string }> = [
  {
    id: "solid",
    name: "solid pink",
    idea: "as it is now: a small pill of pink with white numbers. the easiest to spot.",
  },
  {
    id: "outline",
    name: "pink outline",
    idea: "white with a thin pink line and pink numbers. still easy to find, lighter on the page.",
  },
  {
    id: "blush",
    name: "soft blush",
    idea: "a soft blush pill with pink numbers, no line. it sits in the square like it belongs there.",
  },
  {
    id: "text",
    name: "just the number",
    idea: "only '+1' in small pink, no pill at all. the quietest that still reads as a count.",
  },
  {
    id: "event",
    name: "in the other event's pink",
    idea: "the pill takes the other event's own pink, so the color says which event before you open it. +2 takes the deeper pink.",
  },
  {
    id: "circle",
    name: "a number in a circle",
    idea: "a small round badge with just '1' or '2', like a notification. no plus sign.",
  },
  {
    id: "quiet",
    name: "quiet grey, pink on hover",
    idea: "a muted grey '+1' until you point at it or tap it, then it turns pink. barely there until you need it.",
  },
];

function CountBadge({ look, count, other }: { look: CountLook; count: number; other: string }) {
  return (
    <span className={cn("bc-badge", `is-${look}`)} style={rosterTone(other)}>
      {look === "circle" ? count : `+${count}`}
    </span>
  );
}

function CountStudy() {
  const cara = homeShifts("Cara", "2026-12-07")[0]!;
  const nina = homeShifts("Nina", "2026-12-07")[0]!;
  return (
    <div className="sy-grid bc-grid" style={STUDIO_VARS}>
      {COUNT_LOOKS.map((look, index) => (
        <section key={look.id} className="sy-card">
          <p className="summary-study-name">
            <span>{index + 1}</span> {look.name}
          </p>
          <div className="sy-squares bc-squares">
            <div className="sy-slot">
              <small className="sy-who">cara · +1</small>
              <span className="bc-day">
                <span className="studio-roster-shift sy-shift">
                  <b>{span(cara)}</b>
                  <small>{hrs(hoursIn([cara]))}</small>
                </span>
                <CountBadge look={look.id} count={1} other="harbor" />
              </span>
            </div>
            <div className="sy-slot">
              <small className="sy-who">maya · +1, no shift</small>
              <span className="bc-day is-empty">
                <span className="studio-roster-empty rs-add">+</span>
                <CountBadge look={look.id} count={1} other="harbor" />
              </span>
            </div>
            <div className="sy-slot">
              <small className="sy-who">nina · +2</small>
              <span className="bc-day">
                <span className="studio-roster-shift sy-shift">
                  <b>{span(nina)}</b>
                  <small>{hrs(hoursIn([nina]))}</small>
                </span>
                <CountBadge look={look.id} count={2} other="noor" />
              </span>
            </div>
          </div>
          <p className="summary-study-idea">{look.idea}</p>
        </section>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ round six: the mark for "also on" */

type Mark =
  "layers" | "dot" | "count" | "letter" | "corner" | "edge" | "rings" | "word" | "calendar";

/** two rings, overlapping: on two things at once */
function Rings() {
  return (
    <svg viewBox="0 0 16 12" aria-hidden="true">
      <circle cx="5.5" cy="6" r="4.25" fill="none" stroke="currentColor" strokeWidth="1.4" />
      <circle cx="10.5" cy="6" r="4.25" fill="none" stroke="currentColor" strokeWidth="1.4" />
    </svg>
  );
}

function MarkOn({ mark, other }: { mark: Mark; other: string }) {
  const tone = rosterTone(other);
  switch (mark) {
    case "layers":
      return (
        <span className="sy-mark sy-circle">
          <Layers aria-hidden="true" strokeWidth={1.75} />
        </span>
      );
    case "calendar":
      return (
        <span className="sy-mark sy-circle">
          <CalendarDays aria-hidden="true" strokeWidth={1.75} />
        </span>
      );
    case "dot":
      return <span className="sy-mark sy-dot" style={tone} />;
    case "count":
      return <span className="sy-mark sy-count">+1</span>;
    case "letter":
      return (
        <span className="sy-mark sy-letter" style={tone}>
          {byId.get(other)!.letter}
        </span>
      );
    case "corner":
      return <span className="sy-mark sy-corner" style={tone} />;
    case "edge":
      return <span className="sy-mark sy-edge" style={tone} />;
    case "rings":
      return (
        <span className="sy-mark sy-circle is-rings">
          <Rings />
        </span>
      );
    case "word":
      return <span className="sy-mark sy-word">also</span>;
  }
}

const MARKS: Array<{ id: Mark; name: string; idea: string }> = [
  {
    id: "layers",
    name: "stacked layers",
    idea: "as it is now: a white circle with a small stack in pink. reads as 'more than one thing'.",
  },
  {
    id: "rings",
    name: "two rings",
    idea: "two overlapping rings, like a venn: on two events at once. a little friendlier than the stack.",
  },
  {
    id: "calendar",
    name: "a calendar",
    idea: "a tiny calendar: 'something else is on their calendar'. the plainest to read, a bit literal.",
  },
  {
    id: "dot",
    name: "a dot in the other event's pink",
    idea: "only a small dot, in the pink the other event wears. the quietest; the color hints which event before you open it.",
  },
  {
    id: "count",
    name: "+1",
    idea: "a count of how many other events they're on that day. says 'more' at a glance, and how many.",
  },
  {
    id: "letter",
    name: "the other event's letter",
    idea: "the other event's first letter in its pink, 'h' for harbor house. tells you which without opening it.",
  },
  {
    id: "corner",
    name: "a folded corner",
    idea: "the square's corner folds over in the other event's pink, like a page marked. no icon at all; it's part of the square.",
  },
  {
    id: "edge",
    name: "a stripe down the side",
    idea: "a thin strip of the other event's pink down the square's right edge. very quiet, and reads as 'there's more beside this'.",
  },
  {
    id: "word",
    name: "the word 'also'",
    idea: "a tiny pill that just says 'also'. no symbol to learn; it says what it means.",
  },
];

function MarkStudy() {
  const day = "2026-12-07";
  const rows = [homeShifts("Cara", day)[0]!, homeShifts("Nina", day)[0]!];
  return (
    <div className="sy-grid" style={STUDIO_VARS}>
      {MARKS.map((mark, index) => (
        <section key={mark.id} className="sy-card">
          <p className="summary-study-name">
            <span>{index + 1}</span> {mark.name}
          </p>
          <div className="sy-squares">
            {rows.map((row) => {
              const other = awayShifts(row.person, day)[0]!;
              return (
                <div key={row.id} className="sy-slot">
                  <small className="sy-who">{row.person.toLowerCase()}</small>
                  <span className="sy-wrap">
                    <span className="studio-roster-shift sy-shift">
                      <b>{span(row)}</b>
                      <small>{hrs(hoursIn([row]))}</small>
                    </span>
                    <MarkOn mark={mark.id} other={other.production} />
                  </span>
                </div>
              );
            })}
          </div>
          <p className="summary-study-idea">{mark.idea}</p>
        </section>
      ))}
      <section className="sy-card sy-card-open">
        <p className="summary-study-name">opened, any of them</p>
        <span className="studio-also-on-card sy-open">
          <p>nina is also on</p>
          <span>
            <b>harbor house winter supper</b>
            <small>12/7 5p–10p</small>
          </span>
        </span>
        <p className="summary-study-idea">
          hover on a computer, tap on a phone: the same small card.
        </p>
      </section>
    </div>
  );
}

/* ------------------------------------------------------------------ round five: other events, on a production's schedule */

type Elsewhere = "now" | "ghost" | "day-bar" | "row-under" | "with-name" | "picker";

/** this study is lumen's own schedule: its days, its crew, and their shifts on other events */
const HOME = "lumen";
const HOME_DAYS = Object.keys(byId.get(HOME)!.days).sort();
const HOME_CREW = ["Cara", "Nina", "Maya", "Theo"];
const homeShifts = (person: string, day: string) =>
  shiftsOf((row) => row.production === HOME && row.person === person && row.day === day);
const awayShifts = (person: string, day?: string) =>
  shiftsOf((row) => row.production !== HOME && row.person === person && (!day || row.day === day));
/** how long two shifts run at the same time, in hours */
const overlapHours = (a: Shift, b: Shift) => {
  const [a1, a2] = spanMinutes(a);
  const [b1, b2] = spanMinutes(b);
  return Math.max(0, Math.min(a2, b2) - Math.max(a1, b1)) / 60;
};
const sameTime = (row: Shift) =>
  awayShifts(row.person, row.day).filter((other) => overlapHours(row, other) > 0);

/** a day as a thin bar, 7am to midnight, with shifts laid on it */
function DayBar({ rows, home }: { rows: Shift[]; home?: Shift }) {
  const from = 7 * 60;
  const to = 24 * 60;
  const pct = (value: number) => ((Math.min(Math.max(value, from), to) - from) / (to - from)) * 100;
  return (
    <span className="rf-bar" aria-hidden="true">
      {rows.map((row) => {
        const [a, b] = spanMinutes(row);
        return (
          <i
            key={row.id}
            className={cn(row === home && "is-home", row.id.startsWith("p-") && "is-proposed")}
            style={{
              ...rosterTone(row.production),
              left: `${pct(a)}%`,
              width: `${pct(b) - pct(a)}%`,
            }}
          />
        );
      })}
    </span>
  );
}

function ElsewhereStudy({ show }: { show: Elsewhere }) {
  if (show === "picker") return <PickerStudy />;
  return (
    <div className="ss-card rs-card" style={STUDIO_VARS}>
      <div className="rf-head">
        <p className="rf-title">schedule</p>
        <span className="rf-sub">lumen studio: live + labs</span>
      </div>
      <div className="studio-roster-wrap">
        <table className="studio-roster rf-table">
          <thead>
            <tr>
              <th scope="col">who</th>
              {HOME_DAYS.map((day) => (
                <th key={day} scope="col">
                  {dayName(day)}
                </th>
              ))}
              <th scope="col">hours</th>
            </tr>
          </thead>
          <tbody>
            {HOME_CREW.map((person) => {
              const mine = SHIFTS.filter((row) => row.production === HOME && row.person === person);
              const away = awayShifts(person).filter((row) => WEEK.includes(row.day));
              return (
                <Fragment key={person}>
                  <tr className={cn(show === "row-under" && away.length && "rf-has-under")}>
                    <th scope="row">
                      <span className="studio-schedule-who">
                        <i aria-hidden="true">{person.charAt(0).toLowerCase()}</i>
                        {person}
                      </span>
                      {show === "with-name" && away.length ? (
                        <span className="rf-name-also">
                          {[...new Set(away.map((row) => row.production))].map((id) => (
                            <span key={id} style={rosterTone(id)}>
                              <i aria-hidden="true" />
                              {byId.get(id)!.short}{" "}
                              <small>
                                {[
                                  ...new Set(
                                    away
                                      .filter((row) => row.production === id)
                                      .map((row) => row.day)
                                      .sort(),
                                  ),
                                ]
                                  .map((day) => dayName(day).split(" ")[0])
                                  .join(", ")}
                              </small>
                            </span>
                          ))}
                        </span>
                      ) : null}
                    </th>
                    {HOME_DAYS.map((day) => {
                      const theirs = homeShifts(person, day);
                      const others = awayShifts(person, day);
                      return (
                        <td key={day}>
                          {theirs.map((row) => {
                            const overlap = sameTime(row);
                            const hoursOver = overlap.reduce(
                              (sum, other) => sum + overlapHours(row, other),
                              0,
                            );
                            return (
                              <span
                                key={row.id}
                                className={cn(
                                  "studio-roster-shift rf-shift",
                                  show === "now" && overlap.length && "is-clash",
                                  show !== "now" && overlap.length && "rf-overlaps",
                                )}
                              >
                                <b>{span(row)}</b>
                                <small>
                                  {show === "now" && overlap.length ? "clash" : hrs(hoursIn([row]))}
                                </small>
                                {show === "day-bar" ? (
                                  <DayBar rows={[row, ...others]} home={row} />
                                ) : null}
                                {show !== "now" && overlap.length ? (
                                  <small className="rf-overlap-note">
                                    {show === "with-name" ? (
                                      <i className="rf-dot" aria-hidden="true" />
                                    ) : null}
                                    overlaps {hrs(hoursOver)}
                                  </small>
                                ) : null}
                              </span>
                            );
                          })}
                          {!theirs.length ? (
                            <span className="studio-roster-empty rs-add">+</span>
                          ) : null}
                          {show === "now"
                            ? others.map((other) => (
                                <span
                                  key={other.id}
                                  className={cn(
                                    "studio-roster-away",
                                    theirs.some((mine) => overlapHours(mine, other) > 0) &&
                                      "is-clash",
                                  )}
                                >
                                  {byId.get(other.production)!.short} · {span(other)}
                                </span>
                              ))
                            : null}
                          {show === "ghost"
                            ? others.map((other) => (
                                <span
                                  key={other.id}
                                  className="rf-ghost"
                                  style={rosterTone(other.production)}
                                >
                                  <small>also on</small>
                                  <b>{byId.get(other.production)!.short}</b>
                                  <small>{span(other)}</small>
                                </span>
                              ))
                            : null}
                          {show === "day-bar" && others.length && !theirs.length ? (
                            <span className="rf-bar-alone">
                              <DayBar rows={others} />
                              <small>
                                {others
                                  .map((other) => byId.get(other.production)!.short)
                                  .join(", ")}
                              </small>
                            </span>
                          ) : null}
                          {show === "day-bar" && others.length && theirs.length ? (
                            <small className="rf-bar-key">
                              +{" "}
                              {others.map((other) => byId.get(other.production)!.short).join(", ")}
                            </small>
                          ) : null}
                        </td>
                      );
                    })}
                    <td className="is-total">{mine.length ? hrs(hoursIn(mine)) : "—"}</td>
                  </tr>
                  {show === "row-under" && away.length ? (
                    <tr key={`${person}-away`} className="rf-under">
                      <th scope="row">elsewhere</th>
                      {HOME_DAYS.map((day) => (
                        <td key={day}>
                          {awayShifts(person, day).map((other) => (
                            <span
                              key={other.id}
                              className={cn(
                                "rf-under-pill",
                                homeShifts(person, day).some(
                                  (mine) => overlapHours(mine, other) > 0,
                                ) && "is-over",
                              )}
                              style={rosterTone(other.production)}
                            >
                              {byId.get(other.production)!.short} · {span(other)}
                            </span>
                          ))}
                        </td>
                      ))}
                      <td />
                    </tr>
                  ) : null}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/** the shift dialog's "who", for a shift on monday 6p–11p: everyone's other events that day */
function PickerStudy() {
  const day = "2026-12-07";
  const proposed: Shift = {
    id: "proposed",
    production: HOME,
    person: "",
    day,
    starts: "18:00",
    ends: "23:00",
    role: "",
  };
  return (
    <div className="ss-card rs-card rf-picker" style={STUDIO_VARS}>
      <p className="rf-title">add a shift · lumen studio, monday 12/7, 6p–11p</p>
      <p className="summary-study-label">who</p>
      <div className="rf-picks">
        {HOME_CREW.concat("Sukii").map((person) => {
          const others = awayShifts(person, day);
          const mine = homeShifts(person, day);
          const over = others.filter((other) => overlapHours({ ...proposed, person }, other) > 0);
          return (
            <div key={person} className={cn("rf-pick", person === "Nina" && "is-on")}>
              <span className="studio-schedule-who">
                <i aria-hidden="true">{person.charAt(0).toLowerCase()}</i>
                {person}
              </span>
              <DayBar rows={[...mine, ...others, { ...proposed, person, id: `p-${person}` }]} />
              <small className={cn("rf-pick-words", over.length && "is-over")}>
                {over.length
                  ? `on ${over.map((other) => `${byId.get(other.production)!.short} ${span(other)}`).join(", ")} · overlaps ${hrs(
                      over.reduce(
                        (sum, other) => sum + overlapHours({ ...proposed, person }, other),
                        0,
                      ),
                    )}`
                  : others.length
                    ? `on ${others.map((other) => `${byId.get(other.production)!.short} ${span(other)}`).join(", ")} · free then`
                    : mine.length
                      ? `on lumen ${mine.map(span).join(", ")} · free then`
                      : "free all day"}
              </small>
            </div>
          );
        })}
      </div>
      <p className="rf-picker-key">
        <i className="is-proposed" aria-hidden="true" /> this shift
        <i style={rosterTone("lumen")} aria-hidden="true" /> lumen
        <i style={rosterTone("harbor")} aria-hidden="true" /> harbor house
      </p>
    </div>
  );
}

const ELSEWHERES: Array<{ id: Elsewhere; name: string; idea: string }> = [
  {
    id: "now",
    name: "as it is now",
    idea: "a shift that runs over another event's is outlined in pink and says 'clash', and the other event is a small line under the day.",
  },
  {
    id: "ghost",
    name: "their other events, faint in the same square",
    idea: "each day shows what else they're on as a soft dashed square in that event's pink: 'also on harbor house, 5p–10p'. a shift here that runs into it says how much: 'overlaps 3 hrs'.",
  },
  {
    id: "day-bar",
    name: "a little day bar",
    idea: "each shift carries a thin bar of the day, 7am to midnight: this shift in lumen's pink, their other events in theirs. you see at once whether they meet, and by how much.",
  },
  {
    id: "row-under",
    name: "an 'elsewhere' row under each person",
    idea: "anyone on another event gets a quiet second row under their name, lined up with the days. this production's shifts stay as they are; the other events sit just below.",
  },
  {
    id: "with-name",
    name: "with their name",
    idea: "beside each name, the other events they're on this week and which days ('harbor house mon'). the squares only note an overlap, softly.",
  },
  {
    id: "picker",
    name: "while picking who",
    idea: "when adding a shift, each person in 'who' shows their day as a bar: the shift you're adding, outlined, against everything else they're on, with the words 'on harbor house 5p–10p · overlaps 4 hrs' or 'free then'.",
  },
];

/* ------------------------------------------------------------------ round four: the roster, and the event */

type EventShow = "key" | "name-top" | "band" | "letter" | "name-under" | "day-heads";

/** the real tab's five pinks, by production */
const ROSTER_PINK: Record<string, { fill: string; mark: string }> = {
  lumen: { fill: "#FDC3D1", mark: "#FB8CAC" },
  harbor: { fill: "#FDA8BF", mark: "#FF5C89" },
  noor: { fill: "#FB8CAC", mark: "#E8457A" },
};
const rosterTone = (production: string) =>
  ({
    "--prod-fill": ROSTER_PINK[production]!.fill,
    "--prod-tint": ROSTER_PINK[production]!.mark,
  }) as CSSProperties;
const hoursIn = (rows: Shift[]) =>
  Math.round(
    rows.reduce((sum, row) => {
      const [from, to] = spanMinutes(row);
      return sum + (to - from) / 60;
    }, 0) * 100,
  ) / 100;
const hrs = (value: number) => `${value} ${value === 1 ? "hr" : "hrs"}`;

/** the studio's own variables, which the real roster reads, for this page outside the studio */
const STUDIO_VARS = {
  "--auth-ink": "#24221f",
  "--auth-muted": "rgba(36, 34, 31, 0.56)",
  "--studio-veil-line": "rgba(36, 34, 31, 0.08)",
} as CSSProperties;

function RosterStudy({ show }: { show: EventShow }) {
  const total = hoursIn(SHIFTS);
  return (
    <div className="ss-card rs-card" style={STUDIO_VARS}>
      <WeekHead />
      {show === "key" || show === "letter" ? (
        <div className="studio-crew-key">
          {PRODUCTIONS.map((row) => (
            <span key={row.id} style={rosterTone(row.id)}>
              {show === "letter" ? (
                <b className="rs-letter is-key">{row.letter}</b>
              ) : (
                <i aria-hidden="true" />
              )}
              {row.name.toLowerCase()}
            </span>
          ))}
        </div>
      ) : null}
      <div className="studio-roster-wrap">
        <table className="studio-roster studio-crew-table rs-table">
          <thead>
            <tr>
              <th scope="col">who</th>
              {WEEK.map((day) => (
                <th key={day} scope="col" className={cn(day === TODAY && "is-today")}>
                  {dayName(day)}
                  {show === "day-heads" ? (
                    <span className="rs-day-events">
                      {onDay(day).map((row) => (
                        <span key={row.id} style={rosterTone(row.id)}>
                          <i aria-hidden="true" />
                          {row.short}
                        </span>
                      ))}
                    </span>
                  ) : null}
                </th>
              ))}
              <th scope="col">hours</th>
            </tr>
          </thead>
          <tbody>
            {PEOPLE.map((person) => {
              const theirs = SHIFTS.filter((row) => row.person === person);
              return (
                <tr key={person}>
                  <th scope="row">
                    <span className="studio-schedule-who">
                      <i aria-hidden="true">{person.charAt(0).toLowerCase()}</i>
                      {person}
                    </span>
                  </th>
                  {WEEK.map((day) => {
                    const onIt = shiftsOf((row) => row.person === person && row.day === day);
                    return (
                      <td key={day}>
                        {onIt.map((row) => {
                          const clash = CLASHING.has(row.id);
                          const production = byId.get(row.production)!;
                          return (
                            <button
                              key={row.id}
                              type="button"
                              className={cn(
                                "studio-roster-shift",
                                clash && "is-clash",
                                `rs-${show}`,
                              )}
                              style={rosterTone(row.production)}
                              title={`${production.name} · ${row.role} · ${placeOf(row)}`}
                            >
                              {show === "name-top" ? (
                                <small className="rs-event">{production.short}</small>
                              ) : null}
                              {show === "band" ? (
                                <small className="rs-band">{production.short}</small>
                              ) : null}
                              {show === "letter" ? (
                                <b className="rs-letter">{production.letter}</b>
                              ) : null}
                              <b>{span(row)}</b>
                              <small>{clash ? "clash" : hrs(hoursIn([row]))}</small>
                              {show === "name-under" ? (
                                <small className="rs-event is-under">{production.short}</small>
                              ) : null}
                            </button>
                          );
                        })}
                        {!onIt.length && onDay(day).length ? (
                          <span className="studio-roster-empty rs-add" aria-hidden="true">
                            +
                          </span>
                        ) : null}
                      </td>
                    );
                  })}
                  <td className="is-total">{theirs.length ? hrs(hoursIn(theirs)) : "—"}</td>
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row">each day</th>
              {WEEK.map((day) => {
                const value = hoursIn(SHIFTS.filter((row) => row.day === day));
                return <td key={day}>{value ? hrs(value) : "—"}</td>;
              })}
              <td className="is-total">{hrs(total)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  );
}

const EVENT_SHOWS: Array<{ id: EventShow; name: string; idea: string }> = [
  {
    id: "key",
    name: "as it is: color + a key",
    idea: "each square in its production's pink, named once in the key above. the cleanest squares, but you match the pink to the key.",
  },
  {
    id: "name-top",
    name: "the event's name on top",
    idea: "a small line above the hours names the event in each square. nothing to match, and the squares stay quiet.",
  },
  {
    id: "band",
    name: "a band across the top",
    idea: "the event's name on a strip of its deeper pink across the top of the square, as on the calendar you picked. the event reads first.",
  },
  {
    id: "letter",
    name: "a letter in the corner",
    idea: "a small letter square in the corner of each shift (l, h, n), matched in the key. compact, but you learn the letters.",
  },
  {
    id: "name-under",
    name: "the event's name underneath",
    idea: "the hours first, as on a production's schedule, with the event named last under the length. the time reads first, the event right after.",
  },
  {
    id: "day-heads",
    name: "the events in the day's heading",
    idea: "each day's heading lists what runs that day, in its pinks, so the squares stay as plain as a production's schedule and the color ties them up.",
  },
];

/* ------------------------------------------------------------------ round three: what a shift says */

type Say = "now" | "who-role" | "time-first" | "tags" | "production-first" | "one-line";

/** the production's letter, as a small square in its own pink */
function Mark({ production }: { production: string }) {
  return (
    <span className="cs-mark" aria-hidden="true">
      {byId.get(production)?.letter}
    </span>
  );
}

/** what one shift says, six ways */
function ShiftWords({ row, say }: { row: Shift; say: Say }) {
  const production = byId.get(row.production)!;
  const place = placeOf(row);
  const person = row.person.toLowerCase();
  switch (say) {
    case "now":
      return (
        <>
          <b>{person}</b>
          <small className="is-what">{production.short}</small>
          <small>{span(row)}</small>
          <small className="is-role">{row.role}</small>
          <small>{place}</small>
        </>
      );
    case "who-role":
      return (
        <>
          <b>
            {person}
            <em> · {row.role}</em>
          </b>
          <small>{span(row)}</small>
          <small className="cs-place">
            <MapPin aria-hidden="true" strokeWidth={1.75} />
            <span>{place}</span>
          </small>
          <small className="cs-foot">
            <Mark production={row.production} />
            {production.short}
          </small>
        </>
      );
    case "time-first":
      return (
        <>
          <small className="cs-time">{span(row)}</small>
          <b>{person}</b>
          <small className="is-role">
            {row.role} · {place}
          </small>
          <small>{production.short}</small>
        </>
      );
    case "tags":
      return (
        <>
          <b>
            <i className="cs-initial" aria-hidden="true">
              {person.charAt(0)}
            </i>
            {person}
          </b>
          <span className="cs-tags">
            <span className="cs-tag is-role">{row.role}</span>
            <span className="cs-tag">
              <MapPin aria-hidden="true" strokeWidth={1.75} />
              {place}
            </span>
            <span className="cs-tag">
              <Clock aria-hidden="true" strokeWidth={1.75} />
              {span(row)}
            </span>
          </span>
        </>
      );
    case "production-first":
      return (
        <>
          <small className="cs-band">{production.short}</small>
          <b>{person}</b>
          <small className="is-role">{row.role}</small>
          <small>{span(row)}</small>
          <small className="cs-place">
            <MapPin aria-hidden="true" strokeWidth={1.75} />
            <span>{place}</span>
          </small>
        </>
      );
    case "one-line":
      return (
        <>
          <b className="cs-line">
            {person}{" "}
            <em>
              · {row.role} · {place}
            </em>
          </b>
          <small>{span(row)}</small>
        </>
      );
  }
}

function SayCalendar({ say }: { say: Say }) {
  const hours = Array.from(
    { length: (CAL_TO - CAL_FROM) / 60 + 1 },
    (_, index) => CAL_FROM + index * 60,
  );
  const height = calAt(CAL_TO);
  return (
    <div className="ss-card">
      <WeekHead />
      <div className="cs-key">
        <span className="cs-key-person is-all">everyone</span>
        {PEOPLE.map((person) => (
          <span key={person} className="cs-key-person">
            <i aria-hidden="true">{person.charAt(0).toLowerCase()}</i>
            {person.toLowerCase()}
          </span>
        ))}
      </div>
      <div className="ss-scroll">
        <div className="cs-cal" style={{ "--cs-hour": `${CAL_HOUR}px` } as CSSProperties}>
          <span />
          {WEEK.map((day) => (
            <p key={day} className={cn("cs-day", day === TODAY && "is-today")}>
              <span>{dayName(day)}</span>
            </p>
          ))}
          <div className="cs-clock" style={{ height }}>
            {hours.map((value) => (
              <span key={value} style={{ top: calAt(value) }}>
                {hourName(value)}
              </span>
            ))}
          </div>
          {WEEK.map((day) => (
            <div key={day} className={cn("cs-col", day === TODAY && "is-today")} style={{ height }}>
              {layoutDay(shiftsOf((row) => row.day === day)).map(
                ({ row, from, to, left, width, depth }) => (
                  <span
                    key={row.id}
                    className={cn("cs-shift", `say-${say}`, CLASHING.has(row.id) && "is-clash")}
                    title={`${row.person} · ${byId.get(row.production)?.name} · ${span(row)} · ${row.role} · ${placeOf(row)}`}
                    style={{
                      ...tone(row.production),
                      top: calAt(from) + 1,
                      height: calAt(to) - calAt(from) - 2,
                      left: `${left}%`,
                      width: `calc(${width}% - 3px)`,
                      zIndex: 2 + depth,
                    }}
                  >
                    <ShiftWords row={row} say={say} />
                  </span>
                ),
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

const SAYS: Array<{ id: Say; name: string; idea: string }> = [
  {
    id: "now",
    name: "as it is now",
    idea: "whose, the production, the hours, the role, the place: a line each, in that order.",
  },
  {
    id: "who-role",
    name: "who + role first",
    idea: "whose shift and what they're doing on one line, so the level of support reads first. then the hours, the place with a pin, and the production last with its letter.",
  },
  {
    id: "time-first",
    name: "time first",
    idea: "the way a calendar app reads: the hours small on top, the name below, then role and place together on one line, and the production last.",
  },
  {
    id: "tags",
    name: "tags",
    idea: "the name with its initial, then the role, the place, and the hours as soft pills. the production is the shift's own pink.",
  },
  {
    id: "production-first",
    name: "production on top",
    idea: "a band across the top names the production, like a label, then whose, the role, the hours, and the place.",
  },
  {
    id: "one-line",
    name: "one line",
    idea: "everything that matters in one line, 'cara · lead · studio', with the hours under it. the quietest, and it fits even a short shift.",
  },
];

const CALENDARS: Array<{ id: CalVariant; name: string; idea: string }> = [
  {
    id: "built",
    name: "as it is now",
    idea: "each shift colored by its production: whose, the production, the hours, the role, and where. later starts step over earlier ones; shared starts sit side by side.",
  },
  {
    id: "people",
    name: "colored by person",
    idea: "each person keeps their own pink all week, so cara's day reads as one color down the calendar. the production is the second line; a clash is outlined.",
  },
  {
    id: "lanes",
    name: "a lane for each person",
    idea: "every day is split into the same five thin lanes, one per person, in the same order. scan down one lane for someone's week; an empty lane is someone free. the details are on hover.",
  },
  {
    id: "quiet",
    name: "quiet blocks",
    idea: "only whose and when on each shift, the rest on hover. the calmest, and the easiest to scan for gaps and pile-ups.",
  },
  {
    id: "hours",
    name: "event hours alongside",
    idea: "a thin strip down each day marks the production's own hours, in its pink, with the shifts beside it. you can see at a glance whether the crew covers the event from load-in to breakdown, and any gap shows.",
  },
];

/* ------------------------------------------------------------------ the page */

function ScheduleStudies() {
  const [layout, setLayout] = useState(LAYOUTS[0]!.id);
  const [scheme, setScheme] = useState(SCHEMES[0]!.id);
  const chosenLayout = LAYOUTS.find((row) => row.id === layout)!;
  const chosenScheme = SCHEMES.find((row) => row.id === scheme)!;
  return (
    <main className="client-packet schedule-studies">
      <div className="summary-studies-wrap">
        <Wordmark tone="ink" className="client-packet-mark" />
        <p className="pay-studies-idea">
          the studio&apos;s production schedule, with the same sample week: lumen&apos;s five days,
          a supper on monday, and an engagement on thursday. nina is double-booked twice. round
          three is what each shift says on the calendar as it is; round two is five takes on the one
          calendar; round one is where it started. only on this computer.
        </p>

        <p className="summary-study-label ss-round">
          round seven · how the +1 looks, seven ways, in the same corner
        </p>
        <CountStudy />

        <p className="summary-study-label ss-round">
          round six · the mark for &ldquo;also on&rdquo;, nine ways
        </p>
        <MarkStudy />

        <p className="summary-study-label ss-round">
          round five · a production&apos;s own schedule, six ways to see someone&apos;s other events
        </p>
        <div className="cs-list">
          {ELSEWHERES.map((row, index) => (
            <section
              key={row.id}
              className="ss-stage is-small"
              style={SCHEMES[0]!.vars as CSSProperties}
              aria-label={row.name}
            >
              <header className="cs-head">
                <p className="summary-study-name">
                  <span>{index + 1}</span> {row.name}
                </p>
                <p className="summary-study-idea">{row.idea}</p>
              </header>
              <ElsewhereStudy show={row.id} />
            </section>
          ))}
        </div>

        <p className="summary-study-label ss-round">
          round four · the roster, six ways to see the event someone&apos;s working
        </p>
        <div className="cs-list">
          {EVENT_SHOWS.map((row, index) => (
            <section
              key={row.id}
              className="ss-stage is-small"
              style={SCHEMES[0]!.vars as CSSProperties}
              aria-label={row.name}
            >
              <header className="cs-head">
                <p className="summary-study-name">
                  <span>{index + 1}</span> {row.name}
                </p>
                <p className="summary-study-idea">{row.idea}</p>
              </header>
              <RosterStudy show={row.id} />
            </section>
          ))}
        </div>

        <p className="summary-study-label ss-round">
          round three · the calendar as it is, six ways a shift could read
        </p>
        <div className="cs-list">
          {SAYS.map((row, index) => (
            <section
              key={row.id}
              className="ss-stage is-small"
              style={SCHEMES[0]!.vars as CSSProperties}
              aria-label={row.name}
            >
              <header className="cs-head">
                <p className="summary-study-name">
                  <span>{index + 1}</span> {row.name}
                </p>
                <p className="summary-study-idea">{row.idea}</p>
              </header>
              <SayCalendar say={row.id} />
            </section>
          ))}
        </div>

        <p className="summary-study-label ss-round">round two · one calendar, in five pinks</p>
        <div className="cs-list">
          {CALENDARS.map((row, index) => (
            <section
              key={row.id}
              className="ss-stage is-small"
              style={SCHEMES[0]!.vars as CSSProperties}
              aria-label={row.name}
            >
              <header className="cs-head">
                <p className="summary-study-name">
                  <span>{String.fromCharCode(97 + index)}</span> {row.name}
                </p>
                <p className="summary-study-idea">{row.idea}</p>
              </header>
              <OneCalendar variant={row.id} />
            </section>
          ))}
        </div>

        <p className="summary-study-label ss-round">round one · five layouts, three schemes</p>
        <div className="ss-palette" aria-label="the palette">
          {PALETTE.map((color) => (
            <span key={color.hex} style={{ background: color.hex }}>
              <b>{color.name}</b>
              <small>{color.hex}</small>
            </span>
          ))}
        </div>

        <div className="ss-controls">
          <div>
            <p className="summary-study-label">layout</p>
            <div className="ss-pills" role="tablist" aria-label="layout">
              {LAYOUTS.map((row, index) => (
                <button
                  key={row.id}
                  type="button"
                  role="tab"
                  aria-selected={row.id === layout}
                  className={cn(row.id === layout && "is-on")}
                  onClick={() => setLayout(row.id)}
                >
                  <span>{index + 1}</span> {row.name}
                </button>
              ))}
            </div>
            <p className="summary-study-idea">{chosenLayout.idea}</p>
          </div>
          <div>
            <p className="summary-study-label">color</p>
            <div className="ss-pills" role="tablist" aria-label="color">
              {SCHEMES.map((row) => (
                <button
                  key={row.id}
                  type="button"
                  role="tab"
                  aria-selected={row.id === scheme}
                  className={cn(row.id === scheme && "is-on")}
                  onClick={() => setScheme(row.id)}
                >
                  <i
                    aria-hidden="true"
                    style={{
                      background: `linear-gradient(90deg, ${row.vars["--ss-room"]} 0 33%, ${row.vars["--ss-p2"]} 33% 66%, ${row.vars["--ss-clash"]} 66%)`,
                    }}
                  />
                  {row.name}
                </button>
              ))}
            </div>
            <p className="summary-study-idea">{chosenScheme.idea}</p>
          </div>
        </div>

        <section
          className="ss-stage"
          style={chosenScheme.vars as CSSProperties}
          aria-label={`${chosenLayout.name} in ${chosenScheme.name}`}
        >
          <div className="ss-stage-head">
            <p className="ss-kicker">the book</p>
            <h2>schedule</h2>
            <div className="ss-tabs">
              <span>
                appointments <small>35</small>
              </span>
              <span className="is-on">
                productions <small>3</small>
              </span>
            </div>
          </div>
          {chosenLayout.render()}
        </section>

        <p className="summary-study-label ss-all-label">{chosenLayout.name}, in the other two</p>
        <div className="ss-others">
          {SCHEMES.filter((row) => row.id !== scheme).map((row) => (
            <section
              key={row.id}
              className="ss-stage is-small"
              style={row.vars as CSSProperties}
              aria-label={`${chosenLayout.name} in ${row.name}`}
            >
              <button type="button" className="ss-stage-pick" onClick={() => setScheme(row.id)}>
                {row.name}
              </button>
              {chosenLayout.render()}
            </section>
          ))}
        </div>
      </div>
    </main>
  );
}
