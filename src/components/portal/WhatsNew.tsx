import { useRouter, useRouterState } from "@tanstack/react-router";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { useServerFn } from "@tanstack/react-start";

import { supabase } from "@/integrations/supabase/client";
import { getDevPreviewInquiryWorkspace, getDevPreviewPipeline } from "@/lib/dev-preview";
import { CONCIERGE_EVENT_TYPE } from "@/lib/concierge";
import { listInquiryPipeline } from "@/lib/os/inquiries.functions";
import { statementFromNotes } from "@/lib/floral-agreement";
import { needsFlow } from "@/lib/os/how-we-flow";
import { previewProposalForInquiry } from "@/lib/preview-proposals";
import { useProductionApi } from "@/lib/production-api";
import { WhatsNewPreview } from "@/components/portal/WhatsNewPreview";
import { useStudioSession } from "@/lib/studio-session";
import { fromRect, studioViewport } from "@/lib/studio-zoom";
import { latestRelease, whatsNewNoticeId, type WhatsNewStep } from "@/lib/whats-new";

const localKey = (profileId: string, noticeId: string) => `say-sukii-${noticeId}:${profileId}`;

/** whether this admin has been walked through the release, on any device */
async function seenRelease(profileId: string, noticeId: string, devPreview: boolean) {
  try {
    if (localStorage.getItem(localKey(profileId, noticeId)) === "done") return true;
  } catch {
    // nothing kept in this browser
  }
  if (devPreview) return false;
  const { data, error } = await supabase
    .from("notice_states")
    .select("notice_id")
    .eq("profile_id", profileId)
    .eq("notice_id", noticeId)
    .not("cleared_at", "is", null)
    .maybeSingle();
  // a studio that can't say shows nothing, rather than the same walkthrough every visit
  if (error) return true;
  return Boolean(data);
}

/** kept on their account, so their other devices don't show it again */
function markSeen(profileId: string, noticeId: string, devPreview: boolean) {
  try {
    localStorage.setItem(localKey(profileId, noticeId), "done");
  } catch {
    // kept for this visit
  }
  if (devPreview) return;
  const at = new Date().toISOString();
  void supabase
    .from("notice_states")
    .upsert(
      { profile_id: profileId, notice_id: noticeId, cleared_at: at, read_at: at, updated_at: at },
      { onConflict: "profile_id,notice_id" },
    )
    .then(({ error }) => {
      if (error) console.warn("what's new wasn't kept as seen:", error.message);
    });
}

/**
 * Where the tour is, kept for this tab: a production page has its own frame, so going there starts
 * the studio afresh, and the tour picks up where it was. -1 is the hello, before the first step.
 */
type Place = {
  noticeId: string;
  step: number;
  production: string | null;
  /** the inquiry an "inquiry" step opens, on its proposal tab: "/pipeline/ana-ruiz#proposal" */
  inquiry?: string | null;
  /** the same inquiry's address by its id, which opens it too */
  inquiryById?: string | null;
  /** the inquiry an "invoice" step opens, on its invoice tab: "/pipeline/maya-santos#invoice" */
  invoice?: string | null;
  /** the same inquiry's address by its id */
  invoiceById?: string | null;
};
const placeKey = (profileId: string) => `say-sukii-whats-new-tour:${profileId}`;

function keptPlace(profileId: string, noticeId: string): Place | null {
  try {
    const raw = sessionStorage.getItem(placeKey(profileId));
    const place = raw ? (JSON.parse(raw) as Place) : null;
    return place?.noticeId === noticeId ? place : null;
  } catch {
    return null;
  }
}

function keepPlace(profileId: string, place: Place | null) {
  try {
    if (place) sessionStorage.setItem(placeKey(profileId), JSON.stringify(place));
    else sessionStorage.removeItem(placeKey(profileId));
  } catch {
    // the tour stays on this page
  }
}

// locally, it can be opened again to look at it
export const WHATS_NEW_OPEN_EVENT = "say-sukii-whats-new-open";

type Box = { top: number; left: number; width: number; height: number };

/** whether the admin is on the page the step lives on */
function onPage(
  step: WhatsNewStep,
  pathname: string,
  search: string,
  production: string | null,
  inquiry: string[] | null,
  hash = "",
  invoice: string[] | null = null,
) {
  if (step.page === "schedule") {
    return (
      pathname === "/calendar" &&
      Boolean(new URLSearchParams(search).get("view")?.includes("productions"))
    );
  }
  if (step.page === "production") return Boolean(production) && pathname === production;
  if (step.page === "productions") return pathname === "/productions";
  // an inquiry step needs its proposal tab open, which "#proposal" on the address does
  if (step.page === "inquiry")
    return hash === "proposal" && Boolean(inquiry?.some((path) => pathname === path.split("#")[0]));
  // an invoice step needs its invoice tab open, which "#invoice" on the address does
  if (step.page === "invoice")
    return hash === "invoice" && Boolean(invoice?.some((path) => pathname === path.split("#")[0]));
  return true;
}

