import {
  balanceDueDay,
  billingDueLine,
  conciergeCanSplit,
  conciergeDetails,
  isConcierge,
  type ConciergeDetails,
} from "@/lib/concierge";

export type StatementOfWork = {
  flowers: string;
  delivery: string;
  taxes: string;
  rentals: string;
  rentalDeposit: string;
  eventWhen: string;
  occasion: string;
  venue: string;
  /** "concierge" for floral concierge, where the agreement and invoice run by the month */
  service?: "concierge" | undefined;
  /** floral concierge: the day the service starts (YYYY-MM-DD), which the month's billing runs from */
  startDate?: string | undefined;
  /** floral concierge: sent as an agreement and invoice, with no proposal to accept first */
  agreementOnly?: boolean | undefined;
  /** floral concierge: the client's own details, the agreement's statement of services */
  details?: Partial<ConciergeDetails> | undefined;
};

/** the statement's written lines, apart from floral concierge's own settings */
export type StatementLine = Exclude<
  keyof StatementOfWork,
  "service" | "startDate" | "agreementOnly" | "details"
>;

/** the statement of work as the proposal tab fills it in; the order and logistics are text boxes */
export const STATEMENT_FIELDS: Array<{ key: StatementLine; label: string; box?: boolean }> = [
  { key: "flowers", label: "flowers / service", box: true },
  { key: "delivery", label: "service, delivery, set up, and/or strike", box: true },
  { key: "rentalDeposit", label: "rental security deposit" },
  { key: "eventWhen", label: "event date" },
  { key: "occasion", label: "project" },
  { key: "venue", label: "venue" },
];

export const INVOICE_THANKS = "Thank you for choosing Say Sukii! We appreciate your business.";

export function invoiceSharedDate(value?: string | null) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
    timeZone: "America/New_York",
  });
}

export function invoiceDateLabel(value: string) {
  const trimmed = value.trim();
  if (!trimmed || trimmed === "—" || /^tbd$/i.test(trimmed)) return "";
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(trimmed);
  const slash = /^(\d{1,2})\/(\d{1,2})\/(\d{2,4})/.exec(trimmed);
  const date = iso
    ? new Date(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]))
    : slash
      ? new Date(
          (slash[3] ?? "").length === 2 ? 2000 + Number(slash[3]) : Number(slash[3]),
          Number(slash[1]) - 1,
          Number(slash[2]),
        )
      : null;
  if (date && !Number.isNaN(date.getTime())) return shortDay(date);
  const long = trimmed.match(/[A-Za-z]+ \d{1,2}, \d{4}/);
  if (long) {
    const parsed = new Date(long[0]);
    return Number.isNaN(parsed.getTime()) ? long[0] : shortDay(parsed);
  }
  return trimmed.replace(/^[A-Za-z]+,\s*/, "").split(" · ")[0] ?? trimmed;
}

export function floralPackageName(occasion: string) {
  const text = occasion.trim().toLowerCase();
  if (text.includes("wedding")) return "Wedding Floral Package";
  if (text.includes("photo")) return "Photoshoot Floral Package";
  if (text.includes("concierge")) return "Floral Concierge";
  if (text.includes("subscription")) return "Floral Subscription";
  return "Event Floral Package";
}

/** "03/12/27", the way every date on an invoice reads */
function shortDay(date: Date) {
  const two = (value: number) => String(value).padStart(2, "0");
  return `${two(date.getMonth() + 1)}/${two(date.getDate())}/${two(date.getFullYear() % 100)}`;
}

/**
 * "Booking for floral subscription service on 10/30/26 per approved proposal." An invoice that
 * isn't part of an approved proposal leaves the proposal out: "Booking for … on 10/30/26."
 */
