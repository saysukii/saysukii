import { useQueryClient } from "@tanstack/react-query";
import { Link, useRouter, useRouterState } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Bell, ChevronDown, Menu, X } from "lucide-react";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { toast } from "sonner";

import { supabase } from "@/integrations/supabase/client";
import { useProductionApi } from "@/lib/production-api";
import { useStudioSession } from "@/lib/studio-session";
import { areaForPath, hasAccess, type StudioArea } from "@/lib/os/access";
import { PRODUCTION_CHANGED } from "@/lib/os/production";
import { cn } from "@/lib/utils";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Wordmark } from "./bits";
import { celebrateBooking } from "@/components/portal/BookingCelebration";
import { HowWeFlowGate } from "@/components/portal/HowWeFlow";
import { WhatsNew } from "@/components/portal/WhatsNew";
import { BloomPass, loginBloomArmed } from "@/components/portal/StudioLoader";
import { markPerson, PersonName } from "@/components/studio/PersonName";
import { firstName } from "@/lib/os/connect-letter";
import { recordSlug } from "@/lib/os/inquiry-desk";
import { listFreshArrivals, syncStudioInbox } from "@/lib/os/inquiries.functions";
import { listFreshBookings, listFreshMeetingSummaries } from "@/lib/os/bookings.functions";
import { loveNoteNotice } from "@/lib/love-note-view";
import { listFreshLoveNotes } from "@/lib/os/love-notes.functions";
import { listFreshPayments } from "@/lib/os/proposals.functions";
import { listRecentIssues } from "@/lib/os/settings.functions";
import { getDevPreviewSettings, isDevPreviewEnabled } from "@/lib/dev-preview";
import { formatDateNumeric, formatMoneyExact } from "@/lib/money";
import { PREVIEW_ARRIVALS_KEY } from "@/lib/preview-arrivals";
import { fentyDemoProposal, onPreviewProposalsChange } from "@/lib/preview-proposals";
import {
  applyNoticeStates,
  dismissNotice,
  hasNotice,
  markNoticeToasted,
  markNoticesRead,
  noticeAt,
  noticeIsFresh,
  pushNotice,
  readNotices,
  setNoticeSink,
  STUDIO_NOTICE_EVENT,
  type StudioNotice,
} from "@/lib/studio-notices";
import { useStudioZoom } from "@/lib/studio-zoom";

type NavItem = {
  to: string;
  label: string;
  /** the area it opens, for keeping an admin to what sukii has given them */
  area?: StudioArea;
};

const ADMIN_NAV: NavItem[] = [
  { to: "/dashboard", label: "today" },
  { to: "/pipeline", label: "inquiries", area: "inquiries" },
  { to: "/productions", label: "productions", area: "productions" },
  { to: "/calendar", label: "schedule", area: "schedule" },
  { to: "/library", label: "library", area: "library" },
];

// a member has their today, the productions they're on, and their own schedule
const TEAM_NAV = ADMIN_NAV.filter(
  ({ label }) => label === "today" || label === "productions" || label === "schedule",
);

function PrimaryNav({ items, onNavigate }: { items: NavItem[]; onNavigate?: () => void }) {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  return (
    <nav aria-label="Primary" className="studio-pearl-nav">
      {items.map(({ to, label }) => {
        const onLibrary =
          (to === "/library" &&
            (pathname === "/library" ||
              pathname.startsWith("/directories") ||
              pathname.startsWith("/files"))) ||
          // a single production lives in the productions room
          (to === "/productions" && pathname.startsWith("/production/"));
        return (
          <Link
            key={to}
            to={to as "/dashboard"}
            onClick={onNavigate}
            activeOptions={{ exact: to === "/dashboard" || to === "/library" }}
            activeProps={{ className: "is-on" }}
            className={onLibrary ? "is-on" : undefined}
          >
            {label}
          </Link>
        );
      })}
    </nav>
  );
}

// the inquiry desk keeps one page while a lead is picked, so its leads share a key
function risePageKey(pathname: string) {
  return pathname.startsWith("/pipeline") ? "/pipeline" : pathname;
}