/**
 * What's new, for the admins: the first time they open the studio after new things ship, a tour
 * like the one members get of their today. It goes to each new thing's page and lights it up, one
 * at a time. It shows once: the moment it opens it's kept on their account, so it never comes back,
 * on any device, even if they close the tab partway. Team members never see it.
 */
export function WhatsNew() {
  const { profile, devPreview } = useStudioSession();
  const router = useRouter();
  const location = useRouterState({ select: (state) => state.location });
  const api = useProductionApi();
  const fetchInquiries = useServerFn(listInquiryPipeline);
  const release = latestRelease();
  const noticeId = release ? whatsNewNoticeId(release) : "";
  const isAdmin = profile.role === "admin";

  const [place, setPlace] = useState<Place | null>(null);
  const [box, setBox] = useState<Box | null>(null);
  // the card waits for its page and its part of it, so it never points at nothing
  const [ready, setReady] = useState(false);
  const [cardHeight, setCardHeight] = useState(0);
  const card = useRef<HTMLDivElement>(null);

  const go = useCallback(
    (next: Place | null) => {
      keepPlace(profile.id, next);
      setPlace(next);
    },
    [profile.id],
  );

  /** the production the tour shows: the running one with the most people on it */
  const pickProduction = useCallback(async () => {
    try {
      const { productions } = await api.all();
      const running = productions.filter((row) => row.status !== "wrapped");
      const pool = running.length ? running : productions;
      return [...pool].sort((a, b) => b.crew - a.crew)[0]?.path ?? null;
    } catch {
      return null;
    }
  }, [api]);

  /** the inquiry the tour shows: a floral concierge one still being booked */
  const pickInquiry = useCallback(async () => {
    if (!release?.steps.some((step) => step.page === "inquiry")) return null;
    try {
      const rows = devPreview ? getDevPreviewPipeline() : await fetchInquiries();
      const concierge = rows.filter(
        // a real one: not archived, and not still waiting in "needs review"
        (row) =>
          row.event_type === CONCIERGE_EVENT_TYPE &&
          !row.archived &&
          row.detection_status !== "candidate",
      );
      const open = concierge.find((row) => row.status !== "booked" && row.status !== "closed");
      // only one still being booked: a booked one's tab holds its signed papers, not the fields.
      // with none, the steps show where the admin is, without a light
      const pick = open;
      return pick
        ? { path: `/pipeline/${pick.slug || pick.id}#proposal`, byId: `/pipeline/${pick.id}` }
        : null;
    } catch {
      return null;
    }
  }, [release, devPreview, fetchInquiries]);

  /**
   * the inquiry an invoice step shows: one still in its first conversations, with no proposal sent
   * and nothing signed, so its invoice tab carries the service agreement. Floral concierge has its
   * own flow, and leads waiting in "needs review" aren't real ones yet.
   */
  const pickInvoiceInquiry = useCallback(async () => {
    if (!release?.steps.some((step) => step.page === "invoice")) return null;
    try {
      const rows = devPreview ? getDevPreviewPipeline() : await fetchInquiries();
      // any proposal, a draft too, keeps the agreement with the proposal: those are left out. An
      // invoice already sent with its agreement is still on the invoice tab, so it can be shown
      const withProposal = new Set<string>();
      if (devPreview) {
        for (const row of rows) {
          const kept = previewProposalForInquiry(row.id);
          // the sample data's own proposals count too
          const sample = getDevPreviewInquiryWorkspace(row.id)?.proposals.length ?? 0;
          if ((kept && !kept.work?.agreementOnly) || (!kept && sample > 0))
            withProposal.add(row.id);
        }
      } else {
        const { data } = await supabase
          .from("proposals")
          .select("inquiry_id, notes")
          .eq("archived", false);
        for (const row of data ?? [])
          if (!statementFromNotes(row.notes)?.agreementOnly) withProposal.add(row.inquiry_id);
      }
      const pick = rows.find(
        (row) =>
          !withProposal.has(row.id) &&
          row.event_type !== CONCIERGE_EVENT_TYPE &&
          !row.archived &&
          row.detection_status !== "candidate" &&
          (row.status === "new" || row.status === "contacted" || row.status === "in_conversation"),
      );
      return pick
        ? { path: `/pipeline/${pick.slug || pick.id}#invoice`, byId: `/pipeline/${pick.id}` }
        : null;
    } catch {
      return null;
    }
  }, [release, devPreview, fetchInquiries]);

  const begin = useCallback(async () => {
    const [production, inquiry, invoice] = await Promise.all([
      pickProduction(),
      pickInquiry(),
      pickInvoiceInquiry(),
    ]);
    go({
      noticeId,
      step: -1,
      production,
      inquiry: inquiry?.path ?? null,
      inquiryById: inquiry?.byId ?? null,
      invoice: invoice?.path ?? null,
      invoiceById: invoice?.byId ?? null,
    });
  }, [go, noticeId, pickProduction, pickInquiry, pickInvoiceInquiry]);

  // it picks up where it was, if this tab was partway through
  useEffect(() => {
    if (!release || !isAdmin) return;
    const kept = keptPlace(profile.id, noticeId);
    if (kept) setPlace(kept);
  }, [release, isAdmin, profile.id, noticeId]);

  useEffect(() => {
    if (!release || !isAdmin || needsFlow(profile)) return;
    if (keptPlace(profile.id, noticeId)) return;
    let stop = false;
    void seenRelease(profile.id, noticeId, devPreview).then((seen) => {
      if (stop || seen) return;
      // a moment after the page settles, so it isn't the first thing in the way
      window.setTimeout(() => {
        if (stop) return;
        // seen from the moment it opens: once, and never again
        markSeen(profile.id, noticeId, devPreview);
        void begin();
      }, 900);
    });
    return () => {
      stop = true;
    };
  }, [release, isAdmin, profile, noticeId, devPreview, begin]);

  useEffect(() => {
    if (!import.meta.env.DEV || !isAdmin) return;
    const reopen = () => void begin();
    // locally, "?whats-new=1" on any studio page opens it, seen or not
    if (new URLSearchParams(window.location.search).has("whats-new")) {
      window.setTimeout(reopen, 900);
    }
    window.addEventListener(WHATS_NEW_OPEN_EVENT, reopen);
    return () => window.removeEventListener(WHATS_NEW_OPEN_EVENT, reopen);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAdmin]);

  const current = place && release ? release.steps[place.step] : undefined;
  const here = current
    ? onPage(
        current,
        location.pathname,
        location.searchStr,
        place?.production ?? null,
        place?.inquiry ? [place.inquiry, place.inquiryById ?? ""].filter(Boolean) : null,
        location.hash,
        place?.invoice ? [place.invoice, place.invoiceById ?? ""].filter(Boolean) : null,
      )
    : true;
  // a step whose production or inquiry can't be found is shown where the admin is, without a light
  const reachable =
    !current ||
    (current.page === "production"
      ? Boolean(place?.production)
      : current.page === "inquiry"
        ? Boolean(place?.inquiry)
        : current.page === "invoice"
          ? Boolean(place?.invoice)
          : true);

  // each step goes to its page first
  useEffect(() => {
    if (!current || here || !reachable || !place) return;
    setReady(false);
    setBox(null);
    if (current.page === "schedule") {
      void router.navigate({ to: "/calendar", search: { view: "productions" } });
    } else if (current.page === "production" && place.production) {
      void router.history.push(place.production);
    } else if (current.page === "inquiry" && place.inquiry) {
      void router.history.push(place.inquiry);
    } else if (current.page === "invoice" && place.invoice) {
      void router.history.push(place.invoice);
    } else if (current.page === "productions") {
      void router.navigate({ to: "/productions" });
    }
  }, [current, here, reachable, place, router]);

  const find = useCallback(
    () =>
      // the one showing: some parts, like the bell, are drawn once for phones and once for desktops
      current?.target
        ? ([...document.querySelectorAll<HTMLElement>(current.target)].find(
            (el) => el.getBoundingClientRect().height > 0,
          ) ?? null)
        : null,
    [current],
  );

  const measure = useCallback(() => {
    const el = find();
    if (!el) return;
    const rect = el.getBoundingClientRect();
    setBox({
      top: fromRect(rect.top),
      left: fromRect(rect.left),
      width: fromRect(rect.width),
      height: fromRect(rect.height),
    });
  }, [find]);

  // then waits for its part of the page, brings it into view, and follows it as the page moves
  useEffect(() => {
    if (!current) return;
    if (!here && reachable) return;
    setReady(false);
    setBox(null);
    let settle = 0;
    let stopSettle = 0;
    const started = Date.now();
    const light = (el: HTMLElement) => {
      // only what's off screen is scrolled to; the bell, pinned in the corner, never moves the page
      const rect = el.getBoundingClientRect();
      if (rect.top < 0 || rect.bottom > window.innerHeight) {
        const tall = fromRect(rect.height) > studioViewport().height * 0.6;
        el.scrollIntoView({ block: tall ? "start" : "center", behavior: "smooth" });
      }
      measure();
      setReady(true);
      settle = window.setInterval(measure, 60);
      stopSettle = window.setTimeout(() => window.clearInterval(settle), 900);
    };
    const look = window.setInterval(() => {
      const el = find();
      if (el && el.getBoundingClientRect().height > 0) {
        window.clearInterval(look);
        light(el);
      } else if (!current.target || Date.now() - started > 6000) {
        // nothing to light: the card says it on the page alone
        window.clearInterval(look);
        setReady(true);
      }
    }, 100);
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, true);
    return () => {
      window.clearInterval(look);
      window.clearInterval(settle);
      window.clearTimeout(stopSettle);
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure, true);
    };
  }, [current, here, reachable, find, measure]);

  const hello = Boolean(place && place.step === -1);
  const showCard = Boolean(place) && (hello || ready);
  // the card is measured as it grows, like when a preview inside it finishes loading
  useLayoutEffect(() => {
    const el = card.current;
    if (!el) return;
    setCardHeight(el.offsetHeight);
    const watch = new ResizeObserver(() => setCardHeight(el.offsetHeight));
    watch.observe(el);
    return () => watch.disconnect();
  }, [showCard, place]);

  const finish = useCallback(() => {
    go(null);
    setBox(null);
    markSeen(profile.id, noticeId, devPreview);
  }, [go, profile.id, noticeId, devPreview]);

  useEffect(() => {
    if (!place) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") finish();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [place, finish]);

  if (!release || !isAdmin || !place || typeof document === "undefined") return null;
  if (!hello && !current) return null;

  const total = release.steps.length;
  const last = place.step === total - 1;

  // the card sits under the lit part if there's room, above it if not, and at the foot otherwise
  const pad = 8;
  const gap = 14;
  const edge = 16;
  const screen = studioViewport();
  // with no inquiry to open, an invoice step shows a picture of the invoice tab in its card instead
  const preview = hello
    ? undefined
    : (current?.preview ??
      (current?.page === "invoice" && !place.invoice && place.step === 0
        ? "invoice-agreement"
        : undefined));
  // the reminder email gets room to read; the nudge's toast is about a toast wide
  const roomy = preview === "reminder-email" ? 500 : preview ? 400 : hello ? 380 : 340;
  const width = Math.min(roomy, screen.width - edge * 2);
  // with nothing lit, it sits in the middle of the page
  let top = (screen.height - cardHeight) / 2;
  let left = (screen.width - width) / 2;
  if (box && !hello) {
    const below = box.top + box.height + pad + gap;
    const above = box.top - pad - gap - cardHeight;
    if (below + cardHeight <= screen.height - edge) top = below;
    else if (above >= edge) top = above;
    // a part too tall for either: the card waits at the foot of the screen, over its end
    else top = screen.height - cardHeight - edge;
    left = Math.min(Math.max(box.left, edge), screen.width - width - edge);
  }

  const step = (to: number) => go({ ...place, step: to });

  return createPortal(
    <div
      className="studio-tour studio-whats-new-tour"
      role="dialog"
      aria-modal="true"
      aria-labelledby="studio-whats-new-title"
    >
      <div className={box && !hello ? "studio-tour-catch" : "studio-tour-catch is-dim"} />
      {box && !hello ? (
        <div
          className="studio-tour-light"
          aria-hidden="true"
          style={{
            top: box.top - pad,
            left: box.left - pad,
            width: box.width + pad * 2,
            height: box.height + pad * 2,
          }}
        />
      ) : null}
      {showCard ? (
        <div
          ref={card}
          className="studio-tour-card studio-whats-new-card"
          style={{ top: Math.max(top, edge), left, width }}
        >
          {hello ? (
            <>
              <p className="studio-tour-kicker">new in the studio · {release.when}</p>
              <h2 id="studio-whats-new-title">a few new things</h2>
              <p className="studio-tour-body">
                {release.intro ??
                  `${total} new things, mostly around productions. a quick look around.`}
              </p>
            </>
          ) : (
            <>
              <p className="studio-tour-kicker">
                new in the studio · {place.step + 1} of {total}
              </p>
              <h2 id="studio-whats-new-title">{current!.title}</h2>
              <p className="studio-tour-body">{current!.body}</p>
              {preview ? <WhatsNewPreview kind={preview} production={place.production} /> : null}
            </>
          )}
          <div className="studio-tour-foot">
            {last ? (
              <span />
            ) : (
              <button type="button" className="studio-tour-skip" onClick={finish}>
                skip
              </button>
            )}
            <span className="studio-tour-go">
              {place.step > 0 ? (
                <button type="button" className="studio-ghost" onClick={() => step(place.step - 1)}>
                  back
                </button>
              ) : null}
              <button
                type="button"
                className="studio-today-go"
                onClick={() => (last ? finish() : step(place.step + 1))}
              >
                {hello ? "show me around" : last ? "got it" : "next"}
              </button>
            </span>
          </div>
        </div>
      ) : null}
    </div>,
    document.body,
  );
}
