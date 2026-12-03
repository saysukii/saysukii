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
  preview?: "reminder-email" | "share-nudge";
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
        body: "schedule → productions shows everyone's shifts across the week, each naming its event. pick a name to bring their week forward, or tap + to put someone on.",
        page: "schedule",
        target: "[data-whats-new='production-week']",
      },
      {
        title: "see where else someone is",
        body: "on a production's schedule, a small +1 on a day means they're also on another event. hover it, or tap it on a phone, to see which and when.",
        page: "production",
        target: "#schedule",
      },
      {
        title: "the gang gets their schedule by email",
        body: "share with the gang sends each person their shifts, with a link to add them to their calendar. share updates sends only what changed, and the whole crew hears when the venue, dress code, or production days change.",
        page: "production",
        target: ".studio-share-button",
      },
      {
        title: "reminders, on their own",
        body: "24 hours before each shift, the person on it gets a reminder: when, where, the address, and what to wear. nothing to set up. this is what it looks like.",
        page: "production",
        preview: "reminder-email",
      },
      {
        title: "a nudge to share",
        body: "leave a production with changes the gang hasn't heard, and a note like this one offers to share them, with who's still waiting.",
        page: "production",
        target: ".studio-prod-back",
        preview: "share-nudge",
      },
      {
        title: "images open whole",
        body: "click any image in a production's vision to see all of it. the arrows step through the rest.",
        page: "production",
        target: "#vision",
      },
      {
        title: "the bell, on every device",
        body: "each notification shows the time its activity happened: a new message, a booked call, a payment, a love note. what you clear or read on one device is cleared on your others, and only what happens while you're here pops up. the rest waits in the bell.",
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