function usePageRise() {
  const mainRef = useRef<HTMLElement>(null);
  const pageKey = useRouterState({
    select: (state) => risePageKey((state.resolvedLocation ?? state.location).pathname),
  });

  useLayoutEffect(() => {
    const main = mainRef.current;
    if (!main || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const rise = main.animate(
      [
        { opacity: 0, transform: "translateY(12px)" },
        { opacity: 1, transform: "none" },
      ],
      { duration: 500, easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
    );
    return () => rise.cancel();
  }, [pageKey]);

  return mainRef;
}

function bookedWhen(startsAt: string) {
  return new Date(startsAt)
    .toLocaleString("en-US", {
      weekday: "long",
      month: "long",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
      timeZone: "America/New_York",
    })
    .toLowerCase();
}

export function Shell({ children }: { children: ReactNode }) {
  // laid out for a 13" laptop, scaled up to match on anything wider
  useStudioZoom();
  const [open, setOpen] = useState(false);
  const mainRef = usePageRise();
  const { user, profile, devPreview } = useStudioSession();
  const allNotices = useStudioNotices();
  // the bell's state from every device this person uses; toasts wait for it
  const noticesReady = useNoticeSync(profile.id, devPreview);
  // a member sees only their own notices, about the productions they're on; the studio sees its own
  const notices = useMemo(
    () =>
      profile.role === "admin"
        ? allNotices.filter((notice) => !notice.forId && !notice.id.startsWith("member-"))
        : allNotices.filter(
            (notice) =>
              notice.forId === profile.id ||
              // from before notices knew who they were for: a member's own came from the server
              (!notice.forId && notice.id.startsWith("member-")),
          ),
    [allNotices, profile.id, profile.role],
  );
  const productionApi = useProductionApi();
  // once a member has opened the bell, their notices are read everywhere they sign in
  const noticeModal = useNoticeModal(notices, noticesReady, (ids) => {
    const fromServer = ids
      .filter((id) => id.startsWith("member-"))
      .map((id) => id.slice("member-".length));
    if (fromServer.length) void productionApi.readNotices(fromServer).catch(() => undefined);
  });
  const router = useRouter();
  const arrivals = useServerFn(listFreshArrivals);
  const bookings = useServerFn(listFreshBookings);
  const payments = useServerFn(listFreshPayments);
  const loveNotes = useServerFn(listFreshLoveNotes);
  const meetingSummaries = useServerFn(listFreshMeetingSummaries);
  const syncInbox = useServerFn(syncStudioInbox);
  const recentIssues = useServerFn(listRecentIssues);
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!devPreview) return;
    const sync = (event: StorageEvent) => {
      if (event.key !== PREVIEW_ARRIVALS_KEY) return;
      void queryClient.invalidateQueries({ queryKey: ["inquiry-dashboard"] });
      void queryClient.invalidateQueries({ queryKey: ["inquiry-pipeline"] });
      void queryClient.invalidateQueries({ queryKey: ["os", "inquiry-workspace"] });
    };
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, [devPreview, queryClient]);

  useEffect(() => {
    if (!devPreview || profile.role !== "admin") return;
    pushNotice({
      id: "inquiry-arrived-camila",
      title: "Camila wrote in",
      body: "a new wedding inquiry is in the book.",
      href: "/pipeline/camilareyes",
    });
  }, [devPreview, profile.role]);

  // a member's bell: the tasks the studio assigned them, until they've seen them
  useEffect(() => {
    if (profile.role === "admin") return;
    let stop = false;
    async function look() {
      try {
        const { notices: waiting } = await productionApi.notices();
        if (stop) return;
        for (const notice of [...waiting].reverse()) {
          if (notice.read_at) continue;
          pushNotice({
            id: `member-${notice.id}`,
            forId: profile.id,
            title: notice.title,
            body: notice.body,
            ...(notice.href ? { href: notice.href } : {}),
            happenedAt: notice.created_at,
          });
        }
      } catch {
        // the bell catches up on the next look
      }
    }
    void look();
    const timer = window.setInterval(() => void look(), 60_000);
    const onReturn = () => {
      if (document.visibilityState === "visible") void look();
    };
    document.addEventListener("visibilitychange", onReturn);
    return () => {
      stop = true;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onReturn);
    };
  }, [profile.id, profile.role, productionApi]);

  useEffect(() => {
    if (profile.role !== "admin") return;
    let stop = false;
    async function readInbox() {
      try {
        const result = await syncInbox();
        if (stop) return;
        if (result.inserted > 0 || result.candidates > 0 || result.attached > 0) {
          void queryClient.invalidateQueries({ queryKey: ["inquiry-pipeline"] });
          void queryClient.invalidateQueries({ queryKey: ["inquiry-dashboard"] });
          void queryClient.invalidateQueries({ queryKey: ["os", "inquiry-workspace"] });
        }
      } catch {
        // gmail can be quiet until it is connected
      }
    }
    void readInbox();
    // replies show within half a minute while the studio is open, and right away on coming back
    const timer = window.setInterval(() => void readInbox(), 30_000);
    const onReturn = () => {
      if (document.visibilityState === "visible") void readInbox();
    };
    document.addEventListener("visibilitychange", onReturn);
    return () => {
      stop = true;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onReturn);
    };
  }, [devPreview, profile.role, queryClient, syncInbox]);

  useEffect(() => {
    if (devPreview || profile.role !== "admin") return;
    let stop = false;
    async function look() {
      try {
        const rows = await arrivals();
        if (stop) return;
        for (const row of rows) {
          const who = firstName(row.name);
          pushNotice({
            id: `inquiry-${row.id}`,
            title: `${who} wrote in`,
            body: "a new inquiry is in the book.",
            href: `/pipeline/${recordSlug(row.name)}`,
            happenedAt: row.at,
          });
        }
        const paid = await payments();
        if (stop) return;
        for (const row of paid) {
          const id = `payment-${row.id}`;
          // a new booking gets the glitter as it happens; one paid while away waits in the bell
          const celebrate = row.first && !hasNotice(id) && noticeIsFresh({ happenedAt: row.at });
          pushNotice({
            id,
            title: row.first
              ? `${firstName(row.name)} paid · the project is booked`
              : `${firstName(row.name)} paid the balance`,
            body: row.inFull ? "paid in full." : "the deposit is in.",
            href: row.inquiryId ? `/pipeline/${row.inquiryId}` : "/pipeline",
            toasted: celebrate,
            happenedAt: row.at,
          });
          if (celebrate) {
            celebrateBooking("rain", {
              name: row.name,
              paid: `${formatMoneyExact(row.amountCents)} ${row.inFull ? "paid in full" : "deposit"}`,
              eventDate: row.eventDate ? formatDateNumeric(row.eventDate) : null,
              onOpen: () =>
                void router.navigate(
                  row.inquiryId
                    ? { to: "/pipeline/$id", params: { id: row.inquiryId } }
                    : { to: "/pipeline" },
                ),
            });
          }
        }
        const booked = await bookings();
        if (stop) return;
        for (const row of booked) {
          pushNotice({
            id: `booking-${row.id}`,
            title: `${firstName(row.guest_name)} booked a call`,
            body: bookedWhen(row.starts_at),
            href: "/calendar",
            happenedAt: row.created_at,
          });
        }
      } catch {
        // the book can be quiet if the studio cannot reach it
      }
      try {
        const notes = await loveNotes();
        if (stop) return;
        for (const row of notes) {
          pushNotice(loveNoteNotice({ ...row, name: firstName(row.name) }));
        }
      } catch {
        // love notes can be quiet too, and never get in the way of the rest
      }
    }
    void look();
    const timer = window.setInterval(() => void look(), 20_000);
    return () => {
      stop = true;
      window.clearInterval(timer);
    };
  }, [arrivals, bookings, devPreview, loveNotes, payments, profile.role, router]);

  // a call's summary, brought in from granola on the server, says so wherever the studio is
  useEffect(() => {
    if (profile.role !== "admin" || devPreview) return;
    let stop = false;
    async function look() {
      try {
        const rows = await meetingSummaries();
        if (stop) return;
        for (const row of rows) {
          pushNotice({
            id: `summary-${row.id}`,
            title: "a call summary is ready",
            body: `${row.title}. open the schedule to read it.`,
            href: "/calendar",
            happenedAt: row.created_at,
          });
        }
      } catch {
        // summaries can be quiet too, and never get in the way of the rest
      }
    }
    void look();
    const timer = window.setInterval(() => void look(), 60_000);
    return () => {
      stop = true;
      window.clearInterval(timer);
    };
  }, [devPreview, meetingSummaries, profile.role]);

  // locally, paying the fenty demo is a new booking too (for the studio, never a member)
  useEffect(() => {
    if (!devPreview || profile.role !== "admin") return;
    const check = () => {
      const demo = fentyDemoProposal();
      if (!demo.paid || !demo.paidAt) return;
      const id = `payment-fenty-demo-${demo.paidAt}`;
      if (hasNotice(id)) return;
      pushNotice({
        id,
        title: `${firstName(demo.clientName)} paid · the project is booked`,
        body: "paid in full.",
        href: "/pipeline/fentybeauty",
        toasted: true,
      });
      celebrateBooking("rain", {
        name: demo.clientName,
        paid: `${formatMoneyExact(demo.depositCents)} ${demo.depositCents >= demo.totalCents ? "paid in full" : "deposit"}`,
        eventDate: demo.eventDate ? formatDateNumeric(demo.eventDate) : null,
        onOpen: () => void router.navigate({ to: "/pipeline/$id", params: { id: "fentybeauty" } }),
      });
    };
    // on opening the app (paid in this tab) and whenever another tab pays it
    check();
    return onPreviewProposalsChange(check);
  }, [devPreview, profile.role, router]);

  useEffect(() => {
    if (profile.role !== "admin") return;
    const seen = new Set<string>();
    let ready = false;
    let stop = false;
    async function look() {
      try {
        const rows = devPreview ? getDevPreviewSettings().failedEvents : await recentIssues();
        if (stop) return;
        if (!ready) {
          for (const row of rows) seen.add(row.id);
          ready = true;
          return;
        }
        for (const row of rows) {
          if (seen.has(row.id)) continue;
          seen.add(row.id);
          pushNotice({
            id: `issue-${row.id}`,
            title: `${row.provider} · ${row.event_type.replaceAll("_", " ")}`,
            body: row.error_message || "a studio issue was recorded.",
            href: "/settings",
          });
        }
      } catch {
        // issues stay in settings if the studio cannot reach them
      }
    }
    void look();
    const timer = window.setInterval(() => void look(), 20_000);
    return () => {
      stop = true;
      window.clearInterval(timer);
    };
  }, [devPreview, profile.role, recentIssues]);

  async function signOut() {
    if (devPreview) {
      await router.navigate({ to: "/auth" });
      return;
    }
    await supabase.auth.signOut();
    await router.navigate({ to: "/auth" });
  }

  const email = user?.email ?? "";
  const isAdmin = profile.role === "admin";
  const currentPath = useRouterState({ select: (state) => state.location.pathname });
  // the founder sees everything; another admin, what she's given them
  const navItems = isAdmin
    ? ADMIN_NAV.filter((item) => !item.area || hasAccess(profile, item.area))
    : TEAM_NAV;
  const area = areaForPath(currentPath);
  const closedToMe = isAdmin && area !== null && !hasAccess(profile, area);
  const givenName = profile.full_name?.trim() || "";
  const displayName = givenName || email;
  const initial = (displayName || email || "s").charAt(0).toLowerCase();
  const [bloom, setBloom] = useState(() => (loginBloomArmed() ? 1 : 0));
  useLayoutEffect(() => {
    if (loginBloomArmed()) setBloom(1);
  }, []);

  return (
    <div className="studio-pearl">
      <div className="auth-grain" aria-hidden="true" />
      <div className="studio-pearl-aura-far" aria-hidden="true" />
      <div className="studio-pearl-aura-near" aria-hidden="true" />

      <header className="studio-pearl-bar">
        <Link to="/dashboard" className="studio-pearl-brand" aria-label="Say Sukii home">
          <Wordmark tone="ink" className="w-24" />
        </Link>
        <div className="studio-pearl-bar-end">
          <NoticeBell unread={noticeModal.unread} onOpen={noticeModal.show} />
          <button
            type="button"
            className="studio-pearl-menu"
            onClick={() => setOpen((value) => !value)}
            aria-label="Toggle navigation"
            aria-expanded={open}
          >
            {open ? <X className="size-4" /> : <Menu className="size-4" />}
          </button>
        </div>
      </header>

      {open ? (
        <div className="studio-pearl-drawer">
          <PrimaryNav items={navItems} onNavigate={() => setOpen(false)} />
          <footer className="studio-pearl-drawer-foot">
            <span className="studio-pearl-initial" aria-hidden="true">
              {initial}
            </span>
            <span className="min-w-0 flex-1">
              <b>{givenName ? <PersonName name={givenName} /> : email}</b>
              <span>{email}</span>
            </span>
            <div className="studio-pearl-drawer-actions">
              {isAdmin ? (
                <>
                  <Link to="/love-notes" onClick={() => setOpen(false)}>
                    love notes
                  </Link>
                  <Link to="/settings" onClick={() => setOpen(false)}>
                    settings
                  </Link>
                </>
              ) : null}
              <button type="button" onClick={signOut}>
                sign out
              </button>
            </div>
          </footer>
        </div>
      ) : null}

      <BloomPass play={bloom} />
      <div className="studio-pearl-frame">
        <aside className="studio-pearl-rail">
          <Link to="/dashboard" className="studio-pearl-brand" aria-label="Say Sukii home">
            <Wordmark tone="ink" />
          </Link>
          <PrimaryNav items={navItems} />
          <div className="studio-pearl-foot">
            <NoticeBell unread={noticeModal.unread} onOpen={noticeModal.show} />
            <AccountMenu
              displayName={displayName}
              givenName={givenName}
              email={email}
              initial={initial}
              isAdmin={isAdmin}
              founder={Boolean(profile.is_owner)}
              onSignOut={signOut}
            />
          </div>
        </aside>

        <main ref={mainRef} className="studio-pearl-main">
          {/* local only: seeing the studio as a member, and the way back */}
          {import.meta.env.DEV && !isAdmin && isDevPreviewEnabled() ? (
            <p className="studio-preview-as">
              you're seeing what {profile.full_name?.split(" ")[0] ?? "a member"} sees · local only
              <a href="/dashboard?as=admin">back to the studio</a>
            </p>
          ) : null}
          {closedToMe ? (
            <div className="studio-home studio-prod-closed">
              <p className="studio-kicker">not open to you</p>
              <h1>this part of the studio isn't yours</h1>
              <p>ask sukii if you need it. she decides what each admin can open.</p>
              <Link to="/dashboard" className="studio-today-go is-pearl">
                back to today
              </Link>
            </div>
          ) : (
            children
          )}
        </main>
      </div>
      {/* the first time in, and whenever it changes: how we flow, agreed before anything else */}
      <HowWeFlowGate />
      {/* what's new, once, for the admins */}
      <WhatsNew />
      <NoticeModal
        open={noticeModal.open}
        notices={noticeModal.notices}
        onOpenChange={noticeModal.onOpenChange}
        onClear={noticeModal.clear}
      />
    </div>
  );
}

