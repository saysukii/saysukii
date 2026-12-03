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
   * first one still running), or wherever the admin already is
   */
  page: "schedule" | "production" | "here";
  /** the part of the page it lights up; with none, the card sits on the page alone */
  target?: string;
  /** something to see that isn't on the page: an email the team gets, or a toast */
  preview?: "reminder-email" | "share-nudge" | "calendar-subscribe";
};

export type WhatsNewRelease = {
  /** unique and never reused: "seen" is kept against it */
  id: string;
  /** "december 2026", shown above the steps */
  when: string;
  steps: WhatsNewStep[];
};

export const WHATS_NEW: WhatsNewRelease[] = [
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
