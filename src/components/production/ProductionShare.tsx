import { Send, X } from "lucide-react";
import { useEffect, useState } from "react";
import { useRouter } from "@tanstack/react-router";
import { toast } from "sonner";

import type { BoardProps } from "@/components/production/parts";
import { useChange } from "@/components/production/use-change";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { firstName, hoursLabel, shiftHours, taskWhen } from "@/lib/os/production";
import { cn } from "@/lib/utils";

/**
 * Sharing a production with the team, everyone at once, once the studio is done editing. Nothing
 * reaches the team before: the production isn't theirs to see. Members already in the studio get
 * their schedule by email and find it on their today and their bell; anyone not in the studio yet
 * gets it in their invitation, to create their account. After that, each share tells people only
 * what changed for them, the whole crew when the event's details change, and anyone taken off.
 */
export function ProductionShare({
  view,
  api,
  onChanged,
  variant = "bar",
}: Omit<BoardProps, "mode"> & {
  /** the status bar under the header, or the share button beside "copy link" */
  variant?: "bar" | "button";
}) {
  const change = useChange(onChanged);
  const router = useRouter();
  // the nudge to share changes opens the dialog straight away, once
  const [open, setOpen] = useState(() => variant === "button" && askedToShare());
  useEffect(() => {
    if (open && variant === "button" && askedToShare()) {
      router.history.replace(window.location.pathname);
    }
  }, [open, router, variant]);
  const sharedAt = view.production.shared_at ?? null;
  const people = view.unshared.flatMap((id) => {
    const person = view.people.find((item) => item.id === id);
    return person ? [person] : [];
  });
  const reaching = people.filter((person) => person.active);
  const inviting = reaching.filter((person) => person.standing !== "joined");
  // beyond anyone's own shifts: people taken off, and the event's details for the whole crew
  const leaving = view.departures.flatMap((id) => {
    const person = view.people.find((item) => item.id === id);
    return person ? [person] : [];
  });
  const detailsChanged = view.detailsChanged;
  // once the production is done, sharing is off: the studio's corrections stay its own
  const done = !view.access.open;
  const news = !done && (reaching.length > 0 || leaving.length > 0 || detailsChanged);

  const line = (id: string, standing: string, active: boolean) => {
    if (!active) return "turned off · they hear once you turn them back on in the gang";
    const shifts = view.shifts.filter((shift) => shift.profile_id === id);
    const hours = shifts.reduce((sum, shift) => sum + shiftHours(shift.starts, shift.ends), 0);
    const tasks = view.tasks.filter((task) => task.people.includes(id)).length;
    const what = [
      shifts.length
        ? `${shifts.length} ${shifts.length === 1 ? "shift" : "shifts"}, ${hoursLabel(hours)}`
        : "",
      tasks ? `${tasks} ${tasks === 1 ? "task" : "tasks"}` : "",
    ]
      .filter(Boolean)
      .join(" and ");
    const kind =
      standing !== "joined"
        ? "an invitation to create their account"
        : view.told.includes(id)
          ? "their changed schedule, by email and in the app"
          : "their schedule, by email and in the app";
    return `${kind}${what ? ` · ${what}` : " · on the team, nothing scheduled yet"}`;
  };

  async function share() {
    const result = await change.run(() => api.share(view.production.inquiry_id));
    if (!result) return;
    setOpen(false);
    const emailed = "emailed" in result ? result.emailed : 0;
    const sent = [
      result.invited
        ? `${result.invited} ${result.invited === 1 ? "invitation" : "invitations"}`
        : "",
      emailed ? `${emailed} ${emailed === 1 ? "email" : "emails"}` : "",
    ].filter(Boolean);
    toast.success(
      api.preview
        ? "shared. the preview sends no email; members see it on their bell."
        : sent.length
          ? `shared. ${sent.join(" and ")} on the way by email, and it's on their today.`
          : "shared. the team sees it on their today.",
    );
  }

  const trigger =
    variant === "button" ? (
      // beside "copy link": share it with the team, officially, and invite anyone not in yet
      <button
        type="button"
        className="studio-prod-icon studio-share-button"
        disabled={!news}
        title={
          done
            ? "this production is done, so nothing is shared from it anymore"
            : news
              ? sharedAt
                ? "share the updates with the team"
                : "share it with the team, and invite anyone not in the studio yet"
              : "everyone has their schedule"
        }
        onClick={() => setOpen(true)}
      >
        <Send aria-hidden="true" strokeWidth={1.5} />
        <span>
          {done ? "done · not shared" : sharedAt && news ? "share updates" : "share with gang"}
        </span>
      </button>
    ) : (
      // just when it was last shared, for sukii's reference
      <p className="studio-share-when">
        {sharedAt ? `shared ${taskWhen(sharedAt)}` : "not shared yet"}
      </p>
    );

  const Wrap = variant === "button" ? "span" : "div";
  return (
    <Wrap
      className={cn(
        variant === "button" ? "studio-share-slot" : "studio-share-line",
        news && "is-waiting",
        sharedAt && "is-shared",
      )}
    >
      {trigger}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          overlayClassName="studio-task-veil"
          className="studio-task-modal is-ask studio-shift-modal"
          hideClose
          onOpenAutoFocus={(event) => event.preventDefault()}
        >
          <div className="studio-task-head">
            <DialogClose className="studio-task-close" aria-label="Close">
              <X aria-hidden="true" />
            </DialogClose>
          </div>
          <DialogTitle className="studio-shift-title">
            {sharedAt ? "share the updates" : "share with gang"}
          </DialogTitle>
          <DialogDescription className="studio-share-lede">
            {sharedAt
              ? "each person hears what changed for them by email, and on their bell and their today"
              : "everyone gets their schedule by email, and finds it on their today in the app"}
            {inviting.length
              ? `. ${inviting.map((person) => firstName(person.name)).join(", ")} ${inviting.length === 1 ? "isn't" : "aren't"} in the studio yet, so ${inviting.length === 1 ? "they get an invitation" : "they each get an invitation"} to create ${inviting.length === 1 ? "their account" : "their accounts"}`
              : ""}
            .
          </DialogDescription>
          <ul className="studio-share-list">
            {people.map((person) => (
              <li key={person.id} className={cn(!person.active && "is-off")}>
                <i aria-hidden="true">{firstName(person.name).charAt(0).toLowerCase()}</i>
                <span>
                  <b>{firstName(person.name)}</b>
                  <small>{line(person.id, person.standing, person.active)}</small>
                </span>
              </li>
            ))}
            {leaving.map((person) => (
              <li key={person.id}>
                <i aria-hidden="true">{firstName(person.name).charAt(0).toLowerCase()}</i>
                <span>
                  <b>{firstName(person.name)}</b>
                  <small>taken off · a short note that their shifts are off</small>
                </span>
              </li>
            ))}
          </ul>
          {detailsChanged ? (
            <p className="studio-share-details">
              the details changed, so everyone on it hears what&apos;s new: the venue, the dress
              code, or the production days.
            </p>
          ) : null}
          <div className="studio-shift-foot">
            <p className="studio-shift-sum is-quiet">
              {sharedAt ? "everyone else already has theirs." : "after this, the team can open it."}
            </p>
            <span className="studio-shift-go">
              <button type="button" className="studio-ghost" onClick={() => setOpen(false)}>
                not yet
              </button>
              <button
                type="button"
                className="studio-today-go"
                disabled={change.busy || !news}
                onClick={() => void share()}
              >
                {change.busy
                  ? "sharing…"
                  : reaching.length
                    ? `share with ${reaching.length} ${reaching.length === 1 ? "person" : "people"}`
                    : "share the updates"}
              </button>
            </span>
          </div>
        </DialogContent>
      </Dialog>
    </Wrap>
  );
}

/** whether the address asks for the share dialog: "?share=1", which the router writes as "1" in quotes */
function askedToShare() {
  if (typeof window === "undefined") return false;
  const value = new URLSearchParams(window.location.search).get("share");
  return value === "1" || value === '"1"';
}