function noticeWhen(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const time = date
    .toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })
    .toLowerCase();
  const now = new Date();
  if (date.toDateString() === now.toDateString()) return `today at ${time}`;
  const day = date.toLocaleDateString("en-US", { month: "short", day: "numeric" }).toLowerCase();
  return `${day} at ${time}`;
}

/** a notice's line with the person it's about keeping their capitals: "Tai wrote in" */
function noticeTitle(title: string): ReactNode {
  const line = noticeLine(title);
  const who = line.match(
    /^(.+?)\s+(?:wrote in|left a love note|paid\b|booked a call|requested a change)/i,
  )?.[1];
  return markPerson(line, who);
}

function noticeLine(title: string) {
  const trimmed = title.trim();
  if (/^a change was requested$/i.test(trimmed)) return "a change was requested";
  const named = trimmed.match(/^(.*)\s+requested a change$/i);
  const legacy = trimmed.match(/^changes requested —\s+(.+)$/i);
  const who = (named?.[1] ?? legacy?.[1] ?? "").trim();
  if (!who) return trimmed;
  const first = who.split(/\s+/)[0];
  return first ? `${first} requested a change` : "a change was requested";
}

function useStudioNotices() {
  const [notices, setNotices] = useState<StudioNotice[]>([]);

  useEffect(() => {
    const sync = () => setNotices(readNotices());
    sync();
    window.addEventListener("storage", sync);
    window.addEventListener(STUDIO_NOTICE_EVENT, sync);
    return () => {
      window.removeEventListener("storage", sync);
      window.removeEventListener(STUDIO_NOTICE_EVENT, sync);
    };
  }, []);

  return notices;
}

