/**
 * What's new in the studio, for the admins: each time new things ship, a release goes at the top of
 * this list, and every admin is walked through it once, the next time they open the studio, as a
 * tour: each step goes to its page and lights up the new thing there. Team members never see it.
 */
export type WhatsNewStep = {
  title: string;
  body: string;
  /**
   * which page the step is shown on: the productions schedule, one of the studio's productions (the
   * first one still running), a floral concierge inquiry on its proposal tab, an inquiry with no
   * proposal yet on its invoice tab, or wherever the admin already is
   */
  page: "schedule" | "production" | "inquiry" | "invoice" | "productions" | "here";
  /** the part of the page it lights up; with none, the card sits on the page alone */
  target?: string;
  /** something to see that isn't on the page: an email the team gets, or a toast */
  preview?:
    | "reminder-email"
    | "share-nudge"
    | "calendar-subscribe"
    | "concierge-booked"
    | "invoice-agreement";
};

export type WhatsNewRelease = {
  /** unique and never reused: "seen" is kept against it */
  id: string;
  /** "december 2026", shown above the steps */
  when: string;
  /** the hello's line, before the first step */
  intro?: string;
  steps: WhatsNewStep[];
};

export const WHATS_NEW: WhatsNewRelease[] = [
  {
    id: "2026-12-invoice-agreement",
    when: "december 2026",
    intro: "invoices can now carry the service agreement.",
    steps: [
      {
        title: "the service agreement, with the invoice",
        body: "no proposal? the invoice tab sends the service agreement with the invoice. they sign, then pay.",
        page: "invoice",
        target: ".studio-lead-offer",
      },
      {
        title: "the statement of work",
        body: "the order and its logistics.",
        page: "invoice",
        target: "[data-whats-new='invoice-statement']",
      },
      {
        title: "preview, then send",
        body: "see the agreement and invoice as the client will.",
        page: "invoice",
        target: "[data-whats-new='invoice-send']",
      },
      {
        title: "paid means booked",
        body: "once they sign and pay, they're booked. clients with a proposal, or who've signed, get a plain invoice.",
        page: "invoice",
      },
    ],
  },
  {
    id: "2026-12-floral-concierge",
    when: "december 2026",
    intro:
      "floral concierge inquiries look a little different now. a quick look at where things live.",
    steps: [
      {
        title: "what's different for floral concierge",
        body: "a refined proposal tab to accommodate monthly services.",
        page: "inquiry",
        target: ".studio-lead-offer",
      },
      {
        title: "attach a proposal",
        body: "optional. with no proposal, the client goes straight to the service agreement.",
        page: "inquiry",
        target: "[data-whats-new='concierge-proposal']",
      },
      {
        title: "payment terms",
        body: "$1,000 a month and up, they choose on the invoice: pay in full, or 50 / 50, half now and half 14 days after the start date. under $1,000 is pay in full.",
        page: "inquiry",
        target: ".studio-proposal-cards",
      },
      {
        title: "start date",
        body: "the service starts here. on 50 / 50, the remaining balance is due 14 days after.",
        page: "inquiry",
        target: "[data-whats-new='concierge-start']",
      },
      {
        title: "paid means booked",
        body: "once the first payment is in, they're booked, and they show up here in productions. their production page is coming soon.",
        page: "productions",
        target: ".studio-productions .studio-prod-section",
        preview: "concierge-booked",
      },
    ],
  },
  {
    id: "2026-12-production-schedule",
    when: "december 2026",
    steps: [
      {
        title: "one schedule for every production",
        body: "everyone's shifts across the week, in one place. tap + to put someone on.",
        page: "schedule",
        target: "[data-whats-new='production-week']",
      },
      {
        title: "see where else someone is",
        body: "a +1 means they're also on another event that day. hover or tap to see it.",
        page: "production",
        target: "#schedule",
      },
      {
        title: "the gang gets their schedule by email",
        body: "sharing emails each person their shifts. updates send only what changed.",
        page: "production",
        target: ".studio-share-button",
      },
      {
        title: "the gang's shifts, on their calendar",
        body: "the gang can add their shifts to their calendar. it's a subscription, so when a shift changes here, their calendar updates on its own.",
        page: "production",
        preview: "calendar-subscribe",
      },
      {
        title: "reminders, on their own",
        body: "each person gets a reminder 24 hours before their shift.",
        page: "production",
        preview: "reminder-email",
      },
      {
        title: "a nudge to share",
        body: "leave with unshared changes, and a note offers to share them.",
        page: "production",
        target: ".studio-prod-back",
        preview: "share-nudge",
      },
      {
        title: "images open whole",
        body: "click any vision image to see it whole.",
        page: "production",
        target: "#vision",
      },
      {
        title: "the bell, on every device",
        body: "times show when each thing happened. cleared on one device, cleared on all.",
        page: "here",
        target: ".studio-pearl-bell",
      },
    ],
  },
];

/** the newest release, the one an admin is walked through */
export function latestRelease() {
  return WHATS_NEW[0] ?? null;
}

/** where an admin's "seen" is kept, beside the bell's own state */
export function whatsNewNoticeId(release: WhatsNewRelease) {
  return `whats-new:${release.id}`;
}
