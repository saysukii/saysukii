import { renderSaySukiiEmail } from "@/lib/os/email-layout";
import { formatMoneyExact } from "@/lib/money";
import {
  hoursLabel,
  hoursSummary,
  rateLabel,
  shiftSpan,
  shortDayLabel,
  type ScheduleChange,
} from "@/lib/os/production";

/**
 * The one email the team gets: their invitation into the studio, sent when sukii first shares a
 * production they're on (or from the gang, for an admin). It only opens the door; their schedule,
 * shifts, and tasks wait for them inside, where a short tour shows them around.
 */
export function teamInviteHtml(input: {
  link: string;
  role: "admin" | "team";
  invitedBy?: string | null;
  /** their first name, as sukii added them */
  given?: string | null;
  /** the production that brought them in, when it came from sharing one */
  projectName?: string | null;
  /** their shifts on that production, so they know when they're on before they've joined */
  shifts?: Array<{ day: string; starts: string; ends: string; location: string }>;
  /** the link that adds their shifts to the calendar on whatever device opens it */
  calendarUrl?: string | null;
  origin?: string;
}) {
  const who = input.invitedBy?.trim().split(/\s+/)[0]?.toLowerCase();
  const given = input.given?.trim().split(/\s+/)[0]?.toLowerCase();
  const from = who || "sukii";
  return renderSaySukiiEmail({
    eyebrow: "the say sukii gang",
    headline: "you're invited to the studio",
    body: [
      `${given ? `hi ${given}, ` : ""}${
        input.projectName
          ? `${from} shared the production: {i}${input.projectName}{/i}.`
          : input.role === "admin"
            ? `${from} is sharing the keys to the online studio.`
            : `${from} added you to the say sukii studio.`
      } open the link to create your account, then we'll show you around.`,
      // an admin's letter is just those words; the team's says how long the link is good
      ...(input.role === "admin" && !input.projectName
        ? []
        : ["the link is good for two weeks, until your account is made."]),
    ].join("\n\n"),
    ...(input.shifts?.length ? { facts: scheduleFacts(input.shifts) } : {}),
    ...(input.shifts?.length && input.calendarUrl
      ? { factsLink: { label: "add to your calendar", url: input.calendarUrl } }
      : {}),
    button: { label: "create your account", url: input.link },
    note: "not expecting this? you can let it be. nothing happens until the link is opened.",
    ...(input.origin ? { origin: input.origin } : {}),
  });
}

/**
 * The hours for payroll, to the studio: each person's scheduled hours on a production, at their
 * rate, and the total. The spreadsheet rides along for google sheets.
 */
export function hoursSummaryHtml(input: {
  projectName: string;
  range: string;
  url: string;
  summary: ReturnType<typeof hoursSummary>;
  origin?: string;
}) {
  const { summary } = input;
  const money = (cents: number | null) => (cents == null ? "no rate yet" : formatMoneyExact(cents));
  return renderSaySukiiEmail({
    eyebrow: "hours",
    headline: `the hours for ${input.projectName}`,
    body: [
      `${input.projectName}${input.range ? ` (${input.range})` : ""}: ${hoursLabel(summary.hours)} across ${summary.people.length} ${summary.people.length === 1 ? "person" : "people"}${summary.pay_cents != null ? `, ${formatMoneyExact(summary.pay_cents)} in all` : ""}.`,
      "paid on the scheduled hours. the spreadsheet is attached, ready for google sheets.",
    ].join("\n\n"),
    facts: summary.people.map((person) => ({
      label: `${person.name.split(/\s+/)[0]} · ${person.shifts.length} ${person.shifts.length === 1 ? "shift" : "shifts"}`,
      value: [
        hoursLabel(person.hours),
        person.rate ? rateLabel(person.rate) : "",
        money(person.pay_cents),
      ]
        .filter(Boolean)
        .join(" · "),
    })),
    button: { label: "open the schedule", url: input.url },
    ...(input.origin ? { origin: input.origin } : {}),
  });
}

/** a shift as the first email lists it: the date, then the hours @ where, nothing else */
export function scheduleFacts(
  shifts: Array<{ day: string; starts: string; ends: string; location: string }>,
) {
  return shifts.map((shift) => ({
    label: shortDayLabel(shift.day),
    // "2:00pm – 10:00pm @ studio"
    value: [shiftSpan(shift.starts, shift.ends), shift.location]
      .filter((part) => part?.trim())
      .join(" @ "),
  }));
}

/** a member's first email for a production: their schedule, each shift's date, hours, and place */
export type ScheduleLetter = {
  projectName: string;
  /** their first name, as they go by in the studio */
  given?: string | null;
  sharedBy?: string | null;
  shifts: Array<{ day: string; starts: string; ends: string; location: string }>;
  /** the link that adds their shifts to the calendar on whatever device opens it */
  calendarUrl?: string | null;
  url: string;
  origin?: string;
};

/** the subject a member's first schedule goes out under */
export function scheduleLetterSubject(letter: Pick<ScheduleLetter, "projectName">) {
  return `you're on for ${letter.projectName}`;
}

/**
 * A member's schedule for a production, the first time sukii shares it with them: the opening
 * line, then each shift. Someone not in the studio yet gets the same schedule in their invitation.
 */
export function scheduleLetterHtml(letter: ScheduleLetter) {
  const given = firstWord(letter.given);
  const from = firstWord(letter.sharedBy) || "sukii";
  return renderSaySukiiEmail({
    eyebrow: "the say sukii gang",
    headline: "your schedule is live",
    body: `${given ? `hi ${given}, ` : ""}${from} shared {i}${letter.projectName}{/i} with you.`,
    facts: scheduleFacts(letter.shifts),
    ...(letter.calendarUrl && letter.shifts.length
      ? { factsLink: { label: "add to your calendar", url: letter.calendarUrl } }
      : {}),
    button: { label: "open the production", url: letter.url },
    note: "your shifts are always on the today page in the studio.",
    ...(letter.origin ? { origin: letter.origin } : {}),
  });
}