/**
 * The bell's state on every device: what was toasted, read, or cleared anywhere is fetched when the
 * studio opens (and each minute, and on coming back to the tab), and what's done here is sent. Ready
 * once the first look is back, so nothing pops up that was already dealt with elsewhere.
 */
function useNoticeSync(profileId: string, devPreview: boolean) {
  const [ready, setReady] = useState(devPreview);
  useEffect(() => {
    if (devPreview) return;
    setNoticeSink((ids, mark) => {
      const at = new Date().toISOString();
      const rows = ids.map((notice_id) => ({
        profile_id: profileId,
        notice_id,
        updated_at: at,
        ...(mark === "toasted"
          ? { toasted_at: at }
          : mark === "read"
            ? { read_at: at, toasted_at: at }
            : { cleared_at: at }),
      }));
      void supabase
        .from("notice_states")
        .upsert(rows, { onConflict: "profile_id,notice_id" })
        .then(({ error }) => {
          if (error) console.warn("the bell's state didn't save:", error.message);
        });
    });
    let stop = false;
    async function look() {
      const { data, error } = await supabase
        .from("notice_states")
        .select("notice_id, toasted_at, read_at, cleared_at")
        .eq("profile_id", profileId)
        .order("updated_at", { ascending: false })
        .limit(400);
      if (stop) return;
      if (!error && data) applyNoticeStates(data);
      // without it (a studio before the notice states), the bell works as it always has
      setReady(true);
    }
    void look();
    const timer = window.setInterval(() => void look(), 60_000);
    const onReturn = () => {
      if (document.visibilityState === "visible") void look();
    };
    document.addEventListener("visibilitychange", onReturn);
    return () => {
      stop = true;
      setNoticeSink(null);
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onReturn);
    };
  }, [profileId, devPreview]);
  return ready;
}

