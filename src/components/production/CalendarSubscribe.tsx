import { CalendarPlus, X } from "lucide-react";

import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";

/**
 * Before their shifts go on their calendar, a word on how it works: it's a calendar of its own that
 * they subscribe to, which follows their schedule here as it changes, and how often it looks.
 */
export function CalendarSubscribe({
  open,
  app,
  href,
  onClose,
}: {
  open: boolean;
  /** apple's own calendar, or google calendar on the web */
  app: "apple" | "google";
  href: string;
  onClose: () => void;
}) {
  const google = app === "google";
  return (
    <Dialog open={open} onOpenChange={(next) => (next ? undefined : onClose())}>
      <DialogContent
        overlayClassName="studio-task-veil"
        className="studio-task-modal is-ask is-soft studio-cal-subscribe"
        hideClose
      >
        <div className="studio-task-head">
          <span className="studio-cal-subscribe-mark" aria-hidden="true">
            <CalendarPlus strokeWidth={1.5} />
          </span>
          <DialogClose className="studio-task-close" aria-label="Close">
            <X aria-hidden="true" />
          </DialogClose>
        </div>
        <DialogTitle className="studio-cal-subscribe-title">
          your shifts, on {google ? "google calendar" : "your calendar"}
        </DialogTitle>
        <DialogDescription className="studio-cal-subscribe-lede">
          this adds a calendar called <b>say sukii</b>. it&apos;s a subscription, so it keeps itself
          up to date.
        </DialogDescription>
        <ul className="studio-cal-subscribe-list">
          <li>
            every shift on your schedule here goes on it, named for its production, at its address.
          </li>
          <li>
            when a shift is added, moved, or taken off here, your calendar follows on its own,{" "}
            {google ? "usually within a few hours." : "usually within the hour."}
          </li>
          {google ? (
            <li>google may show it in its own color. you can change it in google calendar.</li>
          ) : null}
          <li>don&apos;t want it anymore? delete the say sukii calendar.</li>
        </ul>
        <div className="studio-ask-foot is-pair is-spread">
          <button type="button" className="studio-ghost" onClick={onClose}>
            not now
          </button>
          <a
            className="studio-today-go"
            href={href}
            // apple's calendar opens over the studio; google's page gets its own tab
            {...(google ? { target: "_blank", rel: "noreferrer" } : {})}
            onClick={onClose}
          >
            {google ? "add to google calendar" : "subscribe"}
          </a>
        </div>
      </DialogContent>
    </Dialog>
  );
}