/** an update to a member's schedule: what they were sent, set against what's there now */
export type ScheduleChangeLetter = {
  projectName: string;
  given?: string | null;
  sharedBy?: string | null;
  changes: ScheduleChange[];
  /** something of theirs was taken off (a change too, though the email doesn't list it) */
  takenOff?: boolean;
  url: string;
  origin?: string;
};

export function scheduleChangeSubject(letter: Pick<ScheduleChangeLetter, "projectName">) {
  return `your schedule changed: ${letter.projectName}`;
}

/**
 * When sukii shares updates: only what's new for someone, in the same style as their first email.
 * Each new or changed shift as it stands now; nothing crossed out, nothing unchanged repeated.
 */
export function scheduleChangeHtml(letter: ScheduleChangeLetter) {
  const given = firstWord(letter.given);
  const from = firstWord(letter.sharedBy) || "sukii";
  const fresh = letter.changes.flatMap((change) =>
    change.kind === "new" || change.kind === "changed" ? [change.now] : [],
  );
  return renderSaySukiiEmail({
    eyebrow: "the say sukii gang",
    headline: "your schedule changed",
    body: `${given ? `hi ${given}, ` : ""}${from} made changes to your schedule for\n{i}${letter.projectName}{/i}.`,
    facts: scheduleFacts(fresh),
    button: { label: "open the production", url: letter.url },
    note: "your schedule is always on the today page on the studio.",
    ...(letter.origin ? { origin: letter.origin } : {}),
  });
}

function firstWord(value: string | null | undefined) {
  return value?.trim().split(/\s+/)[0]?.toLowerCase() ?? "";
}

type Shiftish = { day: string; starts: string; ends: string; location: string };

/** the subject of a shift's reminder */
export function reminderSubject(projectName: string, when: "today" | "tomorrow") {
  return `${when}: ${projectName}`;
}

/**
 * 24 hours before each of someone's shifts: their first on a production, or their next. When and
 * where, the address to get there, and what to wear.
 */
export function reminderHtml(letter: {
  projectName: string;
  given?: string | null;
  shift: Shiftish;
  /** their first shift on this production, or one after */
  first: boolean;
  /** whether the shift is tomorrow, or later today (a shift shared less than a day ahead) */
  when: "today" | "tomorrow";
  /** the street address of where they're going, when it's known */
  address?: string | null;
  dressCode?: string | null;
  url: string;
  origin?: string;
}) {
  const given = firstWord(letter.given);
  return renderSaySukiiEmail({
    eyebrow: "the say sukii gang",
    headline: `you're on ${letter.when}`,
    body: `${given ? `hi ${given}, ` : ""}your ${letter.first ? "first" : "next"} shift for\n{i}${letter.projectName}{/i} is ${letter.when}.`,
    facts: [
      ...scheduleFacts([letter.shift]),
      ...(letter.address?.trim() ? [{ label: "address", value: letter.address.trim() }] : []),
      ...(letter.dressCode?.trim()
        ? [
            {
              label: "dress code",
              value: letter.dressCode
                .split(/\r?\n/)
                .map((line) => line.trim())
                .filter(Boolean)
                .join(" · "),
            },
          ]
        : []),
    ],
    button: { label: "open the production", url: letter.url },
    note: "your shifts are always on the today page in the studio.",
    ...(letter.origin ? { origin: letter.origin } : {}),
  });
}

/** the subject when the event's details change */
export function detailsSubject(projectName: string) {
  return `details changed: ${projectName}`;
}

/**
 * When sukii shares updates and the event itself changed: the venue, the studio's address, the dress
 * code, or a production day. Only what changed, to everyone on the production.
 */
export function detailsHtml(letter: {
  projectName: string;
  given?: string | null;
  sharedBy?: string | null;
  lines: Array<{ label: string; value: string }>;
  url: string;
  origin?: string;
}) {
  const given = firstWord(letter.given);
  const from = firstWord(letter.sharedBy) || "sukii";
  return renderSaySukiiEmail({
    eyebrow: "the say sukii gang",
    headline: "the details changed",
    body: `${given ? `hi ${given}, ` : ""}${from} updated the details for\n{i}${letter.projectName}{/i}.`,
    facts: letter.lines,
    button: { label: "open the production", url: letter.url },
    note: "your shifts are always on the today page in the studio.",
    ...(letter.origin ? { origin: letter.origin } : {}),
  });
}

/** the subject when a shift of someone's is taken off a production */
export function takenOffSubject(projectName: string) {
  return `a change to ${projectName}`;
}

/** a shift or two taken off someone's schedule, and nothing new: which, so no one turns up */
export function takenOffHtml(letter: {
  projectName: string;
  given?: string | null;
  sharedBy?: string | null;
  shifts: Shiftish[];
  origin?: string;
}) {
  const given = firstWord(letter.given);
  const from = firstWord(letter.sharedBy) || "sukii";
  const many = letter.shifts.length > 1;
  return renderSaySukiiEmail({
    eyebrow: "the say sukii gang",
    headline: `${many ? "shifts were" : "a shift was"} taken off`,
    body: `${given ? `hi ${given}, ` : ""}${from} took ${many ? "these shifts" : "this shift"} off your schedule for\n{i}${letter.projectName}{/i}.`,
    facts: scheduleFacts(letter.shifts),
    note: "your shifts are always on the today page in the studio.",
    ...(letter.origin ? { origin: letter.origin } : {}),
  });
}