function useNoticeModal(notices: StudioNotice[], ready: boolean, onRead?: (ids: string[]) => void) {
  const [open, setOpen] = useState(false);
  const surfaced = useRef(new Set<string>());
  const opened = useRef(false);
  const router = useRouter();
  const unread = notices.some((notice) => !notice.read);

  useEffect(() => {
    // nothing pops up until the bell knows what was already seen on the person's other devices
    if (!ready) return;
    const fresh = notices.filter((notice) => !notice.read && !surfaced.current.has(notice.id));
    if (fresh.length === 0) return;
    let openBook = false;
    for (const notice of fresh) {
      surfaced.current.add(notice.id);
      // something from before the studio was opened waits in the bell, without a pop-up
      if (!notice.toasted && !noticeIsFresh(notice)) {
        markNoticeToasted(notice.id);
        continue;
      }
      if (!notice.toasted) {
        const href = notice.href;
        // a production's changes: a quiet "view them", not a button
        const changed = notice.title === PRODUCTION_CHANGED;
        toast(noticeTitle(notice.title), {
          description: notice.body,
          ...(changed ? { classNames: { actionButton: "studio-toast-quiet" } } : {}),
          ...(href
            ? {
                action: {
                  label: changed ? "view them" : "open",
                  onClick: () => {
                    if (href === "/settings") {
                      void router.navigate({ to: "/settings" });
                      return;
                    }
                    if (href === "/love-notes") {
                      void router.navigate({ to: "/love-notes" });
                      return;
                    }
                    if (href === "/calendar") {
                      void router.navigate({ to: "/calendar" });
                      return;
                    }
                    const slug = href.split("/").filter(Boolean).pop();
                    if (!slug) return;
                    if (href.startsWith("/production/")) {
                      void router.navigate({ to: "/production/$slug", params: { slug } });
                      return;
                    }
                    void router.navigate({ to: "/pipeline/$id", params: { id: slug } });
                  },
                },
              }
            : {}),
        });
        markNoticeToasted(notice.id);
      }
      if (!notice.href) openBook = true;
    }
    if (openBook) setOpen(true);
  }, [notices, router, ready]);

  function show() {
    setOpen(true);
  }

  function onOpenChange(next: boolean) {
    setOpen(next);
    if (next) opened.current = true;
    if (!next && opened.current && unread) {
      onRead?.(notices.filter((notice) => !notice.read).map((notice) => notice.id));
      markNoticesRead();
    }
  }

  function clear(id: string) {
    const remaining = notices.filter((notice) => notice.id !== id);
    dismissNotice(id);
    if (remaining.length === 0) setOpen(false);
  }

  return { open, notices, unread, show, onOpenChange, clear };
}

