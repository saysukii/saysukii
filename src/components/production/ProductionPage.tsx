import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { useEffect, useRef } from "react";
import { toast } from "sonner";

import { BloomWait, releaseLoginBloom } from "@/components/portal/StudioLoader";
import { ProductionBoard, TeamHeader } from "@/components/production/ProductionBoard";
import { CONCIERGE_EVENT_TYPE } from "@/lib/concierge";
import { firstName, nudgeWords, type ProductionView } from "@/lib/os/production";
import { useProductionApi } from "@/lib/production-api";
import { cn } from "@/lib/utils";

/**
 * A production in its own space. The team sees the event, the vision, the order, and their tasks;
 * an admin works on it right here, and can flip to the team's view to check what they'll see.
 */
export function ProductionPage({ slug, asTeam = false }: { slug: string; asTeam?: boolean }) {
  const api = useProductionApi();
  const queryClient = useQueryClient();
  const key = ["os", "production-page", slug];
  const page = useQuery({ queryKey: key, queryFn: () => api.page(slug) });
  const view = page.data?.view ?? null;

  useEffect(() => {
    if (page.data || page.isError) releaseLoginBloom();
  }, [page.data, page.isError]);

  useEffect(() => {
    if (view) document.title = view.title.toLowerCase();
  }, [view]);

  // leaving a shared production with changes the gang hasn't heard: a nudge to share them
  const navigate = useNavigate();
  const latest = useRef<ProductionView | null>(null);
  latest.current = view;
  useEffect(
    () => () => {
      const last = latest.current;
      if (!last || asTeam) return;
      const words = unsharedNudge(last);
      if (!words) return;
      toast(words.title, {
        description: words.body,
        duration: 12_000,
        action: {
          label: "share",
          onClick: () =>
            void navigate({ to: "/production/$slug", params: { slug }, search: { share: "1" } }),
        },
      });
    },
    // once, as the page is left
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [slug],
  );

  if (page.isPending) return <BloomWait label="opening the production" />;

  if (!view) {
    return (
      <div className="studio-home studio-prod-closed">
        <p className="studio-kicker">production</p>
        <h1>this production isn't open to you</h1>
        <p>
          {page.isError
            ? "it didn't open. try again in a moment."
            : "it may have wrapped, or you're not on any of its tasks. if that's a mistake, ask the studio."}
        </p>
        <Link to="/dashboard" className="studio-today-go is-pearl">
          back to today
        </Link>
      </div>
    );
  }

  // floral concierge's production is on the books, but its page isn't open yet
  if (view.event.type === CONCIERGE_EVENT_TYPE) {
    return (
      <div className="studio-home studio-prod-closed">
        <p className="studio-kicker">floral concierge</p>
        <h1>this production is coming soon</h1>
        <p>floral concierge is booked and on the books. its production page is on the way.</p>
        <Link to="/productions" className="studio-today-go is-pearl">
          back to productions
        </Link>
      </div>
    );
  }

  const mine = view.tasks.filter((task) => task.people.includes(view.viewer.id));
  const openMine = mine.filter((task) => task.status === "open").length;
  const isAdmin = view.viewer.role === "admin";
  const editing = isAdmin && !asTeam;
  const onChanged = () => queryClient.invalidateQueries({ queryKey: key });

  return (
    <div className={cn("studio-home studio-prod-page", editing && "is-editing")}>
      <nav className="studio-prod-crumbs" aria-label="production">
        <Link to="/productions" className="studio-prod-back">
          <ArrowLeft aria-hidden="true" strokeWidth={1.5} />
          productions
        </Link>
        {isAdmin ? (
          <span className="studio-prod-crumbs-go">
            <Link
              to="/pipeline/$id"
              params={{ id: view.production.inquiry_id }}
              className="studio-ghost"
            >
              open the inquiry
            </Link>
            <span className="studio-task-layouts" role="tablist" aria-label="how it shows">
              <Link
                to="/production/$slug"
                params={{ slug }}
                search={{}}
                role="tab"
                aria-selected={editing}
                className={cn(editing && "is-on")}
              >
                edit
              </Link>
              <Link
                to="/production/$slug"
                params={{ slug }}
                search={{ view: "team" }}
                role="tab"
                aria-selected={!editing}
                className={cn(!editing && "is-on")}
              >
                as the team sees it
              </Link>
            </span>
          </span>
        ) : null}
      </nav>
      {editing ? null : <TeamHeader view={view} />}
      {!editing && mine.length ? (
        <a href="#tasks" className="studio-prod-jump">
          {openMine
            ? `you have ${openMine} open ${openMine === 1 ? "task" : "tasks"} here`
            : "your tasks here are all done"}
          <span aria-hidden="true">↓</span>
        </a>
      ) : null}
      <ProductionBoard
        view={view}
        mode={editing ? "studio" : "team"}
        api={api}
        onChanged={onChanged}
      />
    </div>
  );
}

/**
 * What to nudge sukii with on leaving a shared production that has changes the gang hasn't heard:
 * who's waiting on their schedule, or that the details changed. Nothing before its first share,
 * while it's still being made.
 */
function unsharedNudge(view: ProductionView) {
  // a done production shares nothing more, so there's nothing to nudge about
  if (view.viewer.role !== "admin" || !view.production.shared_at || !view.access.open) return null;
  const waiting = [...view.unshared, ...view.departures].flatMap((id) => {
    const person = view.people.find((item) => item.id === id && item.active);
    return person ? [firstName(person.name).toLowerCase()] : [];
  });
  const names = [...new Set(waiting)];
  if (!names.length && !view.detailsChanged) return null;
  return nudgeWords(view.production.project_name, names);
}
