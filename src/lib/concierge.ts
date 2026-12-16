/**
 * Floral concierge: in-home flowers on a monthly rhythm. It books like any other work (an agreement
 * and an invoice, with a proposal only when the studio sends one), but the money runs by the
 * month: paid in full at the start, or half at the start and half 14 days after.
 */

/** days after the start date that the second half of a split month falls due */
export const CONCIERGE_SPLIT_DAYS = 14;

/** the inquiry's kind that books as floral concierge */
export const CONCIERGE_EVENT_TYPE = "subscription";

export const CONCIERGE_LABEL = "floral concierge";

/** a statement of work that belongs to a floral concierge booking */
export function isConcierge(work: { service?: string | undefined } | null | undefined) {
  return work?.service === "concierge";
}

/** "2026-12-29": a day (YYYY-MM-DD) moved by a number of days */
export function shiftDay(day: string, days: number) {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(day);
  if (!match) return null;
  const moved = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]) + days));
  return moved.toISOString().slice(0, 10);
}

/**
 * When what's left after the first payment is due (YYYY-MM-DD): 30 days before an event, or for
 * floral concierge, 14 days after the start date.
 */
export function balanceDueDay(day: string | null | undefined, concierge = false) {
  if (!day) return null;
  return shiftDay(day, concierge ? CONCIERGE_SPLIT_DAYS : -30);
}

/** the letter with an agreement sent alone, in place of the proposal letter */
export const CONCIERGE_LETTER = {
  subject: "your floral concierge service agreement",
  body: "{name} —\n\nYour floral concierge service agreement is ready. Sign it, and the invoice for your first month opens right after to hold your start date.",
};

/** the letter with a service agreement and invoice sent alone, for any service but floral concierge */
export const AGREEMENT_LETTER = {
  subject: "your service agreement + invoice",
  body: "{name} —\n\nYour service agreement is ready. Sign it, and your invoice opens right after to hold your date.",
};

/** what floral concierge's signed paper is called, in place of the service agreement */
export const CONCIERGE_PAPER = "service agreement";
/** the client's details for floral concierge, as the service agreement calls them */
export const CONCIERGE_STATEMENT = "statement of services";

/**
 * The client's own details on the service agreement, set on the proposal tab. Every field is text, so a
 * blank one reads as a line to fill in.
 */
export type ConciergeDetails = {
  accountType: string;
  frequency: string;
  serviceDay: string;
  serviceWindow: string;
  arrangements: string;
  style: string;
  locations: string;
  vessels: string;
  additionalServices: string;
  notes: string;
  billingFrequency: string;
  deliveryFees: string;
  taxes: string;
  instructions: string;
  exceptions: string;
};

export const CONCIERGE_DETAIL_KEYS = [
  "accountType",
  "frequency",
  "serviceDay",
  "serviceWindow",
  "arrangements",
  "style",
  "locations",
  "vessels",
  "additionalServices",
  "notes",
  "billingFrequency",
  "deliveryFees",
  "taxes",
  "instructions",
  "exceptions",
] as const satisfies ReadonlyArray<keyof ConciergeDetails>;

export const ACCOUNT_TYPES = ["residential", "commercial"] as const;
export const FREQUENCIES = ["weekly", "bi-weekly", "monthly"] as const;
export const VESSELS = ["client-owned", "say sukii-owned", "combination"] as const;
export const INCLUDED = ["included", "additional"] as const;

/** every field, empty, with the billing monthly unless the studio says otherwise */
export function conciergeDetails(partial?: Partial<ConciergeDetails> | null): ConciergeDetails {
  const blank = Object.fromEntries(
    CONCIERGE_DETAIL_KEYS.map((key) => [key, ""]),
  ) as ConciergeDetails;
  return { ...blank, billingFrequency: "monthly", ...partial };
}

/** "the 16th of each month", from the start date */
export function monthlyDay(startDate: string | null | undefined) {
  const day = Number(/^\d{4}-\d{2}-(\d{2})/.exec(startDate ?? "")?.[1]);
  if (!day) return "";
  const suffix =
    day % 10 === 1 && day !== 11
      ? "st"
      : day % 10 === 2 && day !== 12
        ? "nd"
        : day % 10 === 3 && day !== 13
          ? "rd"
          : "th";
  return `the ${day}${suffix} of each month`;
}

/** a month of $1,000 or more: the client chooses on the invoice, pay in full or 50 / 50 */
export const CONCIERGE_SPLIT_MIN_CENTS = 100_000;

/** whether the client can choose 50 / 50; under $1,000 a month is paid in full */
export function conciergeCanSplit(totalCents: number | null | undefined) {
  return (totalCents ?? 0) >= CONCIERGE_SPLIT_MIN_CENTS;
}

/**
 * When the month is due: the whole on its day, half then and half 14 days after, or, while the
 * client still has the choice, either.
 */
export function billingDueLine(startDate: string | null | undefined, split: boolean | "choice") {
  const day = monthlyDay(startDate);
  if (!day) return "";
  const half = `half on ${day}, half ${CONCIERGE_SPLIT_DAYS} days after`;
  if (split === "choice") return `in full on ${day}, or 50 / 50: ${half}`;
  return split ? half : `in full on ${day}`;
}

/**
 * The last day of a month of floral concierge from its start (YYYY-MM-DD): 12/11 runs through 1/10.
 * A start late in a month ends on the last day before the same date next month, or the month's end.
 */
export function serviceEndDay(startDate: string | null | undefined) {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(startDate ?? "");
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  // the same date next month, held to that month's length, then the day before it
  const nextMonthLength = new Date(Date.UTC(year, month + 2, 0)).getUTCDate();
  const next = new Date(Date.UTC(year, month + 1, Math.min(day, nextMonthLength)));
  next.setUTCDate(next.getUTCDate() - 1);
  return next.toISOString().slice(0, 10);
}