function NoticeModal({
  open,
  notices,
  onOpenChange,
  onClear,
}: {
  open: boolean;
  notices: StudioNotice[];
  onOpenChange: (open: boolean) => void;
  onClear: (id: string) => void;
}) {
  const summary = notices.map((notice) => noticeLine(notice.title)).join(". ") || "nothing new";
  const listRef = useRef<HTMLUListElement>(null);
  const [cap, setCap] = useState<number | null>(null);
  const noticesRef = useRef(notices);
  noticesRef.current = notices;

  const measure = useCallback(() => {
    const list = listRef.current;
    if (!list || noticesRef.current.length < 3) {
      setCap((current) => (current === null ? current : null));
      return;
    }
    const [first, second] = Array.from(list.querySelectorAll<HTMLElement>(":scope > li"));
    if (!first || !second) return;
    const gap = parseFloat(getComputedStyle(second).marginTop) || 0;
    const height = first.offsetHeight + second.offsetHeight + gap;
    if (height < 1) return;
    setCap((current) => (current === height ? current : height));
  }, []);

  const setList = useCallback(
    (node: HTMLUListElement | null) => {
      listRef.current = node;
      measure();
    },
    [measure],
  );

  useEffect(() => {
    measure();
    const timer = window.setTimeout(measure, 240);
    return () => window.clearTimeout(timer);
  }, [notices, open, measure]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent overlayClassName="studio-task-veil" className="studio-notice-modal" hideClose>
        <div className="studio-notice-top">
          <span className="studio-notice-mark" aria-hidden="true">
            <Bell strokeWidth={1.5} />
          </span>
          <DialogClose className="studio-task-close" aria-label="Close">
            <X aria-hidden="true" />
          </DialogClose>
        </div>
        <DialogTitle className="sr-only">notifications</DialogTitle>
        {notices.length === 0 ? (
          <p className="studio-notice-line">nothing new</p>
        ) : (
          <ul
            ref={setList}
            className="studio-notice-list"
            style={cap ? { maxHeight: cap } : undefined}
          >
            {notices.map((notice) => (
              <li key={notice.id}>
                <div className="studio-notice-head">
                  <p className="studio-notice-line">{noticeTitle(notice.title)}</p>
                  <time dateTime={noticeAt(notice)}>{noticeWhen(noticeAt(notice))}</time>
                </div>
                {notice.body ? <p className="studio-notice-message">{notice.body}</p> : null}
                <span className="studio-notice-actions">
                  {notice.href ? (
                    <a className="studio-notice-clear" href={notice.href}>
                      open
                    </a>
                  ) : null}
                  <button
                    type="button"
                    className="studio-notice-clear"
                    onClick={() => onClear(notice.id)}
                  >
                    clear
                  </button>
                </span>
              </li>
            ))}
          </ul>
        )}
        <DialogDescription className="sr-only">{summary}</DialogDescription>
      </DialogContent>
    </Dialog>
  );
}

