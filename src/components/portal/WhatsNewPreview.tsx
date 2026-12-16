import { useQuery } from "@tanstack/react-query";
import { CalendarPlus } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

import { firstName, nudgeWords, shiftAddress, type ProductionView } from "@/lib/os/production";
import { ProductionListRow } from "@/components/production/ProductionListRow";
import { reminderHtml } from "@/lib/os/production-email";
import { useProductionApi } from "@/lib/production-api";
import type { WhatsNewStep } from "@/lib/whats-new";

/** the production the tour is on, from what its page already loaded */
function useTourProduction(path: string | null) {
  const api = useProductionApi();
  const slug = path?.split("/").pop() ?? "";
  const page = useQuery({
    queryKey: ["os", "production-page", slug],
    queryFn: () => api.page(slug),
    enabled: Boolean(slug),
  });
  return page.data?.view ?? null;
}

/**
 * What a what's new step shows that isn't on the page itself: the reminder email someone on the
 * production gets, or the nudge an admin sees on leaving it. Drawn from the production the tour is
 * on, so it's their own people and their own shifts.
 */
export function WhatsNewPreview({
  kind,
  production,
}: {
  kind: NonNullable<WhatsNewStep["preview"]>;
  production: string | null;
}) {
  const view = useTourProduction(production);
  if (kind === "calendar-subscribe") return <CalendarSubscribeLook />;
  if (kind === "concierge-booked") return <ConciergeBookedLook />;
  if (kind === "invoice-agreement") return <InvoiceAgreementLook />;
  return kind === "reminder-email" ? <ReminderEmail view={view} /> : <ShareNudge view={view} />;
}

/** the invoice tab for a client with no proposal: the invoice, with its statement of work */
function InvoiceAgreementLook() {
  return (
    <div
      className="studio-whats-new-invoice"
      aria-label="the invoice tab, with the service agreement"
    >
      <p className="studio-whats-new-invoice-kicker">invoice · ss-757</p>
      <div className="studio-whats-new-invoice-row">
        <span>amount</span>
        <b>$2,000.00</b>
      </div>
      <div className="studio-whats-new-invoice-row">
        <span>pay</span>
        <b>in full</b>
      </div>
      <p className="studio-whats-new-invoice-kicker">statement of work</p>
      <p className="studio-whats-new-invoice-box">
        (10) high-top arrangements
        <br />
        delivery, set up + strike included
      </p>
      <p className="studio-whats-new-invoice-note">sends as: your service agreement + invoice</p>
    </div>
  );
}

/** a floral concierge client once their first payment is in: on the books, its page coming soon */
function ConciergeBookedLook() {
  return (
    <div
      className="studio-member-events studio-whats-new-row"
      aria-label="a booked floral concierge"
    >
      <ProductionListRow
        item={{
          inquiry_id: "example",
          title: "Say Sukii x Ana Ruiz",
          project_name: "ana ruiz",
          path: "",
          status: "pre_production",
          first: "2026-12-11",
          last: "2026-12-11",
          venue: "Coconut Grove",
          address: "",
          open_tasks: 0,
          tasks: 0,
          team_open: true,
          locked: true,
          kind: "concierge",
        }}
      />
    </div>
  );
}

/** what the gang sees when they tap "add to calendar" on their schedule, as a small picture */
function CalendarSubscribeLook() {
  return (
    <div className="studio-whats-new-cal" aria-label="the gang's add to calendar">
      <span className="studio-cal-subscribe-mark" aria-hidden="true">
        <CalendarPlus strokeWidth={1.5} />
      </span>
      <p className="studio-whats-new-cal-title">your shifts, on your calendar</p>
      <p className="studio-whats-new-cal-body">
        this adds a calendar called <b>say sukii</b>. it&apos;s a subscription, so it keeps itself
        up to date.
      </p>
      <span className="studio-whats-new-cal-go">subscribe</span>
    </div>
  );
}

/** the reminder for the production's first shift, as its person gets it the day before */
function ReminderEmail({ view }: { view: ProductionView | null }) {
  const html = useMemo(() => {
    const shift = [...(view?.shifts ?? [])].sort((a, b) =>
      `${a.day}${a.starts}`.localeCompare(`${b.day}${b.starts}`),
    )[0];
    const person = view?.people.find((item) => item.id === shift?.profile_id);
    const origin = typeof window === "undefined" ? "" : window.location.origin;
    if (!view || !shift) {
      return reminderHtml({
        projectName: view?.production.project_name ?? "Lumen Studio: Live + Labs",
        given: "Nina",
        first: true,
        when: "tomorrow",
        shift: { day: "2026-12-08", starts: "10:00", ends: "18:00", location: "studio" },
        address: view?.production.studio_address ?? null,
        dressCode: view?.production.dress_code ?? null,
        url: origin,
        origin,
      });
    }
    return reminderHtml({
      projectName: view.production.project_name,
      given: person?.name ?? null,
      first: true,
      when: "tomorrow",
      shift,
      address: shiftAddress(shift.location, {
        studioAddress: view.production.studio_address,
        venue: view.event.venueName,
        venueAddress: view.event.venueAddress,
      }),
      dressCode: view.production.dress_code,
      url: `${origin}${view.path}`,
      origin,
    });
  }, [view]);

  // the email at its own width, shrunk to fit the card; scrolled within when it runs long
  const LETTER = 600;
  const box = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const [width, setWidth] = useState(0);
  const [height, setHeight] = useState(900);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const size = () => setWidth(el.clientWidth);
    size();
    const watch = new ResizeObserver(size);
    watch.observe(el);
    return () => watch.disconnect();
  }, []);

  const fit = () => {
    const doc = frame.current?.contentDocument;
    const next = doc?.documentElement.scrollHeight ?? 0;
    if (next > 0) setHeight(next);
  };

  const scale = width ? width / LETTER : 0;
  return (
    <div ref={box} className="studio-whats-new-letter" aria-label="the reminder email">
      <div style={{ height: height * scale }}>
        <iframe
          ref={frame}
          title="the reminder email"
          srcDoc={html}
          onLoad={fit}
          tabIndex={-1}
          style={{ width: LETTER, height, transform: `scale(${scale})` }}
        />
      </div>
    </div>
  );
}

/** the toast an admin sees on leaving a production the gang hasn't heard the changes to */
function ShareNudge({ view }: { view: ProductionView | null }) {
  const names = (view?.crew ?? [])
    // the admin looking isn't who's waiting to hear
    .filter((id) => id !== view?.viewer.id)
    .map((id) => view?.people.find((person) => person.id === id && person.active))
    .flatMap((person) => (person ? [firstName(person.name).toLowerCase()] : []))
    .slice(0, 2);
  const words = nudgeWords(
    view?.production.project_name ?? "Lumen Studio: Live + Labs",
    names.length ? names : ["nina", "cara"],
  );
  return (
    <div className="studio-toast studio-whats-new-toast" aria-label="the share nudge">
      <p className="studio-toast-title">{words.title}</p>
      <p className="studio-toast-body">{words.body}</p>
      <span className="studio-toast-action">share</span>
    </div>
  );
}