export function invoiceBookingLine(occasion: string, when: string, perProposal = true) {
  const text = occasion.trim().toLowerCase();
  // floral concierge starts on a day and keeps going: "Floral concierge service starting 12/15/26."
  if (text.includes("concierge")) {
    const start = when.trim();
    return `Floral concierge service${start ? ` starting ${start}` : ""}, billed monthly.`;
  }
  const service = text.includes("wedding")
    ? "wedding floral service"
    : text.includes("photo")
      ? "photoshoot floral service"
      : text.includes("subscription")
        ? "floral subscription service"
        : "event floral service";
  const day = when.trim();
  return `Booking for ${service}${day ? ` on ${day}` : ""}${perProposal ? " per approved proposal" : ""}.`;
}

export function statementOfWork(
  partial?: { [K in keyof StatementOfWork]?: StatementOfWork[K] | undefined } | null,
): StatementOfWork {
  return {
    flowers: partial?.flowers ?? "",
    // the old defaults said nothing of their own: they open empty now that the labels say it
    delivery: partial?.delivery === "as detailed in the proposal" ? "" : (partial?.delivery ?? ""),
    taxes: partial?.taxes ?? "as detailed in the proposal",
    rentals: partial?.rentals ?? "as detailed in the proposal",
    rentalDeposit:
      partial?.rentalDeposit === "refundable, see agreement" ? "" : (partial?.rentalDeposit ?? ""),
    eventWhen: partial?.eventWhen ?? "",
    occasion: partial?.occasion ?? "",
    venue: partial?.venue ?? "",
    ...(partial?.service === "concierge" ? { service: "concierge" as const } : {}),
    ...(partial?.startDate ? { startDate: partial.startDate } : {}),
    ...(partial?.agreementOnly ? { agreementOnly: true } : {}),
    ...(partial?.details ? { details: partial.details } : {}),
  };
}

export function statementNotes(
  work: StatementOfWork,
  courtesyCents = 0,
  fileName = "",
  discount: { label?: string | null; percent?: number | null } = {},
) {
  return JSON.stringify({
    statement: work,
    courtesyCents,
    fileName: fileName || undefined,
    discountLabel: discount.label?.trim() || undefined,
    discountPercent: discount.percent || undefined,
  });
}

/** a proposal's discount name and percentage, when it had them */
export function discountFromNotes(notes: string | null | undefined) {
  if (!notes) return { label: null, percent: null };
  try {
    const parsed = JSON.parse(notes) as { discountLabel?: unknown; discountPercent?: unknown };
    return {
      label: typeof parsed.discountLabel === "string" ? parsed.discountLabel : null,
      percent: typeof parsed.discountPercent === "number" ? parsed.discountPercent : null,
    };
  } catch {
    return { label: null, percent: null };
  }
}

export function fileNameFromNotes(notes: string | null | undefined) {
  if (!notes) return "";
  try {
    const parsed = JSON.parse(notes) as { fileName?: unknown };
    return typeof parsed.fileName === "string" ? parsed.fileName.trim() : "";
  } catch {
    return "";
  }
}

export function courtesyFromNotes(notes: string | null | undefined) {
  if (!notes) return 0;
  try {
    const parsed = JSON.parse(notes) as { courtesyCents?: unknown };
    const value = parsed.courtesyCents;
    return typeof value === "number" && Number.isFinite(value) && value > 0 ? Math.round(value) : 0;
  } catch {
    return 0;
  }
}

export function statementFromNotes(notes: string | null | undefined): StatementOfWork | null {
  if (!notes) return null;
  try {
    const parsed = JSON.parse(notes) as { statement?: Partial<StatementOfWork> };
    if (!parsed?.statement || typeof parsed.statement !== "object") return null;
    return statementOfWork(parsed.statement);
  } catch {
    return null;
  }
}

export type FloralAgreementFields = StatementOfWork & {
  clientName: string;
  /** a brand or company client: it's the client, and clientName is its point of contact */
  clientCompany?: string | null | undefined;
  clientPhone?: string | null | undefined;
  clientEmail?: string | null | undefined;
  total: string;
  deposit: string;
  balance: string;
};