function NoticeBell({ unread, onOpen }: { unread: boolean; onOpen: () => void }) {
  return (
    <button
      type="button"
      className="studio-pearl-bell"
      aria-label={unread ? "unread notifications" : "notifications"}
      onClick={onOpen}
    >
      <Bell aria-hidden="true" strokeWidth={1.5} />
      {unread ? <i /> : null}
    </button>
  );
}

function AccountMenu({
  displayName,
  givenName = "",
  email,
  initial,
  isAdmin,
  founder = false,
  onSignOut,
  compact = false,
}: {
  displayName: string;
  givenName?: string;
  email: string;
  initial: string;
  isAdmin: boolean;
  founder?: boolean;
  onSignOut: () => void;
  compact?: boolean;
}) {
  const who = givenName ? <PersonName name={givenName} /> : displayName;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className={cn("studio-pearl-account", compact && "w-auto")}>
        <span className="studio-pearl-initial">{initial}</span>
        {!compact ? (
          <span className="min-w-0 flex-1">
            <b className="truncate">{who}</b>
            <span className="studio-pearl-role">
              {founder ? "founder" : isAdmin ? "admin" : "gang"}
            </span>
          </span>
        ) : null}
        <ChevronDown className="size-3.5 shrink-0 opacity-45" />
      </DropdownMenuTrigger>
      <DropdownMenuContent side="top" align="start" sideOffset={8} className="studio-account-menu">
        <div className="studio-account-who">
          <b>{who}</b>
          <span>{email}</span>
        </div>
        {isAdmin ? (
          <>
            <DropdownMenuItem asChild>
              <Link to="/love-notes">love notes</Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Link to="/settings">settings</Link>
            </DropdownMenuItem>
          </>
        ) : null}
        <DropdownMenuItem onClick={onSignOut}>sign out</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