export type FloralBlock = {
  kind: "title" | "heading" | "subhead" | "body" | "note" | "line";
  text: string;
  /** what's filled in for this client: set in a light pink box, like the studio's own agreement */
  box?: boolean;
};

/** a run of blocks filled in for the client, set together in one light pink box */
function boxed(blocks: FloralBlock[]): FloralBlock[] {
  return blocks.map((block) => ({ ...block, box: true }));
}

/** Say Sukii's names keep their capitals in the agreement's lowercase */
function keepNames(text: string) {
  return text.replace(/say sukii/gi, "Say Sukii").replace(/\bllc\b/gi, "LLC");
}

/** a sentence's first word, lowercase, unless it's a name the agreement keeps */
const KEPT_WORDS = new Set(["Client", "Client's", "Say", "Sukii", "I"]);
function lowerSentences(text: string) {
  return text.replace(/(^|[.!?:]\s+)([A-Z][A-Za-z']*)/g, (whole, lead: string, word: string) =>
    KEPT_WORDS.has(word) || /^[A-Z]{2,}$/.test(word) ? whole : lead + word.toLowerCase(),
  );
}

/**
 * The agreements in the studio's lowercase: titles, headings and field labels all lowercase,
 * with names and addresses as written. The event agreement's sentences start lowercase too.
 */
function houseCase(blocks: FloralBlock[], sentences: boolean): FloralBlock[] {
  return blocks.map((block) => {
    if (
      block.kind === "title" ||
      block.kind === "heading" ||
      block.kind === "subhead" ||
      block.kind === "note"
    )
      return { ...block, text: keepNames(block.text.toLowerCase()) };
    if (block.kind === "line") {
      const at = block.text.indexOf(": ");
      if (at < 0)
        return block.text.endsWith(":")
          ? { ...block, text: keepNames(block.text.toLowerCase()) }
          : block;
      return {
        ...block,
        text: keepNames(block.text.slice(0, at).toLowerCase()) + block.text.slice(at),
      };
    }
    return sentences ? { ...block, text: lowerSentences(block.text) } : block;
  });
}

export function floralAgreementBlocks(fields: FloralAgreementFields): FloralBlock[] {
  if (isConcierge(fields)) return houseCase(conciergeAgreementBlocks(fields), false);
  return houseCase(eventAgreementBlocks(fields), true);
}

/** the wedding + event agreement, before it's set in the studio's lowercase */
function eventAgreementBlocks(fields: FloralAgreementFields): FloralBlock[] {
  const company = fields.clientCompany?.trim() || "";
  /** a written field: on its line when short, under its label line by line when it runs longer */
  const written = (label: string, value: string): FloralBlock[] => {
    const lines = value
      .split(/\n+/)
      .map((line) => line.trim())
      .filter(Boolean);
    if (lines.length <= 1) return [{ kind: "line", text: `${label}: ${lines[0] || "—"}` }];
    return [
      { kind: "line", text: `${label}:` },
      ...lines.map((text) => ({ kind: "line" as const, text })),
    ];
  };
  // the old defaults read as nothing filled in, now that the labels say it themselves
  const logistics = fields.delivery === "as detailed in the proposal" ? "" : fields.delivery;
  const deposit = fields.rentalDeposit === "refundable, see agreement" ? "" : fields.rentalDeposit;
  const client = company || fields.clientName || "Client";
  return [
    { kind: "title", text: "Floral Service Agreement" },
    {
      kind: "body",
      text: `This agreement is between Say Sukii, LLC (hereafter "Say Sukii" or "we"), and ${agreementName(client)} (hereafter "Client"), for the purpose of Say Sukii providing Statement of Work for Client. This Agreement shall become effective upon the date of both Parties' signatures below.`,
    },
    { kind: "heading", text: "Client details" },
    ...boxed(
      // every line titled, like the studio's own agreement: a company is the client, with its
      // point of contact; a person is their own
      // only what's filled in: the point of contact for a company, and email and phone when known
      [
        `Name: ${company || agreementName(fields.clientName || "Client")}`,
        company && fields.clientName?.trim() ? `POC: ${agreementName(fields.clientName)}` : "",
        fields.clientEmail?.trim() ? `Email: ${fields.clientEmail.trim()}` : "",
        fields.clientPhone?.trim() ? `Phone: ${fields.clientPhone.trim()}` : "",
      ]
        .filter(Boolean)
        .map((text) => ({ kind: "line" as const, text })),
    ),
    { kind: "heading", text: "Payment & fees" },
    {
      kind: "body",
      text: "In order to secure services and reserve your date, a non-refundable deposit is required at time of booking.",
    },
    {
      kind: "body",
      text: "The deposit is applied toward the Client's wedding, event, and/or activation flowers (project), but is non-refundable should Client cancel for any reason at any time.",
    },
    {
      kind: "body",
      text: "A final consultation will be made 30 days prior to the project date, at which time the final balance will be due.",
    },
    {
      kind: "body",
      text: "Entire balance must be paid in full 30 days before the project date. A 25% service charge will be assessed on all remaining balances past 3 days due. Any past due balance will incur interest at 25% every 7 days thereafter.",
    },
    {
      kind: "body",
      text: "In the event that services are booked less than 45 days prior to the project date, the entire balance will immediately be due to secure the date. This will be non-refundable.",
    },
    {
      kind: "body",
      text: "Payments must be made by cash, check (payable to Say Sukii, LLC), wire transfer, ach, bank transfer via Zelle, or online via credit/debit card. If using a check or credit/debit card, an additional 4% will be applied to the total. Payment due dates and account information will be indicated on your invoices and personal service agreement.",
    },
    {
      kind: "body",
      text: "Say Sukii carries general liability insurance. However, there is a $110 fee should the venue or company require any additional coverage not included on our insurance policy.",
    },
    {
      kind: "body",
      text: "This will be due with the final payment 30 days before the project date (or due with full payment if the event is booked within 45 days).",
    },
    {
      kind: "body",
      text: "Additional purchases made after the final consultation will be accepted up to 14 days before the project date. Payment will be due upon ordering and there will be a non-refundable fee for these additional orders.",
    },
    {
      kind: "body",
      text: "No guarantee is given that the same flowers will be available for orders made after the final consultation, but rest assured that color and style will match as closely as possible.",
    },
    {
      kind: "body",
      text: "A delivery/travel fee will apply to all service areas. Client may opt to pick up finished flowers instead of having them delivered if applicable.",
    },
    {
      kind: "body",
      text: "If flowers or services require on-site set up and/or installation, a fee at a percentage of the total before discounts will be assessed based on labor intensity. This will be indicated on the Client's personal service agreement.",
    },
    {
      kind: "body",
      text: "For destination weddings and events, travel accommodation fees will be determined during the consultation and indicated on invoices and the personal service agreement.",
    },
    { kind: "heading", text: "Price adjustments" },
    {
      kind: "body",
      text: "All pricing is based on supplier rates at the time of proposal. Due to the nature of imported floral products and market conditions, final costs may be subject to change. If there is a significant increase in tariffs, duties, or supplier costs that exceeds 5% after the proposal is signed, Say Sukii will notify the Client. The adjustment will be reflected in the final invoice. The Client may opt to revise selections to stay within budget.",
    },
    { kind: "heading", text: "Cancellations" },
    {
      kind: "body",
      text: "If the date of the Client's event or project changes and Client is in need of rescheduling services, we may not be able to accommodate the Client depending upon prior commitments.",
    },
    {
      kind: "body",
      text: "Due to the nature of the ongoing planning and design labor process, Say Sukii does not issue refunds on payments made once services are booked. Credits will be given based on timeline of cancellation or reschedule.",
    },
    {
      kind: "body",
      text: "Cancellations made at least 30 days prior to the event date will receive a full credit toward future bookings.",
    },
    {
      kind: "body",
      text: "Cancellations made less than 30 days prior to the event or project date will not receive a credit and have forfeited all payments made. Cancellations and reschedules will only be accepted by the individual that has signed the contract. If there are extenuating circumstances, please advise us and we will do our best to accommodate.",
    },
    { kind: "heading", text: "Substitutions" },
    {
      kind: "body",
      text: "Client agrees to communicate any color and/or flower variety preferences. We will advise Client on seasonality of specific flower varieties; however, substitutions may need to be made based on availability issues or other unforeseen or uncontrollable circumstances. We reserve the right to make substitutions in the event that the flowers received are not of the quality suitable for your wedding/event. Any substitutes will match as closely as possible in color and style as the original flowers agreed upon.",
    },
    { kind: "heading", text: "Rentals" },
    {
      kind: "body",
      text: "All rental fees and security deposits are due 30 days prior to the project date. Rental fees are non-refundable and do not include delivery and set up, which is an additional charge. The security deposit will be refunded when the rentals are returned to us in original condition, no later than three days past the project date. If not returned within three days, the security deposit will not be refunded.",
    },
    { kind: "heading", text: "Our commitment" },
    {
      kind: "body",
      text: "We will provide all flowers and services agreed upon in time for your event or project. The flowers and colors will be of the types specified in the original proposal, barring any unforeseen event, in which case flowers of the same colors and a similar type will be substituted.",
    },
    { kind: "heading", text: "Intellectual property" },
    {
      kind: "body",
      text: "All materials shared by Say Sukii, including but not limited to proposals, designs, images, floral recipes, and written content, are the sole intellectual property of Say Sukii. These materials are provided for service consideration only and may not be shared, copied, or distributed without prior written consent. Unauthorized use may result in service termination and/or legal action.",
    },
    {
      kind: "body",
      text: "The Client agrees not to disclose any part of the proposal or related documents to third parties, including other vendors, without written approval from Say Sukii.",
    },
    {
      kind: "body",
      text: "Both parties agree to keep the terms of this agreement and any shared proprietary information confidential, unless disclosure is required by law.",
    },
    ...boxed([
      { kind: "heading", text: "Statement of work" },
      { kind: "subhead", text: "A. Services" },
      {
        kind: "body",
        text: "Client project includes the following based on the work order detailed in the final proposal.",
      },
      ...written("Flowers / service", fields.flowers),
      ...written("Service, delivery, set up, and/or strike", logistics),
      {
        kind: "line",
        text: `Rental security deposit (refundable, see agreement): ${deposit || "—"}`,
      },
      { kind: "subhead", text: "B. Location" },
      { kind: "line", text: `Event date: ${fields.eventWhen || "—"}` },
      { kind: "line", text: `Project: ${fields.occasion || "—"}` },
      { kind: "line", text: `Venue: ${fields.venue || "—"}` },
      { kind: "subhead", text: "C. Compensation" },
      { kind: "line", text: `Grand total: ${fields.total}` },
      { kind: "line", text: `Booking deposit: ${fields.deposit}` },
      { kind: "line", text: `Final payment: ${fields.balance}, due 30 days before the event` },
    ]),
  ];
}

/** "residential", "bi-weekly", "Say Sukii-owned": a chosen value as the agreement writes it */
function choiceText(value: string) {
  const text = value.trim();
  if (!text) return "—";
  return keepNames(text.toLowerCase());
}

/** a written detail, or a dash when it was left empty */
function detailText(value: string) {
  return value.trim() || "—";
}

/**
 * The floral concierge service agreement + terms, in Say Sukii's own words, then the statement of
 * services: the client's details, set on the proposal tab.
 */
function conciergeAgreementBlocks(fields: FloralAgreementFields): FloralBlock[] {
  const client = fields.clientName || "Client";
  const company = fields.clientCompany?.trim() || "";
  const start = fields.startDate ? formatEventWhen(fields.startDate) : "";
  const due = balanceDueDay(fields.startDate, true);
  // half at the start and half 14 days in, or the whole month at the start
  const split = fields.deposit.trim() !== fields.total.trim();
  const detail = conciergeDetails(fields.details);
  const line = (label: string, value: string) => ({
    kind: "line" as const,
    text: `${label}: ${value}`,
  });
  const body = (text: string) => ({ kind: "body" as const, text });
  const heading = (text: string) => ({ kind: "heading" as const, text });
  /** a list under a passage, one point to a line */
  const points = (items: string[]): FloralBlock[] =>
    items.map((text) => ({ kind: "line" as const, text: `•  ${text}` }));
  /** a written passage under its label, kept to its own lines */
  const passage = (label: string, value: string): FloralBlock[] => [
    { kind: "line", text: `${label}:` },
    ...(value.trim()
      ? value
          .trim()
          .split(/\n+/)
          .map((text) => body(text))
      : [body("—")]),
  ];
  // $1,000 or more a month: until they've paid, the client chooses in full or 50 / 50
  const monthlyCents = Math.round(Number(fields.total.replace(/[^0-9.]/g, "")) * 100);
  const billingDue = billingDueLine(
    fields.startDate,
    split ? true : conciergeCanSplit(monthlyCents) ? "choice" : false,
  );
  const name = agreementName(client);
  return [
    { kind: "title", text: "service agreement + terms" },
    body(
      'this agreement outlines the services, expectations, and mutual commitments between Say Sukii, LLC ("Say Sukii") and the Client ("Client"). It establishes the terms under which Say Sukii will provide recurring floral design, delivery, and concierge services as detailed herein.',
    ),
    body(
      "our intention is to cultivate a thoughtful, seamless, and personalized floral experience through creative direction, seasonal design, and consistent care.",
    ),

    heading("client details"),
    ...boxed([
      // only what's filled in: the point of contact for a company, and the rest when known
      ...[
        line("name", company || name),
        company ? line("POC", name) : null,
        fields.clientEmail?.trim() ? line("email", fields.clientEmail.trim()) : null,
        fields.clientPhone?.trim() ? line("phone", fields.clientPhone.trim()) : null,
        fields.venue.trim() ? line("service address", fields.venue.trim()) : null,
        detail.accountType.trim() ? line("account type", choiceText(detail.accountType)) : null,
      ].filter((block): block is ReturnType<typeof line> => Boolean(block)),
    ]),

    heading("01. statement of services"),
    body(
      "Say Sukii will provide recurring floral concierge services tailored to the Client's space, aesthetic, and preferences.",
    ),
    body("services may include:"),
    ...points([
      "custom floral design using premium, seasonal blooms and curated botanicals.",
      "delivery, placement, and styling of arrangements within designated spaces.",
      "floral refreshes and vessel rotation, as outlined in the individual service plan.",
      "ongoing creative direction and seasonal floral curation.",
      "additional gifting or special occasion arrangements, when included in the agreed scope.",
    ]),
    body(
      "service frequency, arrangement quantities, design specifications, locations, and recurring deliverables will be detailed in the accompanying statement of services.",
    ),
    body(
      "any requests outside the agreed scope will be quoted separately and require Client approval before proceeding.",
    ),

    heading("02. design + service standards"),
    body(
      "Say Sukii approaches floral design as an intentional expression of beauty, connection, and environment.",
    ),
    body(
      "each installation will reflect the Client's established preferences while allowing for creative interpretation and seasonal evolution. Say Sukii retains creative discretion over floral varieties, composition, and design selections while honoring the overall aesthetic established during consultation.",
    ),
    body(
      "flowers are natural, seasonal products. specific varieties, colors, and quantities are subject to availability. when necessary, substitutions will be made with comparable blooms that maintain the intended design direction and quality.",
    ),
    body(
      "service will be performed according to the agreed schedule and scope. floral longevity varies depending on flower variety, environmental conditions, and ongoing care. a specific lifespan cannot be guaranteed once arrangements have been installed.",
    ),

    heading("03. client responsibilities"),
    body("to ensure a seamless service experience, Client agrees to:"),
    ...points([
      "provide timely access to the designated property during scheduled service visits.",
      "communicate access instructions, building requirements, and property restrictions before service begins.",
      "disclose relevant sensitivities, pets, or placement concerns.",
      "provide advance notice of travel, scheduling conflicts, or requested service changes.",
      "fulfill payment obligations according to the agreed billing schedule.",
      "return all Say Sukii-owned vessels, containers, and rental inventory in their original condition, reasonable wear and tear excepted.",
    ]),
    body(
      "any Say Sukii-owned inventory that is lost, broken, or damaged beyond reasonable wear and tear will be billed at the applicable retail replacement value. such charges will be invoiced separately and due within seven (7) days.",
    ),

    heading("04. subscription + payment terms"),
    body(
      "the Client agrees to the recurring service investment outlined in the accompanying statement of services.",
    ),
    ...points([
      "all subscription services are structured on a calendar-month basis.",
      "monthly subscription fees must be paid in full in advance of the upcoming service month, no later than the first day of that month.",
      "services will commence once this agreement is signed and the initial payment has been received.",
      "additional services, purchases, and approved upgrades will be invoiced separately.",
      "Say Sukii reserves the right to pause scheduled services for accounts with outstanding balances until payment is received.",
    ]),
    body(
      "payments made toward a service period are non-refundable once that service period has commenced, subject to the approved service pause and credit policy outlined below.",
    ),
    body(
      "late payments will incur a one-time 25% late charge if payment remains outstanding more than seven (7) days past the due date.",
    ),
    body(
      "any changes to the subscription investment or scope of services must be mutually approved in writing before taking effect.",
    ),

    heading("05. service frequency + additional visits"),
    body("each calendar-month subscription includes the following standard service allocation:"),
    ...points([
      "monthly: one (1) scheduled service visit.",
      "bi-weekly: two (2) scheduled service visits.",
      "weekly: four (4) scheduled service visits.",
    ]),
    body(
      "a fifth weekly visit or any additional service beyond the agreed monthly allocation is not included in the standard subscription investment.",
    ),
    body(
      "when an additional service opportunity arises, Say Sukii will communicate the availability and applicable fee in advance. Client may elect to include the additional visit at the separately quoted rate.",
    ),
    body("additional visits will only be scheduled upon Client approval."),

    heading("06. scheduling, pauses + cancellation"),
    body("recurring services will follow the schedule established in the statement of services."),
    ...points([
      "requests to reschedule or pause service should be submitted at least seven (7) days before the next scheduled visit whenever possible.",
      "rescheduling is subject to availability and cannot be guaranteed.",
      "missed visits or last-minute cancellations by Client are not automatically credited or carried forward.",
      "approved service pauses for travel or other temporary absences will receive a credit for prepaid scheduled services affected by the pause. credits will be applied toward future services and are not redeemable for cash.",
      "a subscription may be paused for up to one (1) calendar month. any pause extending beyond one month will require cancellation of the existing subscription. a new service arrangement and agreement will be established when Client is ready to resume.",
    ]),
    body("either party may terminate this agreement with thirty (30) days' written notice."),
    body("any outstanding balances or approved additional charges remain due upon termination."),
    body(
      "Say Sukii reserves the right to suspend or discontinue services in the event of nonpayment, repeated scheduling issues, or circumstances that prevent the safe or reasonable fulfillment of services.",
    ),

    heading("07. vessels + inventory"),
    body(
      "any vessels, containers, or decorative objects supplied by Say Sukii remain the property of Say Sukii unless otherwise purchased by Client.",
    ),
    body(
      "Client-owned vessels and accessories may be incorporated into the service by mutual agreement.",
    ),
    body(
      "any purchases or vessel acquisitions requested by Client will be quoted separately unless included in the agreed subscription scope.",
    ),

    heading("08. creative ownership + confidentiality"),
    body(
      "all original floral concepts, designs, proposals, images, floral recipes, and creative materials developed or provided by Say Sukii remain the intellectual property of Say Sukii. such materials may not be reproduced, distributed, or used commercially without prior written consent.",
    ),
    body(
      "Say Sukii respects the privacy of the Client's residence or business. photography or public sharing of the Client's space or installations will require prior permission.",
    ),
    body(
      "both parties agree to exercise discretion regarding confidential or proprietary information shared throughout the partnership.",
    ),

    heading("09. authorization + acknowledgment"),
    body(
      "by signing below, both parties acknowledge that they have reviewed and accepted the services, payment terms, and mutual commitments outlined in this agreement.",
    ),
    body(
      "the accompanying statement of services and approved invoice(s) form part of the agreed service arrangement.",
    ),
    body(
      "we look forward to cultivating a beautiful and lasting relationship through thoughtful vibrational design, meaningful details, and the Say Sukii experience.",
    ),

    ...boxed([
      heading("statement of services"),
      { kind: "subhead", text: "A. Service overview" },
      line("Account type", choiceText(detail.accountType)),
      line("Service location", detailText(fields.venue)),
      line("Service commencement date", start || "—"),
      line("Subscription frequency", choiceText(detail.frequency)),
      line("Preferred service day", detailText(detail.serviceDay)),
      line("Preferred service window", detailText(detail.serviceWindow)),
      { kind: "subhead", text: "B. Floral deliverables" },
      body("the Client's subscription includes the following:"),
      line("Number of arrangements", detailText(detail.arrangements)),
      line("Design style / direction", detailText(detail.style)),
      line("Design locations", detailText(detail.locations)),
      line("Vessel arrangement", choiceText(detail.vessels)),
      ...passage("Additional services included", detail.additionalServices),
      ...passage("Special notes / preferences", detail.notes),
      { kind: "subhead", text: "C. Service investment" },
      line("Recurring subscription investment", fields.total),
      line("Billing frequency", choiceText(detail.billingFrequency)),
      line("Billing due date", billingDue || "—"),
      ...(split
        ? [
            line(
              "Remaining balance",
              `${fields.balance}, 14 days after the start of each cycle${due ? `, first due ${formatEventWhen(due)}` : ""}`,
            ),
          ]
        : []),
      line("Delivery / service fees", choiceText(detail.deliveryFees)),
      line("Applicable taxes", choiceText(detail.taxes)),
      line("Additional services", "quoted separately"),
      { kind: "subhead", text: "D. Additional details" },
      ...passage("Special instructions", detail.instructions),
      ...passage("Agreed-upon exceptions or additional terms", detail.exceptions),
    ]),
  ];
}

/** The client's name as it reads on the agreement: each word starts with a capital, person or company. */
export function agreementName(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .map((word) => (word ? word[0]!.toUpperCase() + word.slice(1) : word))
    .join(" ");
}

/** The signer's typed name, as it's written into the signed agreement's text. */
export function signedByLine(first: string, last: string, signedAt: string) {
  return `Signed by ${[first.trim(), last.trim()].filter(Boolean).join(" ")} on ${signedAt.slice(0, 10)}`;
}

export function signerFromAgreement(content: string | null | undefined) {
  const match = /Signed by (.+?) on \d{4}-\d{2}-\d{2}/.exec(content ?? "");
  if (!match?.[1]) return null;
  const [first = "", ...rest] = match[1].trim().split(/\s+/);
  return { first, last: rest.join(" ") };
}

/** "Friday, March 12, 2027", the way the agreement names the event day */
export function formatEventWhen(value: string | null) {
  if (!value) return "";
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  if (!match) return value;
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  });
}

/** "October 29, 2026 at 5:20 PM EDT", under each signature */
export function agreementSignedLine(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "America/New_York",
    timeZoneName: "short",
  });
}

export const AGREEMENT_CONSENT =
  "“I, the Client, agree to the terms set in this agreement and agree that I, the Client, am responsible for all payments and decisions regarding this order.”";

export function floralAgreementPlain(fields: FloralAgreementFields): string {
  return floralAgreementBlocks(fields)
    .map((block) => block.text)
    .join("\n\n");
}
